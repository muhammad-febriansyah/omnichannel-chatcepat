"use client";

import { useEffect, useState, useTransition } from "react";
import { Controller, useForm, useWatch, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Activity,
  Building2,
  CircleCheck,
  CircleDot,
  Clock,
  ExternalLink,
  ImageIcon,
  Mail,
  MapPin,
  PanelBottom,
  Phone,
  RotateCcw,
  Save,
  Search,
  Share2,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { gooeyToast } from "@/components/ui/goey-toaster";
import { Req } from "@/components/ui/label";
import { SOCIAL_ICONS } from "@/components/app/social-icons";
import { savePlatformWebSettings } from "@/lib/actions";
import { errorMessage } from "@/lib/action-error";
import { copyrightText, extractMapsEmbed, PLATFORM_ICON, SOCIAL_LABELS, type SocialKey, type WebSettings } from "@/lib/web-settings";
import { cn } from "@/lib/utils";
import { AssetUpload } from "./asset-upload";
import { BrowserTab, GoogleSnippet, MapPreview, PreviewFrame, ShareCard } from "./previews";

// ---------- Validasi client (server tetap memvalidasi ulang lewat prepareWebSettings) ----------

const URLISH = /^(https?:\/\/)?[\w-]+(\.[\w-]+)+([/?#]\S*)?$/i;
const link = (label: string) =>
  z.string().trim().max(500, "Maksimal 500 karakter").refine((v) => !v || URLISH.test(v), `Tautan ${label} tidak valid`);
const maxStr = (n: number) => z.string().trim().max(n, `Maksimal ${n} karakter`);

const schema = z.object({
  siteName: z.string().trim().min(1, "Nama situs wajib diisi").max(60, "Maksimal 60 karakter"),
  tagline: maxStr(120),
  description: maxStr(300),
  logoUrl: z.string(),
  faviconUrl: z.string(),
  themeColor: z.string().trim().refine((v) => !v || /^#[0-9a-f]{6}$/i.test(v), "Format hex, mis. #1d4ed8"),
  seo: z.object({
    title: maxStr(70),
    description: maxStr(200),
    keywords: maxStr(300),
    ogImage: z.string(),
    indexable: z.boolean(),
  }),
  social: z.object({
    instagram: link("Instagram"),
    facebook: link("Facebook"),
    twitter: link("X"),
    tiktok: link("TikTok"),
    youtube: link("YouTube"),
    linkedin: link("LinkedIn"),
    telegram: link("Telegram"),
    whatsapp: z.string().trim().refine((v) => !v || /^\+?[\d\s-]{9,20}$/.test(v), "Nomor WhatsApp tidak valid"),
  }),
  contact: z.object({
    email: z.string().trim().refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Format email tidak valid"),
    phone: maxStr(30),
    address: maxStr(300),
    hours: maxStr(120),
  }),
  maps: z.object({
    embedUrl: z.string().trim().refine((v) => extractMapsEmbed(v) !== null, "Harus kode embed dari Google Maps"),
    link: link("Google Maps"),
  }),
  tracking: z.object({
    ga4Id: z.string().trim().refine((v) => !v || /^G-[A-Z0-9]{4,20}$/i.test(v), "Format G-XXXXXXXXXX"),
    gtmId: z.string().trim().refine((v) => !v || /^GTM-[A-Z0-9]{4,20}$/i.test(v), "Format GTM-XXXXXXX"),
    metaPixelId: z.string().trim().refine((v) => !v || /^\d{6,20}$/.test(v), "Hanya angka"),
  }),
  footer: z.object({ about: maxStr(300), copyright: maxStr(160) }),
});

// ---------- Navigasi section ----------

const SECTIONS = [
  { id: "identitas", label: "Identitas", icon: Building2 },
  { id: "aset", label: "Logo & Ikon", icon: ImageIcon },
  { id: "seo", label: "SEO & Share", icon: Search },
  { id: "kontak", label: "Kontak", icon: Phone },
  { id: "peta", label: "Peta Lokasi", icon: MapPin },
  { id: "sosmed", label: "Sosial Media", icon: Share2 },
  { id: "footer", label: "Footer", icon: PanelBottom },
  { id: "tracking", label: "Tracking", icon: Activity },
] as const;
type SectionId = (typeof SECTIONS)[number]["id"];

// Field error → section pertama yang perlu dibuka.
const ERROR_SECTION: Record<string, SectionId> = {
  siteName: "identitas",
  tagline: "identitas",
  description: "identitas",
  themeColor: "identitas",
  seo: "seo",
  contact: "kontak",
  maps: "peta",
  social: "sosmed",
  footer: "footer",
  tracking: "tracking",
};

function useActiveSection(): SectionId {
  const [active, setActive] = useState<SectionId>("identitas");
  useEffect(() => {
    const els = SECTIONS.map((s) => document.getElementById(s.id)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setActive(top.target.id as SectionId);
      },
      { rootMargin: "-15% 0px -70% 0px" },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
  return active;
}

function jumpTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

// ---------- Bagian kecil ----------

function Section({
  id,
  icon: Icon,
  title,
  description,
  children,
}: {
  id: SectionId;
  icon: React.ElementType;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <Card id={id} className="scroll-mt-6 ring-1 ring-border">
      <CardHeader className="border-b border-border">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
            <Icon className="size-[18px]" />
          </span>
          <div className="min-w-0">
            <CardTitle className="text-base font-semibold">{title}</CardTitle>
            <CardDescription className="mt-0.5">{description}</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">{children}</CardContent>
    </Card>
  );
}

function Field({
  id,
  label,
  hint,
  error,
  count,
  required,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  hint?: React.ReactNode;
  error?: string;
  count?: { value: number; ideal: number };
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-foreground">
          {label} {required && <Req />}
        </label>
        {count && (
          <span
            className={cn(
              "text-xs tabular-nums",
              count.value > count.ideal ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground",
            )}
          >
            {count.value}/{count.ideal}
          </span>
        )}
      </div>
      {children}
      {error ? (
        <p className="mt-1.5 text-xs text-destructive">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

// Input dengan ikon di kiri.
function IconInput({ icon: Icon, className, ...props }: React.ComponentProps<typeof Input> & { icon: React.ElementType }) {
  return (
    <div className="relative">
      <Icon className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input {...props} className={cn("pl-11 pr-4", className)} />
    </div>
  );
}

const SOCIAL_FIELDS: { key: Exclude<SocialKey, "whatsapp">; ph: string }[] = [
  { key: "instagram", ph: "instagram.com/akunmu" },
  { key: "facebook", ph: "facebook.com/halamanmu" },
  { key: "tiktok", ph: "tiktok.com/@akunmu" },
  { key: "youtube", ph: "youtube.com/@kanalmu" },
  { key: "linkedin", ph: "linkedin.com/company/perusahaanmu" },
  { key: "twitter", ph: "x.com/akunmu" },
  { key: "telegram", ph: "t.me/kanalmu" },
];

// ---------- Form utama ----------

export function PlatformSettingsForm({
  initial,
  baseUrl,
  updatedLabel,
}: {
  initial: WebSettings;
  baseUrl: string;
  updatedLabel: string | null;
}) {
  const [pending, start] = useTransition();
  const [savedAt, setSavedAt] = useState(updatedLabel);
  const active = useActiveSection();

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isDirty },
  } = useForm<WebSettings>({
    resolver: zodResolver(schema),
    defaultValues: initial,
    mode: "onBlur",
  });
  const v = useWatch({ control }) as WebSettings;

  // Peringatan saat meninggalkan halaman dengan perubahan belum disimpan.
  useEffect(() => {
    if (!isDirty) return;
    const onLeave = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [isDirty]);

  const setAsset = (name: "logoUrl" | "faviconUrl" | "seo.ogImage", url: string) =>
    setValue(name, url, { shouldDirty: true });

  function onValid(values: WebSettings) {
    start(async () => {
      const job = savePlatformWebSettings(values);
      gooeyToast.promise(job, {
        loading: "Menyimpan pengaturan…",
        success: "Pengaturan website tersimpan",
        error: (e: unknown) => errorMessage(e) ?? "Gagal menyimpan",
      });
      try {
        const saved = await job;
        reset(saved); // nilai bersih dari server (mis. 0812… → 62812…)
        setSavedAt("baru saja");
      } catch {
        /* toast sudah tampil */
      }
    });
  }

  function onInvalid(errs: FieldErrors<WebSettings>) {
    const first = Object.keys(errs)[0];
    const section = first ? ERROR_SECTION[first] : undefined;
    if (section) jumpTo(section);
    gooeyToast.error("Periksa kembali isian yang ditandai merah");
  }

  const title = v.seo?.title || v.siteName;
  const description = v.seo?.description || v.description;
  const icon = v.faviconUrl || v.logoUrl || PLATFORM_ICON;

  return (
    <form onSubmit={handleSubmit(onValid, onInvalid)} noValidate className="grid grid-cols-1 gap-6 lg:grid-cols-[208px_minmax(0,1fr)] lg:gap-8">
      {/* Navigasi section — sidebar di desktop, pill bergulir di mobile */}
      <nav aria-label="Bagian pengaturan" className="lg:sticky lg:top-6 lg:self-start">
        <ul className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0">
          {SECTIONS.map(({ id, label, icon: Icon }) => {
            const hasError = Object.entries(ERROR_SECTION).some(([k, s]) => s === id && k in errors);
            return (
              <li key={id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => jumpTo(id)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors",
                    active === id
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <Icon className="size-4 shrink-0" />
                  <span className="whitespace-nowrap">{label}</span>
                  {hasError && <span className="ml-auto size-1.5 rounded-full bg-destructive" aria-label="ada error" />}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mt-4 hidden border-t border-border pt-4 lg:block">
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ExternalLink className="size-4" /> Lihat situs
          </a>
        </div>
      </nav>

      <div className="min-w-0 space-y-6">
        {/* ---------- Identitas ---------- */}
        <Section id="identitas" icon={Building2} title="Identitas" description="Nama dan deskripsi yang mewakili situs di semua halaman publik.">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field required id="siteName" label="Nama situs" error={errors.siteName?.message} count={{ value: v.siteName?.length ?? 0, ideal: 60 }}>
              <Input id="siteName" placeholder="ChatCepat" {...register("siteName")} aria-invalid={!!errors.siteName} />
            </Field>
            <Field id="tagline" label="Tagline" error={errors.tagline?.message} hint="Kalimat pendek di bawah nama, mis. di halaman login.">
              <Input id="tagline" placeholder="Semua chat pelanggan di satu tempat" {...register("tagline")} aria-invalid={!!errors.tagline} />
            </Field>
          </div>
          <Field
            id="description"
            label="Deskripsi singkat"
            error={errors.description?.message}
            hint="Tampil di footer dan dipakai sebagai meta description bila kolom SEO kosong."
            count={{ value: v.description?.length ?? 0, ideal: 160 }}
          >
            <Textarea id="description" placeholder="Jelaskan produk dalam 1–2 kalimat." rows={3} {...register("description")} aria-invalid={!!errors.description} className="resize-none" />
          </Field>
          <Field id="themeColor" label="Warna tema" error={errors.themeColor?.message} hint="Warna bilah browser di ponsel (Chrome Android, Safari).">
            <div className="flex max-w-xs items-center gap-2">
              <Controller
                control={control}
                name="themeColor"
                render={({ field }) => (
                  <input
                    type="color"
                    aria-label="Pilih warna tema"
                    value={/^#[0-9a-f]{6}$/i.test(field.value) ? field.value : "#1d4ed8"}
                    onChange={(e) => field.onChange(e.target.value)}
                    className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-input bg-background p-1"
                  />
                )}
              />
              <Input id="themeColor" {...register("themeColor")} placeholder="#1d4ed8" aria-invalid={!!errors.themeColor} className="h-11 font-mono uppercase" />
            </div>
          </Field>
        </Section>

        {/* ---------- Logo & Ikon ---------- */}
        <Section id="aset" icon={ImageIcon} title="Logo & Ikon" description="Aset brand untuk navbar, footer, halaman login, dan tab browser.">
          <AssetUpload
            label="Logo"
            hint="PNG/WebP transparan, landscape, tinggi minimal 64 px. Maks 2 MB. Kosong = logo bawaan."
            value={v.logoUrl ?? ""}
            accept="image/png,image/webp,image/jpeg"
            shape="logo"
            onChange={(url) => setAsset("logoUrl", url)}
          />
          <div className="border-t border-border" />
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,280px)] xl:items-center">
            <AssetUpload
              label="Favicon"
              hint="Persegi, .png 512×512 atau .ico. Kosong = memakai logo, atau ikon bawaan."
              value={v.faviconUrl ?? ""}
              accept="image/png,image/x-icon,image/vnd.microsoft.icon"
              shape="icon"
              onChange={(url) => setAsset("faviconUrl", url)}
            />
            <PreviewFrame label="Tab browser">
              <BrowserTab iconUrl={icon ?? ""} title={title ?? ""} />
            </PreviewFrame>
          </div>
        </Section>

        {/* ---------- SEO ---------- */}
        <Section id="seo" icon={Search} title="SEO & Share" description="Cara situs tampil di hasil pencarian Google dan saat link dibagikan.">
          <div className="grid gap-6 xl:grid-cols-2">
            <div className="space-y-5">
              <Field
                id="seo.title"
                label="Meta title"
                error={errors.seo?.title?.message}
                hint="Ideal 50–60 karakter. Kosong = nama situs."
                count={{ value: v.seo?.title?.length ?? 0, ideal: 60 }}
              >
                <Input id="seo.title" placeholder="ChatCepat | Omnichannel WhatsApp & Instagram" {...register("seo.title")} aria-invalid={!!errors.seo?.title} />
              </Field>
              <Field
                id="seo.description"
                label="Meta description"
                error={errors.seo?.description?.message}
                hint="Ideal 120–160 karakter. Ringkas manfaat utama."
                count={{ value: v.seo?.description?.length ?? 0, ideal: 160 }}
              >
                <Textarea id="seo.description" placeholder="Ringkasan yang tampil di hasil pencarian Google." rows={4} {...register("seo.description")} aria-invalid={!!errors.seo?.description} className="resize-none" />
              </Field>
              <Field id="seo.keywords" label="Keywords" error={errors.seo?.keywords?.message} hint="Pisahkan dengan koma.">
                <Input id="seo.keywords" placeholder="omnichannel, whatsapp bisnis, chatbot" {...register("seo.keywords")} aria-invalid={!!errors.seo?.keywords} />
              </Field>
              <Controller
                control={control}
                name="seo.indexable"
                render={({ field }) => (
                  <label htmlFor="seo.indexable" className="flex cursor-pointer items-start justify-between gap-4 rounded-[16px] border border-border p-4">
                    <span>
                      <span className="block text-sm font-medium text-foreground">Tampilkan di mesin pencari</span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                        Matikan saat situs masih staging agar tidak diindeks Google.
                      </span>
                    </span>
                    <Switch id="seo.indexable" checked={field.value} onCheckedChange={field.onChange} className="mt-0.5" />
                  </label>
                )}
              />
            </div>
            <div className="space-y-4">
              <PreviewFrame label="Hasil pencarian Google">
                <GoogleSnippet baseUrl={baseUrl} siteName={v.siteName ?? ""} iconUrl={icon ?? ""} title={title ?? ""} description={description ?? ""} />
              </PreviewFrame>
            </div>
          </div>
          <div className="border-t border-border" />
          <div className="grid gap-6 xl:grid-cols-2 xl:items-start">
            <AssetUpload
              label="Gambar share (OG image)"
              hint="Muncul saat link dibagikan di WhatsApp, Facebook, X. Ideal 1200×630 px, JPG/PNG, maks 2 MB."
              value={v.seo?.ogImage ?? ""}
              accept="image/png,image/jpeg,image/webp"
              shape="og"
              onChange={(url) => setAsset("seo.ogImage", url)}
            />
            <PreviewFrame label="Saat link dibagikan">
              <ShareCard baseUrl={baseUrl} image={v.seo?.ogImage ?? ""} title={title ?? ""} description={description ?? ""} />
            </PreviewFrame>
          </div>
        </Section>

        {/* ---------- Kontak ---------- */}
        <Section id="kontak" icon={Phone} title="Kontak" description="Tampil di footer, halaman Kontak, dan halaman legal.">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="contact.email" label="Email" error={errors.contact?.email?.message}>
              <IconInput id="contact.email" type="email" icon={Mail} {...register("contact.email")} placeholder="cs@domain.id" aria-invalid={!!errors.contact?.email} />
            </Field>
            <Field id="contact.phone" label="Telepon" error={errors.contact?.phone?.message}>
              <IconInput id="contact.phone" icon={Phone} {...register("contact.phone")} placeholder="+62 812-0000-0000" aria-invalid={!!errors.contact?.phone} />
            </Field>
            <Field
              id="social.whatsapp"
              label="WhatsApp"
              error={errors.social?.whatsapp?.message}
              hint="Untuk tombol chat melayang di landing. Boleh 0812… atau +62…"
            >
              <IconInput
                id="social.whatsapp"
                icon={SOCIAL_ICONS.whatsapp}
                inputMode="tel"
                {...register("social.whatsapp")}
                placeholder="0812-0000-0000"
                aria-invalid={!!errors.social?.whatsapp}
              />
            </Field>
            <Field id="contact.hours" label="Jam operasional" error={errors.contact?.hours?.message}>
              <IconInput id="contact.hours" icon={Clock} {...register("contact.hours")} placeholder="Senin–Jumat, 09.00–17.00 WIB" aria-invalid={!!errors.contact?.hours} />
            </Field>
          </div>
          <Field id="contact.address" label="Alamat" error={errors.contact?.address?.message}>
            <Textarea id="contact.address" rows={2} {...register("contact.address")} placeholder="Nama jalan, kota, kode pos" aria-invalid={!!errors.contact?.address} className="resize-none" />
          </Field>
        </Section>

        {/* ---------- Peta ---------- */}
        <Section id="peta" icon={MapPin} title="Peta Lokasi" description="Peta Google Maps di halaman Kontak dan footer.">
          <div className="grid gap-6 xl:grid-cols-2 xl:items-start">
            <div className="space-y-5">
              <Field
                id="maps.embedUrl"
                label="Kode embed Google Maps"
                error={errors.maps?.embedUrl?.message}
                hint="Tempel kode <iframe> utuh atau URL-nya saja. Kosongkan untuk menyembunyikan peta."
              >
                <Textarea
                  id="maps.embedUrl"
                  rows={4}
                  {...register("maps.embedUrl")}
                  placeholder='<iframe src="https://www.google.com/maps/embed?pb=…"></iframe>'
                  aria-invalid={!!errors.maps?.embedUrl}
                  className="resize-none font-mono text-xs"
                />
              </Field>
              <Field id="maps.link" label="Link petunjuk arah" error={errors.maps?.link?.message} hint="Untuk tombol “Buka di Google Maps”.">
                <IconInput id="maps.link" icon={ExternalLink} {...register("maps.link")} placeholder="https://maps.app.goo.gl/…" aria-invalid={!!errors.maps?.link} />
              </Field>
              <ol className="space-y-1.5 rounded-xl bg-muted/50 p-4 text-xs leading-relaxed text-muted-foreground">
                <li className="font-medium text-foreground">Cara mendapatkan kode embed</li>
                <li>1. Buka Google Maps, cari lokasi bisnis.</li>
                <li>2. Klik Bagikan → tab Sematkan peta.</li>
                <li>3. Klik Salin HTML, lalu tempel di kolom atas.</li>
              </ol>
            </div>
            <MapPreview value={v.maps?.embedUrl ?? ""} />
          </div>
        </Section>

        {/* ---------- Sosmed ---------- */}
        <Section id="sosmed" icon={Share2} title="Sosial Media" description="Ikon tampil di footer hanya untuk akun yang diisi.">
          <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
            {SOCIAL_FIELDS.map(({ key, ph }) => (
              <Field key={key} id={`social.${key}`} label={SOCIAL_LABELS[key]} error={errors.social?.[key]?.message}>
                <IconInput
                  id={`social.${key}`}
                  icon={SOCIAL_ICONS[key]}
                  {...register(`social.${key}`)}
                  placeholder={ph}
                  aria-invalid={!!errors.social?.[key]}
                />
              </Field>
            ))}
          </div>
        </Section>

        {/* ---------- Footer ---------- */}
        <Section id="footer" icon={PanelBottom} title="Footer" description="Teks di bagian bawah setiap halaman publik.">
          <Field
            id="footer.about"
            label="Teks tentang"
            error={errors.footer?.about?.message}
            hint="Paragraf di bawah logo footer. Kosong = deskripsi singkat."
          >
            <Textarea id="footer.about" rows={3} {...register("footer.about")} placeholder={v.description} aria-invalid={!!errors.footer?.about} className="resize-none" />
          </Field>
          <Field
            id="footer.copyright"
            label="Teks hak cipta"
            error={errors.footer?.copyright?.message}
            hint={
              <>
                Tulis <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px] text-foreground">{"{year}"}</code> untuk tahun berjalan otomatis.
              </>
            }
          >
            <Input
              id="footer.copyright"
              {...register("footer.copyright")}
              placeholder={`© {year} ${v.siteName || "Nama"}. Semua hak dilindungi.`}
              aria-invalid={!!errors.footer?.copyright}
              className="h-10"
            />
          </Field>
          <PreviewFrame label="Baris bawah footer">
            <div className="flex flex-col gap-1 rounded-lg bg-background px-4 py-3 text-xs text-muted-foreground ring-1 ring-border sm:flex-row sm:items-center sm:justify-between">
              <span>{copyrightText(v)}</span>
              <span className="flex gap-2">
                {SOCIAL_FIELDS.filter(({ key }) => v.social?.[key]).map(({ key }) => {
                  const I = SOCIAL_ICONS[key];
                  return <I key={key} className="size-3.5" />;
                })}
              </span>
            </div>
          </PreviewFrame>
        </Section>

        {/* ---------- Tracking ---------- */}
        <Section id="tracking" icon={Activity} title="Tracking" description="Script analitik hanya dipasang di halaman publik bila ID diisi.">
          <div className="grid gap-5 sm:grid-cols-3">
            <Field id="tracking.ga4Id" label="Google Analytics 4" error={errors.tracking?.ga4Id?.message} hint="Measurement ID">
              <Input id="tracking.ga4Id" {...register("tracking.ga4Id")} placeholder="G-XXXXXXXXXX" aria-invalid={!!errors.tracking?.ga4Id} className="h-11 font-mono uppercase" />
            </Field>
            <Field id="tracking.gtmId" label="Google Tag Manager" error={errors.tracking?.gtmId?.message} hint="Container ID">
              <Input id="tracking.gtmId" {...register("tracking.gtmId")} placeholder="GTM-XXXXXXX" aria-invalid={!!errors.tracking?.gtmId} className="h-11 font-mono uppercase" />
            </Field>
            <Field id="tracking.metaPixelId" label="Meta Pixel" error={errors.tracking?.metaPixelId?.message} hint="Pixel ID (angka)">
              <Input id="tracking.metaPixelId" inputMode="numeric" {...register("tracking.metaPixelId")} placeholder="123456789012345" aria-invalid={!!errors.tracking?.metaPixelId} className="h-11 font-mono" />
            </Field>
          </div>
        </Section>

        {/* ---------- Bilah simpan ---------- */}
        <div className="sticky bottom-4 z-20">
          <div className="flex flex-col gap-3 rounded-2xl border border-border bg-background/95 p-3 pl-4 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-2 text-sm">
              {isDirty ? (
                <>
                  <CircleDot className="size-4 text-amber-500" />
                  <span className="font-medium text-foreground">Ada perubahan belum disimpan</span>
                </>
              ) : (
                <>
                  <CircleCheck className="size-4 text-emerald-600" />
                  <span className="text-muted-foreground">
                    Semua tersimpan{savedAt ? ` · diperbarui ${savedAt}` : ""}
                  </span>
                </>
              )}
            </p>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" size="lg" className="px-3" onClick={() => reset()} disabled={!isDirty || pending}>
                <RotateCcw className="size-4" /> Batalkan
              </Button>
              <Button type="submit" size="lg" disabled={!isDirty || pending} className="px-4">
                <Save className="size-4" /> {pending ? "Menyimpan…" : "Simpan perubahan"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
