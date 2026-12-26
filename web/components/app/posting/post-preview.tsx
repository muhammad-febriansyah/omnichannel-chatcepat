"use client";

import { useEffect, useRef, useState } from "react";
import { Bookmark, ChevronLeft, ChevronRight, Ellipsis, Forward, Globe, Heart, ImageIcon, Loader2, MessageCircle, Send, ThumbsUp } from "lucide-react";
import { ChannelBadge } from "@/components/app/channel-icon";
import { useT } from "@/components/i18n-provider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { POSTER_H, POSTER_W, fullCaption, type PosterDesign } from "@/lib/posting";
import { cn } from "@/lib/utils";
import { Poster } from "./poster";

export type Brand = { name: string; logoUrl: string };

// The full-size poster, scaled down to the width it gets.
function ScaledPoster({ design, brand }: { design: PosterDesign; brand: Brand }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setScale(el.clientWidth / POSTER_W));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={box} className="relative w-full overflow-hidden" style={{ aspectRatio: `${POSTER_W} / ${POSTER_H}` }}>
      <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `scale(${scale})`, width: POSTER_W, height: POSTER_H }}>
        <Poster design={design} brand={design.logo ? brand.name : ""} logo={design.logo ? brand.logoUrl || null : null} background={design.background || null} photo={design.photo || null} />
      </div>
    </div>
  );
}

export type PreviewNames = { facebook?: string; instagram?: string };
type Net = "facebook" | "instagram";

const ARROW = "absolute top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-slate-900 shadow outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

function Photo({ src, className }: { src: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- tenant upload
    <img src={src} alt="" className={cn("w-full object-cover", className)} />
  );
}

// Reads the shape of a picture without showing it (also when it loaded before React did).
function Measure({ src, onRatio }: { src: string; onRatio: (r: number) => void }) {
  const read = (el: HTMLImageElement | null) => {
    if (el?.complete && el.naturalWidth) onRatio(el.naturalWidth / el.naturalHeight);
  };
  // eslint-disable-next-line @next/next/no-img-element -- tenant upload
  return <img src={src} alt="" hidden ref={read} onLoad={(e) => read(e.currentTarget)} />;
}

