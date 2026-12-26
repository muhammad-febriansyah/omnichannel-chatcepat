import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "./db";
import { channels, products, socialPosts, socialPostTargets } from "./db/schema";
import type { PostState } from "./posting";

/** Publishing needs Meta's approval of pages_manage_posts and instagram_content_publish.
 *  Until then posts can be made and downloaded, not published (META_POSTING=1 turns it on). */
export const metaPostingEnabled = () => process.env.META_POSTING === "1";

// Same rules as postState (lib/posting.ts), as SQL.
const target = (s: string) => sql`EXISTS (SELECT 1 FROM ${socialPostTargets} st WHERE st.post_id = ${socialPosts.id} AND st.status = ${s})`;
const any = sql`EXISTS (SELECT 1 FROM ${socialPostTargets} st WHERE st.post_id = ${socialPosts.id})`;
const open = sql`${socialPosts.status} = 'scheduled' AND ${any}`;
const STATE_SQL: Partial<Record<PostState, ReturnType<typeof sql>>> = {
  draft: sql`(${socialPosts.status} = 'draft' OR NOT ${any})`,
  scheduled: sql`${open} AND ${target("pending")} AND NOT ${target("publishing")} AND NOT ${target("unknown")} AND NOT ${target("failed")}`,
  published: sql`${open} AND NOT ${target("pending")} AND NOT ${target("publishing")} AND NOT ${target("unknown")} AND NOT ${target("failed")}`,
  // One filter for everything that needs a person.
  failed: sql`${open} AND NOT ${target("publishing")} AND (${target("unknown")} OR ${target("failed")})`,
};

export type PostTargetRow = {
  id: string;
  postId: string;
  channelId: string;
  channelName: string;
  channelType: string;
  status: string;
  providerPostId: string | null;
  permalink: string | null;
  error: string | null;
};

export async function getTargets(tenantId: string, postIds: string[]): Promise<PostTargetRow[]> {
  if (postIds.length === 0) return [];
  return db
    .select({
      id: socialPostTargets.id,
      postId: socialPostTargets.postId,
      channelId: socialPostTargets.channelId,
      channelName: channels.name,
      channelType: channels.type,
      status: socialPostTargets.status,
      providerPostId: socialPostTargets.providerPostId,
      permalink: socialPostTargets.permalink,
      error: socialPostTargets.error,
    })
    .from(socialPostTargets)
    .innerJoin(channels, eq(channels.id, socialPostTargets.channelId))
    .where(and(eq(socialPostTargets.tenantId, tenantId), inArray(socialPostTargets.postId, postIds)))
    .orderBy(asc(channels.type), asc(channels.name));
}

export async function listPosts(tenantId: string, state: PostState | undefined, limit: number) {
  const posts = await db
    .select()
    .from(socialPosts)
    .where(and(eq(socialPosts.tenantId, tenantId), state && STATE_SQL[state]))
    .orderBy(desc(socialPosts.createdAt), asc(socialPosts.id))
    .limit(limit + 1);
  const shown = posts.slice(0, limit);
  const targets = await getTargets(tenantId, shown.map((p) => p.id));
  return { more: posts.length > limit, posts: shown.map((p) => ({ ...p, targets: targets.filter((t) => t.postId === p.id) })) };
}

export async function getPostRow(tenantId: string, id: string) {
  const post = await db.query.socialPosts.findFirst({ where: and(eq(socialPosts.id, id), eq(socialPosts.tenantId, tenantId)) });
  return post ? { ...post, targets: await getTargets(tenantId, [id]) } : null;
}

export function postAccounts(tenantId: string) {
  return db.query.channels.findMany({
    where: and(eq(channels.tenantId, tenantId), inArray(channels.type, ["facebook", "instagram"])),
    columns: { id: true, name: true, type: true, status: true },
    orderBy: [asc(channels.type), asc(channels.name)],
  });
}

/** Products that have a photo, for the "Produk" poster. */
export async function productPhotos(tenantId: string) {
  const rows = await db.query.products.findMany({
    where: and(eq(products.tenantId, tenantId), eq(products.active, true), sql`cardinality(${products.photos}) > 0`),
    columns: { id: true, name: true, photos: true },
    orderBy: [desc(products.createdAt)],
    limit: 100,
  });
  return rows.map((p) => ({ name: p.name, photo: p.photos[0] }));
}
