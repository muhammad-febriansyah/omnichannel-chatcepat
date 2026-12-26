import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { Poster } from "@/components/app/posting/poster";
import { userError } from "./action-error";
import { POSTER_H, POSTER_W, type PosterDesign } from "./posting";
import { UPLOAD_DIR, resolveUpload, sniffImage } from "./uploads";

// Pictures for posts. Meta fetches them from our public /uploads URL and takes JPEG only.

const folder = (tenantId: string) => `${tenantId}/posts`;

/** A tenant may only use its own uploads. */
export const ownUpload = (tenantId: string, url: string) => url.startsWith(`/uploads/${tenantId}/`) && !url.includes("..");

/** Any picture → JPEG that Instagram accepts (ratio 4:5 to 1.91:1, at most 1440 px wide).
 *  A poster background keeps its own shape: it is never sent itself, the poster crops it. */
export async function savePostImage(tenantId: string, input: Buffer, background = false): Promise<string> {
  if (!["png", "jpg", "webp"].includes(sniffImage(input)?.ext ?? "")) throw userError("Format harus JPG, PNG, atau WebP");
  let jpeg: Buffer;
  try {
    const turned = await sharp(input, { limitInputPixels: 60_000_000 })
      .rotate()
      .resize({ width: 1440, height: 1800, fit: "inside", withoutEnlargement: true })
      .toBuffer({ resolveWithObject: true });
    const { width: w, height: h } = turned.info;
    const padX = background ? 0 : Math.max(0, Math.ceil(h * 0.8) - w);
    const padY = background ? 0 : Math.max(0, Math.ceil(w / 1.91) - h);
    jpeg = await sharp(turned.data)
      .extend({ left: padX >> 1, right: padX - (padX >> 1), top: padY >> 1, bottom: padY - (padY >> 1), background: "#ffffff" })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 90 })
      .toBuffer();
  } catch {
    throw userError("Foto tidak bisa dibaca. Coba foto lain.");
  }
  const dir = path.join(UPLOAD_DIR, folder(tenantId));
  await mkdir(dir, { recursive: true });
  const name = `${randomUUID()}.jpg`;
  await writeFile(path.join(dir, name), jpeg);
  return `/uploads/${folder(tenantId)}/${name}`;
}

const FONT_DIR = path.join(process.cwd(), "node_modules/@fontsource/plus-jakarta-sans/files");
let fonts: Promise<{ name: string; data: Buffer; weight: 500 | 700 | 800 }[]> | undefined;
const loadFonts = () =>
  (fonts ??= Promise.all(
    ([500, 700, 800] as const).map(async (weight) => ({
      name: "Poster",
      weight,
      data: await readFile(path.join(FONT_DIR, `plus-jakarta-sans-latin-${weight}-normal.woff`)),
    })),
  ));

// Upload URL → data URL in a format next/og reads (no WebP). null = not ours or gone.
async function inline(tenantId: string, url: string, width: number, height: number, png = false): Promise<string | null> {
  const full = ownUpload(tenantId, url) ? resolveUpload(url.slice("/uploads/".length).split("/")) : null;
  if (!full) return null;
  try {
    const img = sharp(await readFile(full)).rotate().resize(width, height, { fit: png ? "inside" : "cover" });
    const data = await (png ? img.png() : img.flatten({ background: "#ffffff" }).jpeg({ quality: 90 })).toBuffer();
    return `data:image/${png ? "png" : "jpeg"};base64,${data.toString("base64")}`;
  } catch {
    return null;
  }
}

/** An upload as base64 PNG for the AI to work from, or null. */
export async function referenceImage(tenantId: string, url: string, size: number): Promise<string | null> {
  return url ? ((await inline(tenantId, url, size, size, true))?.split(",")[1] ?? null) : null;
}

export async function renderPoster(tenantId: string, design: PosterDesign, brand: { name: string; logoUrl: string }): Promise<string> {
  const [fontData, background, photo, logo] = await Promise.all([
    loadFonts(),
    inline(tenantId, design.background, POSTER_W, POSTER_H),
    design.template === "product" ? inline(tenantId, design.photo, 912, 912) : null,
    design.logo ? inline(tenantId, brand.logoUrl, 128, 128, true) : null,
  ]);
  if (design.background && !background) throw userError("Gambar latar tidak ditemukan. Buat atau unggah lagi.");
  const png = new ImageResponse(<Poster font="Poster" design={design} brand={design.logo ? brand.name : ""} logo={logo} background={background} photo={photo} />, {
    width: POSTER_W,
    height: POSTER_H,
    fonts: fontData,
  });
  return savePostImage(tenantId, Buffer.from(await png.arrayBuffer()));
}
