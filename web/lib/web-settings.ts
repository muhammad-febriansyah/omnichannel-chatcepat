// Pengaturan website/brand (client-safe).
// - Platform (situs publik ChatCepat): tabel platform_settings (satu baris, id = 1).
// - Tenant (branding workspace): tenants.settings.web_settings.
export interface WebSettings {
  siteName: string;
  tagline: string;
  description: string;
  logoUrl: string;
  faviconUrl: string;
  themeColor: string;
  seo: { title: string; description: string; keywords: string; ogImage: string; indexable: boolean };
  social: {
    instagram: string;
    facebook: string;
    twitter: string;
    tiktok: string;
    youtube: string;
    linkedin: string;
    telegram: string;
    whatsapp: string;
  };
  contact: { email: string; phone: string; address: string; hours: string };
  maps: { embedUrl: string; link: string };
  tracking: { ga4Id: string; gtmId: string; metaPixelId: string };
  footer: { about: string; copyright: string };
}

// Static ChatCepat assets (public/), used when the platform has no uploaded logo/favicon or they fail to load.
export const PLATFORM_LOGO = "/logo.png";
export const PLATFORM_ICON = "/icon.png";

export type SocialKey = keyof WebSettings["social"];

// Default platform (ChatCepat). Dipakai bila baris platform_settings belum ada / field kosong.
export const DEFAULT_WEB_SETTINGS: WebSettings = {
  siteName: "ChatCepat",
  tagline: "Satu Inbox untuk Semua Pelanggan",
  description:
    "Platform omnichannel chat dan AI sales untuk bisnis Indonesia. Satu inbox, balasan otomatis, penjualan lebih cepat.",
  logoUrl: "",
  faviconUrl: "",
  themeColor: "#1d4ed8",
  seo: {
    title: "ChatCepat — Omnichannel Inbox & AI Sales Agent",
    description:
      "Kelola WhatsApp, Instagram, Facebook, dan Telegram dari satu inbox. Balas otomatis dengan AI, broadcast patuh aturan, kolaborasi tim.",
    keywords: "whatsapp, omnichannel, customer service, broadcast, ai agent, chatbot, umkm",
    ogImage: "",
    indexable: true,
  },
  // Same accounts as the live site, so the footer keeps its icons while the database is down.
  // A field the admin saved as empty stays empty.
  social: {
    instagram: "https://instagram.com/chatcepat",
    facebook: "https://facebook.com/chatcepat",
    twitter: "",
    tiktok: "https://tiktok.com/@chatcepat",
    youtube: "https://youtube.com/@chatcepat",
    linkedin: "https://linkedin.com/company/chatcepat",
    telegram: "",
    whatsapp: "",
  },
  contact: { email: "cs@chatcepat.id", phone: "", address: "", hours: "" },
  maps: { embedUrl: "", link: "" },
  tracking: { ga4Id: "", gtmId: "", metaPixelId: "" },
  footer: { about: "", copyright: "" },
};

// Default branding TENANT (bukan platform): pakai nama tenant, sisanya kosong.
// Tenant tak boleh mewarisi nama/logo/SEO/sosial ChatCepat sebagai miliknya.
export function tenantWebDefaults(tenantName: string): WebSettings {
  const name = tenantName.trim() || "Workspace";
  return {
    siteName: name,
    tagline: "",
    description: "",
    logoUrl: "",
    faviconUrl: "",
    themeColor: "",
    seo: { title: name, description: "", keywords: "", ogImage: "", indexable: true },
    social: { instagram: "", facebook: "", twitter: "", tiktok: "", youtube: "", linkedin: "", telegram: "", whatsapp: "" },
    contact: { email: "", phone: "", address: "", hours: "" },
    maps: { embedUrl: "", link: "" },
    tracking: { ga4Id: "", gtmId: "", metaPixelId: "" },
    footer: { about: "", copyright: "" },
  };
}

function str(v: unknown, fallback: string): string {
  return typeof v === "string" ? v : fallback;
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === "boolean" ? v : fallback;
}

