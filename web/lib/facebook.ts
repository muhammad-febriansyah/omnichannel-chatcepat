import { userError } from "@/lib/action-error";
// Facebook/Instagram OAuth + Graph API helper (server-only).
// Flow: user klik "Login dengan Facebook" → dialog OAuth Meta → callback tukar code
// jadi user token long-lived → list Page (beserta Page Access Token) → user pilih Page →
// subscribe Page ke app (webhook) + simpan channel. Tanpa copy-paste token manual.
//
// ENV wajib (server):
//   FB_APP_ID        — App ID Meta (fallback META_APP_ID)
//   FB_APP_SECRET    — App Secret Meta (fallback META_APP_SECRET)
//   APP_BASE_URL     — origin publik web (mis. https://www.chatcepat.id)
//   NEXTAUTH_SECRET  — dipakai menandatangani state OAuth (anti-CSRF)
//
// ENV opsional (Facebook Login for Business / Unified login):
//   FB_LOGIN_CONFIG_ID — Configuration ID (token type: User access token). Bila diisi,
//                        dialog login memakai config_id, bukan daftar scope.
//   IG_LOGIN_CONFIG_ID — config khusus Instagram (default: FB_LOGIN_CONFIG_ID).

import { SignJWT, jwtVerify } from "jose";

export const GRAPH_VERSION = "v25.0";
// Cookie httpOnly penyimpan user token long-lived antara callback → halaman pilih Page.
export const FB_OAUTH_COOKIE = "cc_fb_oauth";
const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;

// Webhook field yang di-subscribe per Page. Sinkron dgn yang di-handle gateway
// (handleMessenger) + dashboard Meta. messages = pesan masuk (wajib); feed = komentar
// postingan Page (pemicu "Komentar" di Automation). Komentar Instagram diatur di
// App Dashboard → Webhooks → Instagram → field "comments".
const SUBSCRIBED_FIELDS = "messages,messaging_postbacks,message_deliveries,message_reads,feed";

// Scope OAuth minimal per platform. pages_show_list + pages_messaging wajib;
// pages_manage_metadata untuk subscribe webhook; pages_read_engagement untuk profil.
// Balas komentar: pages_read_user_content + pages_manage_engagement (FB),
// instagram_manage_comments (IG).
const SCOPES: Record<"facebook" | "instagram", string> = {
  facebook:
    "pages_show_list,pages_messaging,pages_manage_metadata,pages_read_engagement,pages_read_user_content,pages_manage_engagement",
  instagram:
    "pages_show_list,pages_manage_metadata,pages_read_engagement,instagram_basic,instagram_manage_messages,instagram_manage_comments,pages_messaging",
};

// Publishing posts; asked for only where posting is on.
const POSTING_SCOPE = { facebook: ",pages_manage_posts", instagram: ",instagram_content_publish" };

/** Publishing needs Meta's approval of pages_manage_posts and instagram_content_publish.
 *  Until then posts can be made and downloaded, not published. META_POSTING=1 turns it on for
 *  everyone; a comma-separated list of tenant ids only for those (Meta's App Review). */
export function metaPostingEnabled(tenantId: string | null): boolean {
  const on = (process.env.META_POSTING ?? "").split(",").map((x) => x.trim());
  return on.includes("1") || (!!tenantId && on.includes(tenantId));
}

export type MetaPlatform = "facebook" | "instagram";

export interface FbPage {
  id: string;
  name: string;
  access_token: string;
  picture?: string;
}

function appId(): string {
  const v = process.env.FB_APP_ID || process.env.META_APP_ID;
  if (!v) throw userError("FB_APP_ID belum di-set");
  return v;
}

function appSecret(): string {
  const v = process.env.FB_APP_SECRET || process.env.META_APP_SECRET;
  if (!v) throw userError("FB_APP_SECRET belum di-set");
  return v;
}

function baseUrl(): string {
  return process.env.APP_BASE_URL ?? "http://localhost:3000";
}

// redirect_uri OAuth — HARUS persis terdaftar di Meta App → Facebook Login → Valid OAuth Redirect URIs.
export function redirectUri(): string {
  return `${baseUrl()}/api/channels/facebook/oauth/callback`;
}

