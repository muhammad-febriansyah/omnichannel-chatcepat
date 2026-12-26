import { z } from "zod";
import { errorMessage } from "@/lib/action-error";
import { enginePost } from "@/lib/engine-call";
import { hasFeature } from "@/lib/entitlements";
import { savePostImage } from "@/lib/post-images";
import { allowAttempt } from "@/lib/rate-limit";
import { can } from "@/lib/rbac";
import { getSession } from "@/lib/session";

export const runtime = "nodejs";

const body = z.object({ idea: z.string().trim().min(3).max(400) });

// POST /api/posts/background: idea → AI picture. { url } or { error }, always status 200
// once started: drawing can take over a minute, and the spaces sent meanwhile (JSON
// ignores them) keep proxies from cutting the connection at 60 seconds.
export async function POST(request: Request) {
  const session = await getSession();
  const tenantId = session?.tenantId;
  if (!tenantId || !can(session, "broadcast.manage") || !(await hasFeature(session, "posts"))) return Response.json({ error: "Tidak diizinkan" }, { status: 403 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Tulis ide latar dulu" }, { status: 400 });
  if (!allowAttempt(`post-image:${tenantId}`, 20, 3600_000)) {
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
        const { image } = await enginePost<{ image: string }>("/posts/background", session.role, { tenant_id: tenantId, idea: parsed.data.idea }, 170_000);
        result = { url: await savePostImage(tenantId, Buffer.from(image, "base64"), true) };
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
