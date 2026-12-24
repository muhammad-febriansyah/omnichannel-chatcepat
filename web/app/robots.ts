import type { MetadataRoute } from "next";
import { getPublicWebSettings, siteBaseUrl } from "@/lib/web-settings-server";

// Izinkan landing + halaman publik. Blok area app (auth) & API.
// "Tampilkan di mesin pencari" dimatikan di pengaturan → blok semua.
export default async function robots(): Promise<MetadataRoute.Robots> {
  const base = siteBaseUrl();
  const ws = await getPublicWebSettings();
  if (!ws.seo.indexable) {
    return { rules: [{ userAgent: "*", disallow: "/" }] };
  }
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/login",
          "/dashboard",
          "/inbox",
          "/contacts",
          "/broadcasts",
          "/templates",
          "/flows",
          "/ai-agent",
          "/reports",
          "/channels",
          "/settings",
          "/billing",
          "/checkout",
          "/profile",
          "/admin",
          "/api/",
        ],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