// URL absolut ke halaman app pakai origin publik canonical (APP_BASE_URL).
// Di balik proxy, request.url = host internal (localhost:3000) → redirect rusak.
// Selalu pakai ini buat redirect dari Route Handler OAuth.
export function appUrl(path: string): string {
  return new URL(path, baseUrl()).toString();
}

function stateSecret(): Uint8Array {
  const s = process.env.NEXTAUTH_SECRET;
  if (!s) {
    if (process.env.NODE_ENV === "production") throw userError("NEXTAUTH_SECRET wajib di production");
    return new TextEncoder().encode("dev-secret-change-me-in-production");
  }
  return new TextEncoder().encode(s);
}

// --- State OAuth (anti-CSRF): JWT singkat berisi tenant/user/platform ---

export async function signState(payload: {
  tenantId: string;
  userId: string;
  platform: MetaPlatform;
}): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(stateSecret());
}

export async function verifyState(
  token: string,
): Promise<{ tenantId: string; userId: string; platform: MetaPlatform } | null> {
  try {
    const { payload } = await jwtVerify(token, stateSecret());
    return payload as { tenantId: string; userId: string; platform: MetaPlatform };
  } catch {
    return null;
  }
}

// Token user long-lived disimpan sementara (cookie httpOnly) di antara callback → halaman pilih Page.
export async function signOAuthSession(payload: {
  tenantId: string;
  userToken: string;
  platform: MetaPlatform;
}): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(stateSecret());
}

export async function verifyOAuthSession(
  token: string,
): Promise<{ tenantId: string; userToken: string; platform: MetaPlatform } | null> {
  try {
    const { payload } = await jwtVerify(token, stateSecret());
    return payload as { tenantId: string; userToken: string; platform: MetaPlatform };
  } catch {
    return null;
  }
}

// --- OAuth dialog ---

// Configuration ID from App Dashboard → Facebook Login for Business → Configurations.
// It must use "User access token": the callback lists the user's Pages (/me/accounts).
export function loginConfigId(platform: MetaPlatform): string | null {
  const v = (platform === "instagram" ? process.env.IG_LOGIN_CONFIG_ID : undefined) || process.env.FB_LOGIN_CONFIG_ID;
  return v?.trim() || null;
}

export function authDialogUrl(state: string, platform: MetaPlatform, tenantId: string): string {
  const u = new URL(`https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth`);
  u.searchParams.set("client_id", appId());
  u.searchParams.set("redirect_uri", redirectUri());
  u.searchParams.set("state", state);
  // Facebook Login for Business takes its permissions from the configuration;
  // without one, fall back to the classic scope list.
  // A tenant on the review list also uses it: the configuration is shared with customers,
  // so it can't hold permissions Meta hasn't approved yet.
  const posting = metaPostingEnabled(tenantId);
  const configId = posting && !metaPostingEnabled(null) ? null : loginConfigId(platform);
  if (configId) u.searchParams.set("config_id", configId);
  else u.searchParams.set("scope", SCOPES[platform] + (posting ? POSTING_SCOPE[platform] : ""));
  u.searchParams.set("response_type", "code");
  return u.toString();
}

// --- Graph API ---

async function graphError(res: Response): Promise<never> {
  let msg = `${res.status}`;
  try {
    const j = await res.json();
    msg = j?.error?.message ?? msg;
  } catch {
    /* non-JSON */
  }
  throw userError(`Graph API: ${msg}`);
}

// Tukar code → token user short-lived → long-lived (page token turunannya jadi non-expiring).
export async function exchangeCodeForUserToken(code: string): Promise<string> {
  const shortUrl = new URL(`${GRAPH}/oauth/access_token`);
  shortUrl.searchParams.set("client_id", appId());
  shortUrl.searchParams.set("client_secret", appSecret());
  shortUrl.searchParams.set("redirect_uri", redirectUri());
  shortUrl.searchParams.set("code", code);
  const shortRes = await fetch(shortUrl, { cache: "no-store" });
  if (!shortRes.ok) await graphError(shortRes);
  const short = (await shortRes.json()) as { access_token: string };

  const longUrl = new URL(`${GRAPH}/oauth/access_token`);
  longUrl.searchParams.set("grant_type", "fb_exchange_token");
  longUrl.searchParams.set("client_id", appId());
  longUrl.searchParams.set("client_secret", appSecret());
  longUrl.searchParams.set("fb_exchange_token", short.access_token);
  const longRes = await fetch(longUrl, { cache: "no-store" });
  if (!longRes.ok) await graphError(longRes);
  const long = (await longRes.json()) as { access_token: string };
  return long.access_token;
}

