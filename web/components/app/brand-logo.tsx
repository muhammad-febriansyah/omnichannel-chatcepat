"use client";

import { useState } from "react";
import { CCLogo } from "@/components/app/charts";
import { cn } from "@/lib/utils";
import { DEFAULT_WEB_SETTINGS, PLATFORM_ICON, PLATFORM_LOGO } from "@/lib/web-settings";

// Logo brand dari web_settings (DB). Kosong / gagal dimuat → logo statis ChatCepat,
// atau bulan + nama untuk brand tenant (tenant tidak memakai logo ChatCepat).
export function BrandLogo({
  logoUrl,
  siteName,
  variant = "dark",
  size = 28,
  withWordmark = true,
  className,
}: {
  logoUrl?: string | null;
  siteName?: string | null;
  variant?: "white" | "dark";
  size?: number;
  withWordmark?: boolean;
  className?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const isPlatform = !siteName || siteName === DEFAULT_WEB_SETTINGS.siteName;
  const url = logoUrl && logoUrl !== failedUrl ? logoUrl : isPlatform ? PLATFORM_LOGO : null;

  if (!url) return <CCLogo variant={variant} size={size} withWordmark={withWordmark} wordmark={siteName || undefined} />;

  // The static logo is the last resort: never mark it failed, or the two URLs would alternate forever.
  const markFailed = () => {
    if (url !== PLATFORM_LOGO) setFailedUrl(url);
  };

  return (
    // eslint-disable-next-line @next/next/no-img-element -- aset brand dari web_settings (upload tenant)
    <img
      // onError tidak terpanggil bila gambar gagal sebelum hydration, jadi dicek juga saat mount.
      ref={(img) => {
        if (img?.complete && img.naturalWidth === 0) markFailed();
      }}
      onError={markFailed}
      src={url === PLATFORM_LOGO && !withWordmark ? PLATFORM_ICON : url}
      alt={siteName || "Logo"}
      style={{ height: size }}
      className={cn("w-auto max-w-[160px] object-contain", className)}
    />
  );
}
