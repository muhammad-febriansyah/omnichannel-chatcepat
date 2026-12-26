import { z } from "zod";
import { errorMessage } from "@/lib/action-error";
import { enginePost } from "@/lib/engine-call";
import { hasFeature } from "@/lib/entitlements";
import { referenceImage, savePostImage } from "@/lib/post-images";
import { MAX_SLIDES } from "@/lib/posting";
import { allowAttempt } from "@/lib/rate-limit";
import { can } from "@/lib/rbac";
import { getSession } from "@/lib/session";
import { getWebSettingsByTenant } from "@/lib/web-settings-server";

export const runtime = "nodejs";

const text = (max: number) => z.string().trim().max(max);
const body = z
  .object({
    idea: text(400),
    // Without this only a background is drawn, for the template poster.
    poster: z
      .object({
        prompt: text(2000),
        badge: text(30),
        headline: text(60),
        subtitle: text(90),
        points: z.array(text(70)).max(5),
        footer: text(90),
        color: z.string().regex(/^#[0-9a-f]{6}$/i),
        logo: z.boolean(),
        photo: z.string().max(300),
        style: z.string().max(300).default(""), // slide 1, for the slides after it
        slide: z.number().int().min(1).max(MAX_SLIDES).default(1),
        slides: z.number().int().min(1).max(MAX_SLIDES).default(1),
      })
      .optional(),
  })
  .refine((b) => `${b.idea}${b.poster?.prompt ?? ""}${b.poster?.headline ?? ""}`.length >= 3);

// The poster request for the engine, with the real product and logo as pictures to work from.
async function posterRequest(tenantId: string, p: NonNullable<z.infer<typeof body>["poster"]>) {
  const { logo, photo, style, ...texts } = p;
  const brand = await getWebSettingsByTenant(tenantId);
  const [product, logoImage, first] = await Promise.all([
    referenceImage(tenantId, photo, 1024),
    logo ? referenceImage(tenantId, brand.logoUrl, 512) : null,
    referenceImage(tenantId, style, 768),
  ]);
  return { ...texts, business: brand.siteName, show_brand: logo, product, logo: logoImage, style: first };
}

// POST /api/posts/image: AI picture for a post. { url } or { error }, always status 200
// once started: drawing can take over a minute, and the spaces sent meanwhile (JSON
// ignores them) keep proxies from cutting the connection at 60 seconds.
export async function POST(request: Request) {
  const session = await getSession();
  const tenantId = session?.tenantId;
  if (!tenantId || !can(session, "broadcast.manage") || !(await hasFeature(session, "posts"))) return Response.json({ error: "Tidak diizinkan" }, { status: 403 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Tulis dulu gambar apa yang mau dibuat" }, { status: 400 });
  if (!allowAttempt(`post-image:${tenantId}`, 40, 3600_000)) {
    return Response.json({ error: "Terlalu banyak gambar dalam 1 jam. Coba lagi nanti." }, { status: 429 });
  }
  const enc = new TextEncoder();
  let beat: ReturnType<typeof setInterval>;
  let closed = false;
  const stream = new ReadableStream({
    async start(out) {
      const send = (s: string) => {
        if (!closed) out.enqueue(enc.encode(s));
      };
      beat = setInterval(() => send(" "), 10_000);
      let result: { url?: string; error?: string };
      try {
        const { idea, poster } = parsed.data;
        const request = { tenant_id: tenantId, idea, poster: poster && (await posterRequest(tenantId, poster)) };
        const { image } = await enginePost<{ image: string }>("/posts/image", session.role, request, 170_000);
        result = { url: await savePostImage(tenantId, Buffer.from(image, "base64"), !poster) };
      } catch (e) {
        const slow = e instanceof Error && e.name === "TimeoutError";
        result = { error: slow ? "Gambar terlalu lama dibuat. Coba lagi." : (errorMessage(e) ?? "Gambar gagal dibuat") };
      }
      clearInterval(beat);
      send(JSON.stringify(result));
      if (!closed) out.close();
    },
    cancel() {
      closed = true;
      clearInterval(beat);
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
