import "server-only";
// Facebook Page / Instagram posts read live from Meta: picture URLs expire, so they are
// never stored in the database.
import { cache } from "react";
import { and, eq } from "drizzle-orm";
import { db } from "./db";
import { channels } from "./db/schema";
import { decryptCreds } from "./channel-crypto";
import { userError } from "./action-error";
import { GRAPH_VERSION } from "./facebook";

export type SocialPost = {
  id: string;
  caption: string;
  image: string | null;
  link: string | null;
  createdAt: string | null;
};

type MetaAccount = { type: "facebook" | "instagram"; externalId: string | null; pageId: string; token: string };

const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;
const FIELDS = {
  instagram: "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp",
  facebook: "id,message,full_picture,permalink_url,created_time",
};

/** The tenant's own Facebook/Instagram account, or null. One query per request and account. */
export const metaAccount = cache(async (tenantId: string, channelId: string): Promise<MetaAccount | null> => {
  const [ch] = await db
    .select({ type: channels.type, externalId: channels.externalId, credentials: channels.credentials })
    .from(channels)
    .where(and(eq(channels.id, channelId), eq(channels.tenantId, tenantId)));
  if (!ch || (ch.type !== "facebook" && ch.type !== "instagram")) return null;
  const creds = decryptCreds(ch.credentials as Record<string, unknown>);
  return {
    type: ch.type,
    externalId: ch.externalId,
    pageId: typeof creds.page_id === "string" ? creds.page_id : "",
    token: typeof creds.access_token === "string" ? creds.access_token : "",
  };
});

const str = (v: unknown) => (typeof v === "string" && v ? v : null);

function toPost(type: MetaAccount["type"], p: Record<string, unknown>): SocialPost {
  return type === "instagram"
    ? {
        id: String(p.id),
        caption: str(p.caption) ?? "",
        // Videos/Reels: media_url is the video file, so show the thumbnail instead.
        image: p.media_type === "VIDEO" ? str(p.thumbnail_url) : str(p.media_url),
        link: str(p.permalink),
        createdAt: str(p.timestamp),
      }
    : {
        id: String(p.id),
        caption: str(p.message) ?? "",
        image: str(p.full_picture),
        link: str(p.permalink_url),
        createdAt: str(p.created_time),
      };
}

/** Recent posts of an account. Throws with Meta's own message when it refuses. */
export async function fetchRecentPosts(acc: MetaAccount): Promise<SocialPost[]> {
  const url = new URL(acc.type === "instagram" ? `${GRAPH}/${acc.externalId}/media` : `${GRAPH}/${acc.pageId || acc.externalId}/posts`);
  url.searchParams.set("fields", FIELDS[acc.type]);
  url.searchParams.set("limit", "25");
  const res = await fetch(url, { cache: "no-store", headers: { Authorization: `Bearer ${acc.token}` } });
  const json = (await res.json().catch(() => ({}))) as { data?: Record<string, unknown>[]; error?: { message?: string } };
  if (!res.ok) throw new Error(json.error?.message ?? String(res.status));
  return (json.data ?? []).map((p) => toPost(acc.type, p));
}

// The inbox and the Komentar page re-render on every new message, so a post is kept for a
// while. The promise is cached: comments on the same post share one request.
const FRESH_MS = 10 * 60_000;
const RETRY_MS = 60_000; // refused or unreachable: ask again sooner
const MAX_POSTS = 500;
const recent = new Map<string, { until: number; post: Promise<SocialPost | null> }>();

/** One post for display, or null when Meta doesn't give it. Never throws. */
export function getPost(tenantId: string, channelId: string, postId: string): Promise<SocialPost | null> {
  if (!/^[\w-]+$/.test(postId)) return Promise.resolve(null); // goes into the URL path
  const key = `${tenantId}:${channelId}:${postId}`;
  const hit = recent.get(key);
  if (hit && hit.until > Date.now()) return hit.post;
  const entry = { until: Date.now() + FRESH_MS, post: fetchPost(tenantId, channelId, postId).catch(() => null) };
  recent.delete(key);
  recent.set(key, entry);
  if (recent.size > MAX_POSTS) recent.delete(recent.keys().next().value!);
  void entry.post.then((p) => {
    if (!p) entry.until = Date.now() + RETRY_MS;
  });
  return entry.post;
}

/** Change the text of a live Facebook Page post, or delete it (text = null). Instagram has no edit. */
export async function changeFacebookPost(tenantId: string, channelId: string, postId: string, text: string | null): Promise<void> {
  const acc = await metaAccount(tenantId, channelId);
  if (acc?.type !== "facebook" || !acc.token || !/^[\w-]+$/.test(postId)) throw userError("Akun belum terhubung dengan benar. Hubungkan ulang akun di menu Channel.");
  const res = await fetch(`${GRAPH}/${postId}`, {
    method: text === null ? "DELETE" : "POST",
    headers: { Authorization: `Bearer ${acc.token}`, "Content-Type": "application/json" },
    body: text === null ? undefined : JSON.stringify({ message: text }),
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
  const json = (await res?.json().catch(() => null)) as { success?: boolean; error?: { code?: number; message?: string; error_user_msg?: string } } | null;
  recent.delete(`${tenantId}:${channelId}:${postId}`);
  if (res?.ok && json?.success) return;
  const e = json?.error;
  if (e?.code === 10 || e?.code === 200) throw userError("Akun ini belum memberi izin posting. Hubungkan ulang akun di menu Channel.");
  if (e?.code === 190) throw userError("Login akun sudah tidak berlaku. Hubungkan ulang akun di menu Channel.");
  throw userError(e?.error_user_msg || e?.message || "Facebook tidak menjawab. Cek postingannya di Facebook, lalu coba lagi.");
}

async function fetchPost(tenantId: string, channelId: string, postId: string): Promise<SocialPost | null> {
  const acc = await metaAccount(tenantId, channelId);
  if (!acc?.token) return null;
  const res = await fetch(`${GRAPH}/${postId}?fields=${FIELDS[acc.type]}`, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${acc.token}` },
    signal: AbortSignal.timeout(5000),
  });
  return res.ok ? toPost(acc.type, (await res.json()) as Record<string, unknown>) : null;
}
