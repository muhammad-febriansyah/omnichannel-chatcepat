import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "./db";
import { aiFeatures, aiModels, aiProviders, channels, products, socialPosts, socialPostTargets } from "./db/schema";
import { IMAGE_MULTIPLIER, imageCost } from "./ai-admin-options";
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

/** Where a page of posts starts: the post next to it, and on which side. */
export type PostCursor = { at: string; id: string; back: boolean };

// Everything written in the post, slides included.
const POST_TEXT = sql`lower(concat_ws(' ', ${socialPosts.prompt}, ${socialPosts.caption}, array_to_string(${socialPosts.hashtags}, ' '),
  ${socialPosts.design}->>'headline', ${socialPosts.design}->>'subtitle', jsonb_path_query_array(${socialPosts.design}, '$.slides[*].headline')::text))`;
const newer = (at: string, id: string) => sql`(${socialPosts.createdAt} > ${at}::timestamptz OR (${socialPosts.createdAt} = ${at}::timestamptz AND ${socialPosts.id} < ${id}::uuid))`;
const older = (at: string, id: string) => sql`(${socialPosts.createdAt} < ${at}::timestamptz OR (${socialPosts.createdAt} = ${at}::timestamptz AND ${socialPosts.id} > ${id}::uuid))`;

/** One page of posts, newest first. `before` = how many newer posts there are, `total` = all that match. */
export async function listPosts(tenantId: string, limit: number, { state, q, cursor }: { state?: PostState; q?: string; cursor?: PostCursor } = {}) {
  const match = and(eq(socialPosts.tenantId, tenantId), state && STATE_SQL[state], q ? sql`strpos(${POST_TEXT}, ${q.toLowerCase()}) > 0` : undefined);
  const page = async (c?: PostCursor) => {
    const rows = await db
      .select()
      .from(socialPosts)
      .where(and(match, c && (c.back ? newer(c.at, c.id) : older(c.at, c.id))))
      .orderBy(...(c?.back ? [asc(socialPosts.createdAt), desc(socialPosts.id)] : [desc(socialPosts.createdAt), asc(socialPosts.id)]))
      .limit(limit);
    return c?.back ? rows.reverse() : rows;
  };
  let posts = await page(cursor);
  // Posts were removed since that link was made: a short page back, or nothing ahead.
  if (cursor && posts.length < (cursor.back ? limit : 1)) posts = await page();
  if (posts.length === 0) return { posts: [], total: 0, before: 0 };
  const [[count], targets] = await Promise.all([
    db
      .select({ total: sql<number>`count(*)::int`, before: sql<number>`(count(*) FILTER (WHERE ${newer(posts[0].createdAt, posts[0].id)}))::int` })
      .from(socialPosts)
      .where(match),
    getTargets(tenantId, posts.map((p) => p.id)),
  ]);
  return { ...count, posts: posts.map((p) => ({ ...p, targets: targets.filter((t) => t.postId === p.id) })) };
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

/** About how many tenant tokens one AI picture costs: the first, and each next slide of a
 *  carousel (it gets the first one as an example). `logo` is added when the shop's logo is
 *  sent along. Model choice as in engine/app/ai/registry.py. */
export async function pictureTokens() {
  const [m] = await db
    .select({ input: aiModels.inputMultiplier, output: aiModels.outputMultiplier })
    .from(aiFeatures)
    .innerJoin(aiModels, and(eq(aiModels.id, aiFeatures.modelId), eq(aiModels.isActive, true)))
    .innerJoin(aiProviders, and(eq(aiProviders.id, aiModels.providerId), eq(aiProviders.isActive, true)))
    .where(eq(aiFeatures.feature, "post_image"));
  const fallback = Number(process.env.IMAGE_TOKEN_MULTIPLIER) || IMAGE_MULTIPLIER;
  const [input, output] = m ? [Number(m.input), Number(m.output)] : [fallback, fallback];
  return { first: imageCost(input, output), next: imageCost(input, output, 1200), logo: Math.ceil(400 * input) };
}