// Isi tiap field dari raw; kalau tak ada / tipe salah → nilai base.
// Platform pakai DEFAULT_WEB_SETTINGS; tenant pakai tenantWebDefaults.
export function normalizeWebSettings(raw: unknown, base: WebSettings = DEFAULT_WEB_SETTINGS): WebSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof WebSettings, unknown>>;
  const d = base;
  const obj = <T,>(v: unknown) => (v && typeof v === "object" ? v : {}) as Partial<T>;
  const seo = obj<WebSettings["seo"]>(r.seo);
  const social = obj<WebSettings["social"]>(r.social);
  const contact = obj<WebSettings["contact"]>(r.contact);
  const maps = obj<WebSettings["maps"]>(r.maps);
  const tracking = obj<WebSettings["tracking"]>(r.tracking);
  const footer = obj<WebSettings["footer"]>(r.footer);
  return {
    siteName: str(r.siteName, d.siteName),
    tagline: str(r.tagline, d.tagline),
    description: str(r.description, d.description),
    logoUrl: str(r.logoUrl, d.logoUrl),
    faviconUrl: str(r.faviconUrl, d.faviconUrl),
    themeColor: str(r.themeColor, d.themeColor),
    seo: {
      title: str(seo.title, d.seo.title),
      description: str(seo.description, d.seo.description),
      keywords: str(seo.keywords, d.seo.keywords),
      ogImage: str(seo.ogImage, d.seo.ogImage),
      indexable: bool(seo.indexable, d.seo.indexable),
    },
    social: {
      instagram: str(social.instagram, d.social.instagram),
      facebook: str(social.facebook, d.social.facebook),
      twitter: str(social.twitter, d.social.twitter),
      tiktok: str(social.tiktok, d.social.tiktok),
      youtube: str(social.youtube, d.social.youtube),
      linkedin: str(social.linkedin, d.social.linkedin),
      telegram: str(social.telegram, d.social.telegram),
      whatsapp: str(social.whatsapp, d.social.whatsapp),
    },
    contact: {
      email: str(contact.email, d.contact.email),
      phone: str(contact.phone, d.contact.phone),
      address: str(contact.address, d.contact.address),
      hours: str(contact.hours, d.contact.hours),
    },
    maps: {
      embedUrl: str(maps.embedUrl, d.maps.embedUrl),
      link: str(maps.link, d.maps.link),
    },
    tracking: {
      ga4Id: str(tracking.ga4Id, d.tracking.ga4Id),
      gtmId: str(tracking.gtmId, d.tracking.gtmId),
      metaPixelId: str(tracking.metaPixelId, d.tracking.metaPixelId),
    },
    footer: {
      about: str(footer.about, d.footer.about),
      copyright: str(footer.copyright, d.footer.copyright),
    },
  };
}

// ---------- Validasi + pembersihan sebelum simpan ----------