function BrandAvatar({ brand, className }: { brand: Brand; className?: string }) {
  return (
    <span className={cn("grid size-9 shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-white text-sm font-bold text-slate-700", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- tenant upload */}
      {brand.logoUrl ? <img src={brand.logoUrl} alt="" className="size-full object-contain p-1" /> : brand.name.charAt(0).toUpperCase()}
    </span>
  );
}

// Long captions are cut off in the feed, like the apps do; "selengkapnya" opens them.
function Caption({ text, name, lines, chars, more }: { text: string; name?: string; lines: string; chars: number; more: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const long = text.length > chars || text.split("\n").length > 3;
  const shown = long && !open ? text.replace(/\n+/g, "\n") : text; // no blank line in the short version
  return (
    <div className="text-sm">
      <p className={cn("whitespace-pre-wrap break-words", long && !open && lines)}>
        {name && <b className="font-semibold">{name} </b>}
        {text
          ? shown.split(/(#[\p{L}\p{N}_]+)/u).map((part, i) => (i % 2 ? <span key={i} className="text-[#0064d1] dark:text-[#5aa7ff]">{part}</span> : part))
          : <span className="text-muted-foreground">{t("Caption tampil di sini")}</span>}
      </p>
      {long && (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="text-muted-foreground hover:underline">
          {t(open ? "Lebih sedikit" : more)}
        </button>
      )}
    </div>
  );
}

// How the post will look in the Facebook and the Instagram feed: poster first, then the photos.
export function PostPreview({
  design,
  photos,
  caption,
  hashtags,
  brand,
  names,
  busy,
}: {
  design: PosterDesign | null;
  photos: string[];
  caption: string;
  hashtags: string[];
  brand: Brand;
  names: PreviewNames; // account names, when connected
  busy?: string; // what the AI is doing right now
}) {
  const t = useT();
  const [chosen, setNet] = useState<Net | null>(null);
  const [at, setAt] = useState(0);
  const [ratio, setRatio] = useState(0.8);
  const count = photos.length + (design ? 1 : 0);
  // Several pictures open on Instagram, which shows them as slides; Facebook makes a collage.
  const net: Net = chosen ?? (count > 1 || (names.instagram && !names.facebook) ? "instagram" : "facebook");
  const i = Math.min(at, Math.max(0, count - 1));
  const text = fullCaption(caption, hashtags);
  const name = (names[net] ?? brand.name).replace(/^@/, "");
  const picture = (n: number, className?: string) =>
    design && n === 0 ? <ScaledPoster design={design} brand={brand} /> : <Photo key={n} src={photos[n - (design ? 1 : 0)]} className={className} />;

  const empty = (
    <div className="grid aspect-[4/5] place-items-center">
      <span className="flex flex-col items-center gap-2 text-xs text-muted-foreground">
        <ImageIcon className="size-8" /> {t("Gambar tampil di sini")}
      </span>
    </div>
  );
  // Facebook puts all pictures in one collage; the rest is counted on the last one.
  const side = Math.min(count - 1, 3);
  const collage =
    count === 1 ? (
      picture(0)
    ) : (
      <div className={cn("flex gap-0.5 bg-card", count === 2 ? "aspect-[8/5]" : "aspect-[6/5]")}>
        <div className={cn("h-full overflow-hidden", count === 2 ? "w-1/2" : "w-2/3")}>{picture(0, "h-full")}</div>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {Array.from({ length: side }, (_, n) => (
            <div key={n} className="relative min-h-0 flex-1 overflow-hidden">
              {picture(n + 1, "h-full")}
              {n === side - 1 && count > side + 1 && <span className="absolute inset-0 grid place-items-center bg-black/50 text-lg font-semibold text-white">+{count - side - 1}</span>}
            </div>
          ))}
        </div>
      </div>
    );
  // Instagram shows one at a time and crops every picture to the shape of the first.
  const slides = (
    <div className="relative overflow-hidden" style={{ aspectRatio: design ? POSTER_W / POSTER_H : ratio }}>
      {!design && photos[0] && <Measure src={photos[0]} onRatio={setRatio} />}
      {picture(i, "h-full")}
      {count > 1 && (
        <>
          <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2 py-0.5 text-xs tabular-nums text-white">{i + 1}/{count}</span>
          {i > 0 && (
            <button type="button" aria-label={t("Foto sebelumnya")} onClick={() => setAt(i - 1)} className={cn(ARROW, "left-2")}>
              <ChevronLeft className="size-4" />
            </button>
          )}
          {i < count - 1 && (
            <button type="button" aria-label={t("Foto berikutnya")} onClick={() => setAt(i + 1)} className={cn(ARROW, "right-2")}>
              <ChevronRight className="size-4" />
            </button>
          )}
        </>
      )}
    </div>
  );
  const media = (
    <div className="relative bg-muted" role="group" aria-label={t("Pratinjau gambar")}>
      {count === 0 ? empty : net === "facebook" ? collage : slides}
      {busy && (
        <div role="status" className="absolute inset-0 grid place-items-center bg-background/70">
          <span className="flex items-center gap-2 rounded-full bg-card px-4 py-2 text-sm font-medium shadow-sm">
            <Loader2 className="size-4 animate-spin" /> {t(busy)}
          </span>
        </div>
      )}
    </div>
  );

  return (
    <Tabs value={net} onValueChange={(v) => setNet(v as Net)} className="gap-3">
      <TabsList className="w-full" aria-label={t("Pratinjau")}>
        <TabsTrigger value="facebook"><ChannelBadge type="facebook" size="sm" /> Facebook</TabsTrigger>
        <TabsTrigger value="instagram"><ChannelBadge type="instagram" size="sm" /> Instagram</TabsTrigger>
      </TabsList>
      <TabsContent value={net}>
        <div className="overflow-hidden rounded-[16px] border border-border bg-card">
          {net === "facebook" ? (
            <>
              <div className="flex items-center gap-2.5 px-4 pt-3">
                <BrandAvatar brand={brand} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{name}</p>
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">{t("Baru saja")} · <Globe className="size-3" /></p>
                </div>
                <Ellipsis className="size-5 text-muted-foreground" />
              </div>
              <div className="px-4 py-2.5"><Caption key="facebook" text={text} lines="line-clamp-3" chars={140} more="Lihat selengkapnya" /></div>
              {media}
              <div className="grid grid-cols-3 px-2 py-2.5 text-xs font-medium text-muted-foreground" aria-hidden="true">
                <span className="flex items-center justify-center gap-1.5"><ThumbsUp className="size-4" /> {t("Suka")}</span>
                <span className="flex items-center justify-center gap-1.5"><MessageCircle className="size-4" /> {t("Komentari")}</span>
                <span className="flex items-center justify-center gap-1.5"><Forward className="size-4" /> {t("Bagikan")}</span>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2.5 px-3 py-2.5">
                <span className="rounded-full bg-[linear-gradient(45deg,#fdc468,#fa7e1e,#d62976,#962fbf)] p-0.5">
                  <BrandAvatar brand={brand} className="size-8 border-2 border-card" />
                </span>
                <p className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</p>
                <Ellipsis className="size-5" />
              </div>
              {media}
              <div className="relative flex items-center gap-3.5 px-3 pb-1.5 pt-3" aria-hidden="true">
                <Heart className="size-6" /> <MessageCircle className="size-6" /> <Send className="size-6" /> <Bookmark className="ml-auto size-6" />
                {count > 1 && (
                  <span className="absolute left-1/2 flex -translate-x-1/2 gap-1">
                    {Array.from({ length: count }, (_, n) => <span key={n} className={cn("size-1.5 rounded-full", n === i ? "bg-[#0095f6]" : "bg-muted-foreground/30")} />)}
                  </span>
                )}
              </div>
              <div className="px-3 pb-3"><Caption key="instagram" text={text} name={name} lines="line-clamp-2" chars={90} more="selengkapnya" /></div>
            </>
          )}
        </div>
        <p className="mt-2 text-center text-xs text-muted-foreground">{t("Perkiraan tampilan. Hasil di aplikasi bisa sedikit berbeda.")}</p>
      </TabsContent>
    </Tabs>
  );
}
