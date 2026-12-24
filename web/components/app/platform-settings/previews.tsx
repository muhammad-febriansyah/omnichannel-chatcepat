"use client";

import { Globe, MapPinned, X } from "lucide-react";
import { extractMapsEmbed } from "@/lib/web-settings";
import { cn } from "@/lib/utils";

function hostOf(base: string): string {
  try {
    return new URL(base).host;
  } catch {
    return base;
  }
}

// Kerangka preview: label kecil di atas, isi di bidang abu lembut.
export function PreviewFrame({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-xl border border-border bg-muted/40 p-4", className)}>
      <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}

// Tampilan hasil pencarian Google (judul biru, URL, deskripsi dipotong).
export function GoogleSnippet({
  baseUrl,
  siteName,
  iconUrl,
  title,
  description,
}: {
  baseUrl: string;
  siteName: string;
  iconUrl: string;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-lg bg-background p-4 shadow-xs ring-1 ring-border">
      <div className="flex items-center gap-2.5">
        <span className="grid size-7 shrink-0 place-items-center overflow-hidden rounded-full bg-muted ring-1 ring-border">
          {iconUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- preview aset upload
            <img src={iconUrl} alt="" className="size-4 object-contain" />
          ) : (
            <Globe className="size-3.5 text-muted-foreground" />
          )}
        </span>
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm text-foreground">{siteName || "Nama situs"}</p>
          <p className="truncate text-xs text-muted-foreground">{baseUrl}</p>
        </div>
      </div>
      <p className="mt-2 line-clamp-1 text-lg leading-snug text-[#1a0dab] dark:text-[#8ab4f8]">
        {title || "Judul halaman"}
      </p>
      <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
        {description || "Deskripsi halaman akan tampil di sini. Tulis ringkasan yang membuat orang ingin mengklik."}
      </p>
    </div>
  );
}

// Kartu share (WhatsApp/Facebook/X) dari OG image + judul + deskripsi.
export function ShareCard({
  baseUrl,
  image,
  title,
  description,
}: {
  baseUrl: string;
  image: string;
  title: string;
  description: string;
}) {
  return (
    <div className="overflow-hidden rounded-lg bg-background shadow-xs ring-1 ring-border">
      <div className="grid aspect-[1200/630] place-items-center bg-muted">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- preview aset upload
          <img src={image} alt="" className="size-full object-cover" />
        ) : (
          <p className="px-6 text-center text-xs text-muted-foreground">Belum ada gambar share — link akan tampil tanpa gambar.</p>
        )}
      </div>
      <div className="border-t border-border px-4 py-3">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{hostOf(baseUrl)}</p>
        <p className="mt-0.5 line-clamp-1 text-sm font-semibold text-foreground">{title || "Judul halaman"}</p>
        <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{description || "Deskripsi halaman"}</p>
      </div>
    </div>
  );
}

// Tab browser tiruan: favicon + judul, untuk cek ikon terbaca di ukuran kecil.
export function BrowserTab({ iconUrl, title }: { iconUrl: string; title: string }) {
  return (
    <div className="flex items-end gap-0 rounded-t-lg bg-muted px-2 pt-2">
      <div className="flex h-9 w-full max-w-64 items-center gap-2 rounded-t-lg bg-background px-3 shadow-xs ring-1 ring-border">
        <span className="grid size-4 shrink-0 place-items-center overflow-hidden">
          {iconUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- preview aset upload
            <img src={iconUrl} alt="" className="size-4 object-contain" />
          ) : (
            <Globe className="size-3.5 text-muted-foreground" />
          )}
        </span>
        <span className="min-w-0 flex-1 truncate text-xs text-foreground">{title || "Judul situs"}</span>
        <X className="size-3 shrink-0 text-muted-foreground" />
      </div>
    </div>
  );
}

// Preview iframe peta. Hanya render bila URL lolos validasi (host Google Maps).
export function MapPreview({ value }: { value: string }) {
  const src = extractMapsEmbed(value);
  if (!value.trim()) {
    return (
      <div className="grid aspect-[16/9] place-items-center rounded-xl border border-dashed border-border bg-muted/40 text-center">
        <div className="px-6">
          <MapPinned className="mx-auto size-7 text-muted-foreground/70" />
          <p className="mt-2 text-sm font-medium text-foreground">Belum ada peta</p>
          <p className="mt-0.5 text-xs text-muted-foreground">Tempel kode embed Google Maps di kolom sebelah.</p>
        </div>
      </div>
    );
  }
  if (!src) {
    return (
      <div className="grid aspect-[16/9] place-items-center rounded-xl border border-dashed border-destructive/40 bg-destructive/5 px-6 text-center">
        <p className="text-sm text-destructive">Kode embed tidak dikenali. Pakai menu Bagikan → Sematkan peta di Google Maps.</p>
      </div>
    );
  }
  return (
    <iframe
      key={src}
      src={src}
      title="Preview peta lokasi"
      loading="lazy"
      referrerPolicy="no-referrer-when-downgrade"
      className="aspect-[16/9] w-full rounded-xl border border-border bg-muted"
    />
  );
}