// Hasil: nilai bersih, atau pesan error pertama (ditampilkan ke admin).
export type PrepareResult = { ok: true; value: WebSettings } | { ok: false; error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HEX_RE = /^#[0-9a-f]{6}$/i;
const GA4_RE = /^G-[A-Z0-9]{4,20}$/;
const GTM_RE = /^GTM-[A-Z0-9]{4,20}$/;
const PIXEL_RE = /^\d{6,20}$/;
const MAPS_HOSTS = new Set(["www.google.com", "google.com", "maps.google.com", "www.google.co.id", "google.co.id"]);

// "instagram.com/x" → "https://instagram.com/x". Tolak skema selain http(s).
function cleanUrl(v: string): string | null {
  const s = v.trim();
  if (!s) return "";
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s.replace(/^\/+/, "")}`;
  try {
    const u = new URL(withScheme);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

// Aset gambar: path lokal hasil upload ("/uploads/…") atau URL http(s).
function cleanAsset(v: string): string | null {
  const s = v.trim();
  if (!s) return "";
  if (s.startsWith("/") && !s.startsWith("//")) return s;
  return cleanUrl(s);
}

// Terima URL embed Google Maps atau kode <iframe …> utuh; ambil src-nya.
// Hanya host Google Maps + path /maps supaya iframe tak bisa dipakai memuat situs lain.
export function extractMapsEmbed(v: string): string | null {
  const s = v.trim();
  if (!s) return "";
  const src = /<iframe[\s\S]*?\ssrc=["']([^"']+)["']/i.exec(s)?.[1] ?? s;
  try {
    const u = new URL(src.replace(/&amp;/g, "&"));
    if (u.protocol !== "https:") return null;
    if (!MAPS_HOSTS.has(u.hostname) || !u.pathname.startsWith("/maps")) return null;
    // /maps/embed?pb=… (dari "Sematkan peta") atau /maps?q=…&output=embed.
    const isEmbed = u.pathname.startsWith("/maps/embed") || u.searchParams.get("output") === "embed";
    return isEmbed ? u.toString() : null;
  } catch {
    return null;
  }
}

// 0812… / +62 812… → 62812… (format wa.me).
export function normalizeWhatsapp(v: string): string {
  const digits = v.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  return digits;
}

export function prepareWebSettings(input: unknown, base?: WebSettings): PrepareResult {
  const v = normalizeWebSettings(input, base);
  const t = (s: string) => s.trim();

  const out: WebSettings = {
    ...v,
    siteName: t(v.siteName),
    tagline: t(v.tagline),
    description: t(v.description),
    themeColor: t(v.themeColor),
    seo: { ...v.seo, title: t(v.seo.title), description: t(v.seo.description), keywords: t(v.seo.keywords) },
    contact: { email: t(v.contact.email), phone: t(v.contact.phone), address: t(v.contact.address), hours: t(v.contact.hours) },
    tracking: { ga4Id: t(v.tracking.ga4Id).toUpperCase(), gtmId: t(v.tracking.gtmId).toUpperCase(), metaPixelId: t(v.tracking.metaPixelId) },
    footer: { about: t(v.footer.about), copyright: t(v.footer.copyright) },
  };

  if (!out.siteName) return { ok: false, error: "Nama situs wajib diisi" };
  if (out.siteName.length > 60) return { ok: false, error: "Nama situs maksimal 60 karakter" };
  if (out.themeColor && !HEX_RE.test(out.themeColor)) return { ok: false, error: "Warna tema harus format hex, mis. #1d4ed8" };
  if (out.contact.email && !EMAIL_RE.test(out.contact.email)) return { ok: false, error: "Format email kontak tidak valid" };

  const assets: [keyof Pick<WebSettings, "logoUrl" | "faviconUrl">, string][] = [
    ["logoUrl", "Logo"],
    ["faviconUrl", "Favicon"],
  ];
  for (const [k, label] of assets) {
    const c = cleanAsset(out[k]);
    if (c === null) return { ok: false, error: `URL ${label} tidak valid` };
    out[k] = c;
  }
  const og = cleanAsset(out.seo.ogImage);
  if (og === null) return { ok: false, error: "URL OG Image tidak valid" };
  out.seo.ogImage = og;

  const social = { ...out.social };
  for (const key of Object.keys(social) as SocialKey[]) {
    if (key === "whatsapp") continue;
    const c = cleanUrl(social[key]);
    if (c === null) return { ok: false, error: `Tautan ${SOCIAL_LABELS[key]} tidak valid` };
    social[key] = c;
  }
  social.whatsapp = normalizeWhatsapp(social.whatsapp);
  if (social.whatsapp && (social.whatsapp.length < 9 || social.whatsapp.length > 15)) {
    return { ok: false, error: "Nomor WhatsApp tidak valid" };
  }
  out.social = social;

  const embed = extractMapsEmbed(out.maps.embedUrl);
  if (embed === null) {
    return { ok: false, error: "Embed maps harus dari Google Maps (Bagikan → Sematkan peta)" };
  }
  const link = cleanUrl(out.maps.link);
  if (link === null) return { ok: false, error: "Tautan Google Maps tidak valid" };
  out.maps = { embedUrl: embed, link };

  if (out.tracking.ga4Id && !GA4_RE.test(out.tracking.ga4Id)) return { ok: false, error: "ID GA4 harus format G-XXXXXXX" };
  if (out.tracking.gtmId && !GTM_RE.test(out.tracking.gtmId)) return { ok: false, error: "ID GTM harus format GTM-XXXXXX" };
  if (out.tracking.metaPixelId && !PIXEL_RE.test(out.tracking.metaPixelId)) {
    return { ok: false, error: "Meta Pixel ID harus berupa angka" };
  }

  return { ok: true, value: out };
}

// ---------- Helper tampilan (dipakai landing, footer, kontak) ----------

export const SOCIAL_LABELS: Record<SocialKey, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  twitter: "X / Twitter",
  tiktok: "TikTok",
  youtube: "YouTube",
  linkedin: "LinkedIn",
  telegram: "Telegram",
  whatsapp: "WhatsApp",
};

export function waLink(ws: WebSettings, text?: string): string | null {
  const num = normalizeWhatsapp(ws.social.whatsapp);
  if (!num) return null;
  return `https://wa.me/${num}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

// Tautan sosmed terisi, urut tampil. WhatsApp → wa.me.
export function socialLinks(ws: WebSettings): { key: SocialKey; label: string; href: string }[] {
  const order: SocialKey[] = ["instagram", "facebook", "tiktok", "youtube", "linkedin", "twitter", "telegram", "whatsapp"];
  return order.flatMap((key) => {
    const href = key === "whatsapp" ? waLink(ws) : ws.social[key];
    return href ? [{ key, label: SOCIAL_LABELS[key], href }] : [];
  });
}

// "{year}" → tahun berjalan. Kosong → "© 2026 {siteName}. Semua hak dilindungi."
export function copyrightText(ws: WebSettings, year = new Date().getFullYear()): string {
  const tpl = ws.footer.copyright || `© {year} ${ws.siteName}. Semua hak dilindungi.`;
  return tpl.replace(/\{year\}/g, String(year));
}

export function telHref(phone: string): string | null {
  const d = phone.replace(/[^\d+]/g, "");
  return d ? `tel:${d}` : null;
}

// Tombol bantuan di sidebar panel: WhatsApp → telepon → email.
export function supportLink(ws: WebSettings): string | null {
  return (
    waLink(ws, `Halo ${ws.siteName}, saya butuh bantuan`) ??
    telHref(ws.contact.phone) ??
    (ws.contact.email ? `mailto:${ws.contact.email}` : null)
  );
}
