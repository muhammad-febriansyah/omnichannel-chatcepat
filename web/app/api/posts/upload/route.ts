import { errorMessage } from "@/lib/action-error";
import { hasFeature } from "@/lib/entitlements";
import { savePostImage } from "@/lib/post-images";
import { can } from "@/lib/rbac";
import { getSession } from "@/lib/session";

export const runtime = "nodejs";

const MAX_BYTES = 10 * 1024 * 1024;

// POST /api/posts/upload: one photo for a post → { url } of a JPEG Meta accepts.
export async function POST(request: Request) {
  const session = await getSession();
  if (!session?.tenantId || !can(session, "broadcast.manage") || !(await hasFeature(session, "posts"))) return Response.json({ error: "Tidak diizinkan" }, { status: 403 });
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Foto wajib diunggah" }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ error: "Ukuran foto maksimal 10 MB" }, { status: 413 });
  try {
    return Response.json({ url: await savePostImage(session.tenantId, Buffer.from(await file.arrayBuffer()), form.has("background")) });
  } catch (e) {
    return Response.json({ error: errorMessage(e) ?? "Gagal mengunggah" }, { status: 400 });
  }
}
