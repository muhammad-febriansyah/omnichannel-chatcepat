import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { requireSession } from "@/lib/session";
import { can } from "@/lib/rbac";
import { UPLOAD_DIR, sniffImage } from "@/lib/uploads";

export const runtime = "nodejs";

// POST /api/upload — terima file gambar (multipart), simpan ke UPLOAD_DIR/<tenantId>
// (persisten, di luar public/), balikkan { url } /uploads/<tenant>/<name>. Auth + tenant scope.
const MAX_BYTES = 2 * 1024 * 1024; // 2 MB

export async function POST(request: Request) {
  const session = await requireSession();
  if (!session.tenantId || !can(session, "billing.tenant")) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "file wajib diunggah" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return Response.json({ error: "Ukuran maksimal 2 MB" }, { status: 413 });
  }
  const buf = Buffer.from(await file.arrayBuffer());
  const ext = sniffImage(buf)?.ext;
  if (!ext) {
    return Response.json({ error: "Format harus PNG, JPG, WebP, GIF, atau ICO" }, { status: 415 });
  }

  const dir = path.join(UPLOAD_DIR, session.tenantId);
  await mkdir(dir, { recursive: true });
  const name = `${randomUUID()}.${ext}`;
  await writeFile(path.join(dir, name), buf);

  return Response.json({ url: `/uploads/${session.tenantId}/${name}` });
}
