import "server-only";
import type { Metadata } from "next";
import { unstable_cache } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { platformSettings, tenants } from "./db/schema";
import { getSession } from "./session";
import {
  DEFAULT_WEB_SETTINGS,
  PLATFORM_ICON,
  PLATFORM_LOGO,
  normalizeWebSettings,
  tenantWebDefaults,
  type WebSettings,
} from "./web-settings";

// Tag cache branding platform. Disegarkan oleh savePlatformWebSettings (updateTag).
export const PLATFORM_SETTINGS_TAG = "platform-settings";

// Tenant: default branding = nama tenant (bukan ChatCepat platform).
function pickWebSettings(t?: { name?: string; settings: unknown }): WebSettings {
  const base = tenantWebDefaults(t?.name ?? "Workspace");
  return normalizeWebSettings((t?.settings as Record<string, unknown> | undefined)?.web_settings, base);
}

async function readTenant(where: ReturnType<typeof eq>): Promise<WebSettings> {
  try {
    const t = await db.query.tenants.findFirst({ where });
    return pickWebSettings(t);
  } catch {
    return DEFAULT_WEB_SETTINGS;
  }
}

export async function getWebSettingsByTenant(tenantId: string): Promise<WebSettings> {
  return readTenant(eq(tenants.id, tenantId));
}

export async function getWebSettingsBySlug(slug: string): Promise<WebSettings> {
  return readTenant(eq(tenants.slug, slug));
}

async function queryPlatformWebSettings(): Promise<WebSettings> {
  const row = await db.query.platformSettings.findFirst({ where: eq(platformSettings.id, 1) });
  return normalizeWebSettings(row?.webSettings);
}

// Baca langsung dari DB (tanpa cache) — dipakai halaman edit admin supaya selalu segar.
export async function readPlatformWebSettings(): Promise<WebSettings> {
  try {
    return await queryPlatformWebSettings();
  } catch {
    return DEFAULT_WEB_SETTINGS;
  }
}

// Branding publik (landing/login/kontak/legal) untuk pengunjung anonim.
// Di-cache lintas request; satu baris kecil, berubah hanya saat admin menyimpan.
// Query yang gagal melempar error supaya hasil default tidak ikut tersimpan 1 jam.
const cachedPlatformWebSettings = unstable_cache(queryPlatformWebSettings, ["platform-web-settings"], {
  tags: [PLATFORM_SETTINGS_TAG],
  revalidate: 3600,
});

// DB mati: driver postgres menunggu makin lama tiap gagal konek (sampai puluhan detik).
// Halaman publik menunggu paling lama 3 detik, lalu memakai default selama 30 detik sebelum mencoba lagi.
const SETTINGS_TIMEOUT_MS = 3_000;
const SETTINGS_RETRY_MS = 30_000;
let settingsRetryAt = 0;

async function loadPublicWebSettings(): Promise<WebSettings> {
  if (Date.now() < settingsRetryAt) return DEFAULT_WEB_SETTINGS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      cachedPlatformWebSettings(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("platform settings timeout")), SETTINGS_TIMEOUT_MS);
      }),
    ]);
  } catch {
    settingsRetryAt = Date.now() + SETTINGS_RETRY_MS;
    return DEFAULT_WEB_SETTINGS;
  } finally {
    clearTimeout(timer);
  }
}

export async function getPublicWebSettings(): Promise<WebSettings> {
  const ws = await loadPublicWebSettings();
  return {
    ...ws,
    logoUrl: ws.logoUrl || PLATFORM_LOGO,
    faviconUrl: ws.faviconUrl || ws.logoUrl || PLATFORM_ICON,
  };
}

// Web settings tenant user yang login (untuk metadata app).
// Pengunjung publik → branding platform.
export async function getActiveWebSettings(): Promise<WebSettings> {
  const session = await getSession();
  if (session?.tenantId) return getWebSettingsByTenant(session.tenantId);
  return getPublicWebSettings();
}

export function siteBaseUrl(): string {
  return (process.env.APP_BASE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}

// Bangun objek Metadata Next dari WebSettings.
export function metadataFrom(ws: WebSettings): Metadata {
  // metadataBase: resolusi URL absolut utk OG/Twitter image (crawler butuh absolut).
  const base = siteBaseUrl();
  const title = ws.seo.title || ws.siteName;
  const description = ws.seo.description || ws.description;
  const keywords = ws.seo.keywords
    ? ws.seo.keywords.split(",").map((k) => k.trim()).filter(Boolean)
    : undefined;
  const ogImages = ws.seo.ogImage ? [{ url: ws.seo.ogImage }] : undefined;
  // Favicon dari DB di semua slot (favicon, shortcut, apple-touch).
  // Prioritas: faviconUrl khusus → fallback ke logo brand.
  const iconUrl = ws.faviconUrl || ws.logoUrl || undefined;
  const icons = iconUrl ? { icon: iconUrl, shortcut: iconUrl, apple: iconUrl } : undefined;
  const twitterHandle = ws.social.twitter
    ? `@${ws.social.twitter.replace(/\/+$/, "").replace(/^.*\/(@)?/, "").replace(/^@/, "")}`
    : undefined;

  return {
    metadataBase: new URL(base),
    applicationName: ws.siteName,
    title: { default: title, template: `%s · ${ws.siteName}` },
    description,
    keywords,
    icons,
    authors: [{ name: ws.siteName }],
    creator: ws.siteName,
    publisher: ws.siteName,
    robots: ws.seo.indexable ? { index: true, follow: true } : { index: false, follow: false },
    openGraph: {
      type: "website",
      locale: "id_ID",
      url: base,
      title,
      description,
      siteName: ws.siteName,
      images: ogImages,
    },
    twitter: {
      card: "summary_large_image",
      site: twitterHandle,
      creator: twitterHandle,
      title,
      description,
      images: ws.seo.ogImage ? [ws.seo.ogImage] : undefined,
    },
  };
}
