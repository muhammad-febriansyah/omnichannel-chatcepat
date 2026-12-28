"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { errorMessage, userError } from "./action-error";
import { db } from "./db";
import { channels, socialPosts, socialPostTargets } from "./db/schema";
import { enginePost } from "./engine-call";
import { ownUpload, renderPoster } from "./post-images";
import { metaPostingEnabled } from "./facebook";
import { changeFacebookPost } from "./meta-posts";
import { MAX_CAPTION, MAX_HASHTAGS, MAX_IMAGES, MAX_OLDER, MAX_SLIDES, POST_TEMPLATES, aiPictures, fullCaption, type AiDraft, type PostInput, type PosterDesign } from "./posting";
import { allowAttempt } from "./rate-limit";
import { requireFeature } from "./entitlements";
import { requireAbility } from "./rbac";
import { requireSession } from "./session";
import { deleteUpload } from "./uploads";
import { getWebSettingsByTenant } from "./web-settings-server";

const line = (max: number, label: string) => z.string().trim().max(max, `${label} maksimal ${max} karakter`);

const upload = z.string().max(300).default("");
const older = z.array(z.string().max(300)).max(MAX_OLDER).default([]);

const postSchema = z.object({
  id: z.uuid().nullable(),
  prompt: line(2000, "Permintaan"),
  caption: line(MAX_CAPTION, "Caption"),
  hashtags: z.array(z.string().regex(/^#[\p{L}\p{N}_]{1,60}$/u, "Hashtag tidak valid")).max(MAX_HASHTAGS, `Maksimal ${MAX_HASHTAGS} hashtag`),
  design: z
    .object({
      mode: z.enum(["ai", "template"]).default("template"),
      image: upload,
      older,
      slides: z
        .array(
          z.object({
            headline: line(60, "Judul poster"),
            subtitle: line(90, "Subjudul"),
            points: z.array(line(70, "Poin")).max(5, "Maksimal 5 poin"),
            footer: line(90, "Ajakan / kontak"),
            idea: line(400, "Deskripsi gambar"),
            image: upload,
            older,
          }),
        )
        .max(MAX_SLIDES - 1)
        .default([]),
      template: z.enum(POST_TEMPLATES.map((t) => t.value)),
      badge: line(30, "Label"),
      headline: line(60, "Judul poster"),
      subtitle: line(90, "Subjudul"),
      points: z.array(line(70, "Poin")).max(5, "Maksimal 5 poin"),
      footer: line(90, "Ajakan / kontak"),
      color: z.string().regex(/^#[0-9a-f]{6}$/i, "Warna tidak valid"),
      background: z.string().max(300),
      photo: z.string().max(300),
      logo: z.boolean(),
      idea: line(400, "Deskripsi gambar"),
    })
    .refine((d) => d.mode === "ai" || d.headline, "Judul poster wajib diisi")
    .nullable(),
  photos: z.array(z.string().max(300)).max(MAX_IMAGES),
  channelIds: z.array(z.uuid()).max(50),
  scheduledAt: z.iso.datetime().nullable(),
});

async function tenantSession() {
  const session = await requireSession();
  requireAbility(session, "broadcast.manage");
  await requireFeature(session, "posts", "Postingan");
  if (!session.tenantId) throw userError("Tenant tidak ditemukan");
  return { session, tenantId: session.tenantId };
}

/** Prompt → poster text, caption, hashtags. Returned as a value so the message survives. */
export async function writePost(prompt: string, slides = 1): Promise<{ draft?: AiDraft; error?: string }> {
  const { session, tenantId } = await tenantSession();
  const text = prompt.trim().slice(0, 2000);
  if (text.length < 3) return { error: "Tulis dulu postingan apa yang mau dibuat" };
  if (!allowAttempt(`post-write:${tenantId}`, 60, 3600_000)) return { error: "Terlalu banyak permintaan dalam 1 jam. Coba lagi nanti." };
  try {
    return { draft: await enginePost<AiDraft>("/posts/write", session.role, { tenant_id: tenantId, prompt: text, slides: Math.min(MAX_SLIDES, Math.max(1, Math.floor(slides) || 1)) }, 55_000) };
  } catch (e) {
    return { error: errorMessage(e) ?? "AI gagal menulis. Coba lagi." };
  }
}

const postFiles = (p: { images: string[]; design: unknown }) => {
  const d = p.design as Partial<PosterDesign> | null;
  const slides = [d, ...(d?.slides ?? [])].flatMap((x) => [x?.image, ...(x?.older ?? [])]);
  return [...new Set([...p.images, d?.background, ...slides])].filter((u) => !!u) as string[];
};

// Posts that went out, or are going out, can't be changed any more. Locks the target
// rows, so the worker can't pick one up in the middle of an edit.
async function lockEditable(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], tenantId: string, id: string) {
  const [post] = await tx
    .select({ id: socialPosts.id, images: socialPosts.images, design: socialPosts.design })
    .from(socialPosts)
    .where(and(eq(socialPosts.id, id), eq(socialPosts.tenantId, tenantId)))
    .for("update");
  if (!post) throw userError("Postingan tidak ditemukan");
  const targets = await tx.select({ status: socialPostTargets.status }).from(socialPostTargets).where(eq(socialPostTargets.postId, id)).for("update");
  if (targets.some((t) => t.status !== "pending")) throw userError("Postingan ini sudah dikirim, jadi tidak bisa diubah");
  return postFiles(post);
}

export async function savePost(input: PostInput, mode: "draft" | "schedule" | "now"): Promise<{ id: string }> {
  const { session, tenantId } = await tenantSession();
  const parsed = postSchema.safeParse(input);
  if (!parsed.success) throw userError(parsed.error.issues[0]?.message ?? "Data tidak valid");
  const v = parsed.data;
  const urls = [...postFiles({ images: v.photos, design: v.design }), v.design?.photo].filter((u) => !!u) as string[];
  if (!urls.every((u) => ownUpload(tenantId, u))) throw userError("Foto tidak valid. Unggah lagi.");
  const ai = v.design?.mode === "ai";
  const drawn = ai && v.design ? aiPictures(v.design) : [];
  const pictures = v.photos.length + (ai ? drawn.length : v.design ? 1 : 0);
  if (pictures > MAX_IMAGES) throw userError(`Maksimal ${MAX_IMAGES} foto per postingan, termasuk poster`);

  const accounts = v.channelIds.length
    ? await db.query.channels.findMany({
        where: and(eq(channels.tenantId, tenantId), inArray(channels.id, v.channelIds), inArray(channels.type, ["facebook", "instagram"])),
        columns: { id: true, type: true, status: true, name: true },
      })
    : [];
  const publish = mode !== "draft";
  if (publish) {
    if (!metaPostingEnabled(tenantId)) throw userError("Posting langsung belum aktif. Simpan sebagai draft atau unduh gambarnya.");
    if (accounts.length === 0) throw userError("Pilih minimal satu akun");
    const off = accounts.find((a) => a.status !== "connected");
    if (off) throw userError(`Akun ${off.name} terputus. Hubungkan ulang di menu Channel.`);
    if (ai && drawn.length <= v.design!.slides.length) throw userError("Ada gambar AI yang belum dibuat. Buat dulu, atau hapus slidenya.");
    if (pictures === 0 && accounts.some((a) => a.type === "instagram")) throw userError("Instagram butuh minimal 1 foto atau poster");
    const text = fullCaption(v.caption, v.hashtags);
    if (!text && pictures === 0) throw userError("Isi caption atau tambahkan foto");
    if (text.length > MAX_CAPTION) throw userError(`Caption dan hashtag maksimal ${MAX_CAPTION} karakter`);
    if (mode === "schedule" && (!v.scheduledAt || Date.parse(v.scheduledAt) <= Date.now())) throw userError("Pilih jadwal yang akan datang");
  }

  const ws = await getWebSettingsByTenant(tenantId);
  const poster = v.design && !ai ? await renderPoster(tenantId, v.design, { name: ws.siteName, logoUrl: ws.logoUrl }) : null;
  const images = [...drawn, ...(poster ? [poster] : []), ...v.photos];
  const row = {
    prompt: v.prompt,
    caption: v.caption,
    hashtags: v.hashtags,
    design: v.design,
    photos: v.photos,
    images,
    status: publish ? "scheduled" : "draft",
    scheduledAt: mode === "now" ? new Date().toISOString() : v.scheduledAt,
    updatedAt: new Date().toISOString(),
  };
  let old: string[] = [];
  let id: string;
  try {
    id = await db.transaction(async (tx) => {
      let postId = v.id;
      if (postId) {
        old = await lockEditable(tx, tenantId, postId);
        await tx.update(socialPosts).set(row).where(eq(socialPosts.id, postId));
        await tx.delete(socialPostTargets).where(eq(socialPostTargets.postId, postId));
      } else {
        [{ id: postId }] = await tx.insert(socialPosts).values({ ...row, tenantId, createdBy: session.id }).returning({ id: socialPosts.id });
      }
      // A draft keeps its chosen accounts too; only scheduled posts are picked up.
      if (accounts.length) await tx.insert(socialPostTargets).values(accounts.map((a) => ({ tenantId, postId: postId!, channelId: a.id })));
      return postId;
    });
  } catch (e) {
    if (poster) await deleteUpload(poster, tenantId);
    throw e;
  }
  // The previous poster and background, and pictures taken out of the post.
  const used = postFiles(row);
  await Promise.all(old.filter((u) => !used.includes(u)).map((u) => deleteUpload(u, `${tenantId}/posts`)));
  revalidatePath("/posts", "layout");
  return { id };
}

/** Take a scheduled post back to draft (not picked up by the worker yet). */
export async function cancelPost(id: string): Promise<void> {
  const { tenantId } = await tenantSession();
  if (!z.uuid().safeParse(id).success) throw userError("Postingan tidak ditemukan");
  await db.transaction(async (tx) => {
    await lockEditable(tx, tenantId, id);
    await tx.update(socialPosts).set({ status: "draft", updatedAt: sql`now()` }).where(eq(socialPosts.id, id));
  });
  revalidatePath("/posts", "layout");
}

export async function deletePost(id: string): Promise<void> {
  const { tenantId } = await tenantSession();
  if (!z.uuid().safeParse(id).success) throw userError("Postingan tidak ditemukan");
  const files = await db.transaction(async (tx) => {
    const [post] = await tx
      .select({ images: socialPosts.images, design: socialPosts.design })
      .from(socialPosts)
      .where(and(eq(socialPosts.id, id), eq(socialPosts.tenantId, tenantId)))
      .for("update");
    if (!post) throw userError("Postingan tidak ditemukan");
    const targets = await tx.select({ status: socialPostTargets.status }).from(socialPostTargets).where(eq(socialPostTargets.postId, id)).for("update");
    if (targets.some((t) => t.status === "publishing")) throw userError("Postingan sedang dikirim. Tunggu sampai selesai.");
    await tx.delete(socialPosts).where(eq(socialPosts.id, id));
    return postFiles(post);
  });
  await Promise.all(files.map((u) => deleteUpload(u, `${tenantId}/posts`)));
  revalidatePath("/posts", "layout");
}

/** After a failed or unclear send: send again, or (unclear only) note that it is live. */
export async function resolveTarget(targetId: string, how: "retry" | "live"): Promise<void> {
  const { tenantId } = await tenantSession();
  if (!z.uuid().safeParse(targetId).success) throw userError("Postingan tidak ditemukan");
  if (how === "retry" && !metaPostingEnabled(tenantId)) throw userError("Posting langsung belum aktif.");
  const done = await db
    .update(socialPostTargets)
    .set({ status: how === "retry" ? "pending" : "published", error: null, updatedAt: sql`now()`, ...(how === "live" && { publishedAt: sql`now()` }) })
    .where(
      and(
        eq(socialPostTargets.id, targetId),
        eq(socialPostTargets.tenantId, tenantId),
        inArray(socialPostTargets.status, how === "retry" ? ["failed", "unknown"] : ["unknown"]),
      ),
    )
    .returning({ id: socialPostTargets.id });
  if (done.length === 0) throw userError("Status postingan sudah berubah. Muat ulang halaman.");
  revalidatePath("/posts", "layout");
}

/** A post that is live on a Facebook Page, of this tenant. */
async function liveFacebookTarget(targetId: string) {
  const { tenantId } = await tenantSession();
  if (!metaPostingEnabled(tenantId)) throw userError("Posting langsung belum aktif.");
  const [target] = z.uuid().safeParse(targetId).success
    ? await db
        .select({ postId: socialPostTargets.postId, channelId: socialPostTargets.channelId, providerPostId: socialPostTargets.providerPostId })
        .from(socialPostTargets)
        .innerJoin(channels, eq(channels.id, socialPostTargets.channelId))
        .where(and(eq(socialPostTargets.id, targetId), eq(socialPostTargets.tenantId, tenantId), eq(socialPostTargets.status, "published"), eq(channels.type, "facebook")))
    : [];
  if (!target?.providerPostId) throw userError("Postingan tidak ditemukan");
  return { tenantId, ...target, providerPostId: target.providerPostId };
}

/** Change the text of a post on the Facebook Page itself. */
export async function editLivePost(targetId: string, text: string): Promise<void> {
  const caption = text.trim();
  if (!caption) throw userError("Caption wajib diisi");
  if (caption.length > MAX_CAPTION) throw userError(`Caption dan hashtag maksimal ${MAX_CAPTION} karakter`);
  const x = await liveFacebookTarget(targetId);
  await changeFacebookPost(x.tenantId, x.channelId, x.providerPostId, caption);
  // Our copy follows only when this is its one account: the others still show the old text.
  await db
    .update(socialPosts)
    .set({ caption, hashtags: [], updatedAt: sql`now()` })
    .where(and(eq(socialPosts.id, x.postId), sql`(SELECT count(*) FROM ${socialPostTargets} st WHERE st.post_id = ${x.postId}) = 1`));
  revalidatePath("/posts", "layout");
}

/** Delete a post from the Facebook Page itself; ours goes back to draft when no account is left. */
export async function deleteLivePost(targetId: string): Promise<void> {
  const x = await liveFacebookTarget(targetId);
  await changeFacebookPost(x.tenantId, x.channelId, x.providerPostId, null);
  await db.transaction(async (tx) => {
    await tx.delete(socialPostTargets).where(eq(socialPostTargets.id, targetId));
    await tx
      .update(socialPosts)
      .set({ status: "draft", updatedAt: sql`now()` })
      .where(and(eq(socialPosts.id, x.postId), sql`NOT EXISTS (SELECT 1 FROM ${socialPostTargets} st WHERE st.post_id = ${x.postId})`));
  });
  revalidatePath("/posts", "layout");
}