// Daftar Page yang dikelola user (id, nama, Page Access Token, foto).
export async function listPages(userToken: string): Promise<FbPage[]> {
  const url = new URL(`${GRAPH}/me/accounts`);
  url.searchParams.set("fields", "id,name,access_token,picture{url}");
  url.searchParams.set("limit", "100");
  url.searchParams.set("access_token", userToken);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) await graphError(res);
  const j = (await res.json()) as {
    data: { id: string; name: string; access_token: string; picture?: { data?: { url?: string } } }[];
  };
  return (j.data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    access_token: p.access_token,
    picture: p.picture?.data?.url,
  }));
}

// IG Business Account ID yang ter-link ke Page (null kalau Page tak punya IG Professional).
// Dipakai sbg external_id channel instagram — resolver gateway match pakai id ini.
// Validate a Page access token and read the Page's name (manual connect).
export async function getPageInfo(pageId: string, pageToken: string): Promise<{ id: string; name: string }> {
  const url = new URL(`${GRAPH}/${encodeURIComponent(pageId)}`);
  url.searchParams.set("fields", "id,name");
  url.searchParams.set("access_token", pageToken);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) await graphError(res);
  const j = (await res.json()) as { id?: string; name?: string };
  if (!j.id) throw userError("Page tidak ditemukan untuk token ini");
  return { id: j.id, name: j.name ?? "" };
}

export async function getInstagramAccount(pageId: string, pageToken: string): Promise<string | null> {
  const url = new URL(`${GRAPH}/${pageId}`);
  // Some Pages expose the linked account only as connected_instagram_account.
  url.searchParams.set("fields", "instagram_business_account{id},connected_instagram_account{id}");
  url.searchParams.set("access_token", pageToken);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) await graphError(res);
  const j = (await res.json()) as { instagram_business_account?: { id?: string }; connected_instagram_account?: { id?: string } };
  return j.instagram_business_account?.id ?? j.connected_instagram_account?.id ?? null;
}

export type InstagramProfile = { id: string; username: string | null; name: string | null; picture: string | null };

// Instagram professional account linked to a Page, with what the picker shows
// (username + avatar). null = the Page has no linked Instagram account.
export async function getInstagramProfile(pageId: string, pageToken: string): Promise<InstagramProfile | null> {
  const url = new URL(`${GRAPH}/${pageId}`);
  const f = "{id,username,name,profile_picture_url}";
  url.searchParams.set("fields", `instagram_business_account${f},connected_instagram_account${f}`);
  url.searchParams.set("access_token", pageToken);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) await graphError(res);
  type Ig = { id?: string; username?: string; name?: string; profile_picture_url?: string };
  const j = (await res.json()) as { instagram_business_account?: Ig; connected_instagram_account?: Ig };
  const ig = j.instagram_business_account?.id ? j.instagram_business_account : j.connected_instagram_account;
  if (!ig?.id) return null;
  return { id: ig.id, username: ig.username ?? null, name: ig.name ?? null, picture: ig.profile_picture_url ?? null };
}

// Subscribe app ke webhook Page → pesan masuk mulai dikirim ke callback gateway.
export async function subscribePageToApp(pageId: string, pageToken: string): Promise<void> {
  const url = new URL(`${GRAPH}/${pageId}/subscribed_apps`);
  url.searchParams.set("subscribed_fields", SUBSCRIBED_FIELDS);
  url.searchParams.set("access_token", pageToken);
  const res = await fetch(url, { method: "POST", cache: "no-store" });
  if (!res.ok) await graphError(res);
}

// Lepas subscription app dari Page → berhenti terima webhook (saat disconnect channel).
export async function unsubscribePageFromApp(pageId: string, pageToken: string): Promise<void> {
  const url = new URL(`${GRAPH}/${pageId}/subscribed_apps`);
  url.searchParams.set("access_token", pageToken);
  const res = await fetch(url, { method: "DELETE", cache: "no-store" });
  if (!res.ok) await graphError(res);
}
