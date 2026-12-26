// Postingan: shared between the editor (browser) and the server. No secrets here.

export const POST_TEMPLATES = [
  { value: "job", label: "Lowongan kerja" },
  { value: "promo", label: "Promo / diskon" },
  { value: "product", label: "Produk" },
  { value: "info", label: "Pengumuman" },
  { value: "greeting", label: "Ucapan hari besar" },
] as const;

export type PostTemplate = (typeof POST_TEMPLATES)[number]["value"];

/** One picture of a carousel after the first; the first is the design itself. */
export type PostSlide = {
  headline: string;
  subtitle: string;
  points: string[];
  footer: string;
  idea: string; // what the AI picture shows
  image?: string; // "" = not made yet
  older?: string[];
};

export type PosterDesign = {
  slides?: PostSlide[]; // mode "ai" only
  mode?: "ai" | "template"; // ai = the AI draws the whole picture; older posts have none = template
  image?: string; // finished AI picture (upload URL), "" = not made yet
  older?: string[]; // earlier AI pictures of this post, newest first
  template: PostTemplate;
  badge: string;
  headline: string;
  subtitle: string;
  points: string[];
  footer: string;
  color: string; // #rrggbb
  background: string; // upload URL, "" = plain color
  photo: string; // product photo (template "product"), "" = none
  logo: boolean;
  idea: string; // what the AI picture shows
};

export type AiDraft = {
  template: PostTemplate;
  badge: string;
  headline: string;
  subtitle: string;
  points: string[];
  footer: string;
  caption: string;
  hashtags: string[];
  time: string; // "19:00" WIB or ""
  background: string; // idea for the background picture
  missing: string[];
  slides: { headline: string; subtitle: string; points: string[]; footer: string; background: string }[]; // after the first
};

export type PostInput = {
  id: string | null;
  prompt: string;
  caption: string;
  hashtags: string[];
  design: PosterDesign | null; // null = own photos only
  photos: string[];
  channelIds: string[];
  scheduledAt: string | null; // ISO
};

export const POSTER_W = 1080;
export const POSTER_H = 1350; // 4:5, the tallest Instagram accepts
export const POSTER_COLORS = ["#0f52ba", "#0f766e", "#b91c1c", "#c2410c", "#7c3aed", "#1f2937"];
export const MAX_IMAGES = 10;
export const MAX_SLIDES = 5; // AI pictures per post; keep in step with engine/app/services/post_writer.py
export const MAX_OLDER = 12; // earlier AI pictures kept per post
export const MAX_HASHTAGS = 5;
export const MAX_CAPTION = 2200; // Instagram's limit, hashtags included

/** The AI pictures of a post that are made, in order. */
export const aiPictures = (d: PosterDesign): string[] => [d, ...(d.slides ?? [])].map((s) => s.image ?? "").filter(Boolean);

/** The design with slide `n` changed (0 = the first picture). */
export const withSlide = (d: PosterDesign, n: number, patch: Partial<PostSlide>): PosterDesign =>
  n === 0 ? { ...d, ...patch } : { ...d, slides: d.slides?.map((s, i) => (i === n - 1 ? { ...s, ...patch } : s)) };

/** Keep in step with full_caption in engine/app/services/post_publisher.py. */
export function fullCaption(caption: string, hashtags: string[]): string {
  return [caption.trim(), hashtags.join(" ")].filter(Boolean).join("\n\n");
}

export function parseHashtags(raw: string): string[] {
  const tags = raw.split(/[\s,#]+/).map((x) => x.replace(/[^\p{L}\p{N}_]/gu, ""));
  return [...new Set(tags.filter(Boolean))].slice(0, MAX_HASHTAGS).map((x) => `#${x}`);
}

// Emoji would be drawn from a font the poster doesn't have.
export const posterText = (s: string) => s.replace(/\p{Extended_Pictographic}|\u200d|\ufe0f/gu, "").replace(/ {2,}/g, " ").trim();

/** The next time it is `time` (WIB) at least 30 minutes from now, as ISO. */
export function nextSlot(time: string, now = Date.now()): string {
  const [h, m] = (/^\d{2}:\d{2}$/.test(time) ? time : "19:00").split(":").map(Number);
  const wib = new Date(now + 7 * 3600_000);
  let at = Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate(), h, m) - 7 * 3600_000;
  if (at < now + 30 * 60_000) at += 24 * 3600_000;
  return new Date(at).toISOString();
}

export type TargetStatus = "pending" | "publishing" | "published" | "failed" | "unknown";
export type PostState = "draft" | "scheduled" | "publishing" | "published" | "failed" | "unknown";

/** One status for the whole post: what needs attention first. */
export function postState(status: string, targets: { status: string }[]): PostState {
  // No targets left = its accounts were disconnected and deleted: pick accounts again.
  if (status === "draft" || targets.length === 0) return "draft";
  const has = (s: TargetStatus) => targets.some((t) => t.status === s);
  if (has("publishing")) return "publishing";
  if (has("unknown")) return "unknown";
  if (has("failed")) return "failed";
  return has("pending") ? "scheduled" : "published";
}

export const POST_STATE: Record<PostState, { label: string; tone: "slate" | "blue" | "amber" | "emerald" | "red" }> = {
  draft: { label: "Draft", tone: "slate" },
  scheduled: { label: "Terjadwal", tone: "blue" },
  publishing: { label: "Sedang dikirim", tone: "blue" },
  published: { label: "Terbit", tone: "emerald" },
  failed: { label: "Gagal", tone: "red" },
  unknown: { label: "Perlu dicek", tone: "amber" },
};
