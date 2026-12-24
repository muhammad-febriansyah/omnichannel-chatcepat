import "server-only";
import { userError } from "@/lib/action-error";
import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

// Direktori upload PERSISTEN — di luar public/ supaya tahan rebuild container
// (mount volume ke UPLOAD_DIR). Disajikan lewat route /uploads/[...path].
export const UPLOAD_DIR = process.env.UPLOAD_DIR ?? path.join(process.cwd(), "var", "uploads");

// Resolusi path aman di dalam UPLOAD_DIR (cegah path traversal). null = invalid.
export function resolveUpload(relParts: string[]): string | null {
  const rel = path.normalize(relParts.join("/"));
  const base = path.resolve(UPLOAD_DIR);
  const full = path.resolve(base, rel);
  if (full !== base && !full.startsWith(base + path.sep)) return null;
  return full;
}

// Format gambar foto (tanpa SVG — hindari XSS payload di aset user).
export const IMAGE_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

// The real image format from the first bytes. file.type comes from the browser and can
// claim anything; a file that is not one of these must not be stored as an image.
export function sniffImage(buf: Buffer): { ext: string; mime: string } | null {
  const ascii = (from: number, to: number) => buf.toString("latin1", from, to);
  if (ascii(0, 8) === "\x89PNG\r\n\x1a\n") return { ext: "png", mime: "image/png" };
  if (ascii(0, 3) === "\xff\xd8\xff") return { ext: "jpg", mime: "image/jpeg" };
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return { ext: "webp", mime: "image/webp" };
  if (/^GIF8[79]a$/.test(ascii(0, 6))) return { ext: "gif", mime: "image/gif" };
  if (ascii(0, 4) === "\0\0\x01\0") return { ext: "ico", mime: "image/x-icon" };
  return null;
}
export const IMAGE_MAX_BYTES = 2 * 1024 * 1024; // 2 MB

// Simpan file gambar ke UPLOAD_DIR/<segment>/, balikkan URL /uploads/<segment>/<name>.
export async function saveImage(file: File, segment: string): Promise<string> {
  if (file.size > IMAGE_MAX_BYTES) throw userError("Ukuran maksimal 2 MB");
  const buf = Buffer.from(await file.arrayBuffer());
  const ext = sniffImage(buf)?.ext;
  if (!IMAGE_EXT[file.type] || !ext || ext === "ico") throw userError("Format harus PNG, JPG, WebP, atau GIF");
  const dir = path.join(UPLOAD_DIR, segment);
  await mkdir(dir, { recursive: true });
  const name = `${randomUUID()}.${ext}`;
  await writeFile(path.join(dir, name), buf);
  return `/uploads/${segment}/${name}`;
}

// Hapus file upload lokal dari URL /uploads/<...>. URL-nya berasal dari input user, jadi
// hanya file di folder `owner` (tenant id, atau "_platform") yang boleh dihapus.
// Diam kalau bukan URL lokal / milik folder lain / file sudah hilang.
export async function deleteUpload(url: string | null | undefined, owner: string): Promise<void> {
  if (!url || !url.startsWith("/uploads/")) return;
  const parts = url.slice("/uploads/".length).split("/").filter(Boolean);
  const full = resolveUpload(parts);
  if (!full || !full.startsWith(path.resolve(UPLOAD_DIR, owner) + path.sep)) return;
  try {
    await unlink(full);
  } catch {
    /* file sudah tidak ada — abaikan */
  }
}
