"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImageIcon } from "lucide-react";
import { useT } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import { POSTER_H, POSTER_W, fullCaption, type PosterDesign } from "@/lib/posting";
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

// How the post will look: poster first, then the photos, then the caption.
export function PostPreview({ design, photos, caption, hashtags, brand }: { design: PosterDesign | null; photos: string[]; caption: string; hashtags: string[]; brand: Brand }) {
  const t = useT();
  const [at, setAt] = useState(0);
  const count = photos.length + (design ? 1 : 0);
  const i = Math.min(at, Math.max(0, count - 1));
  const text = fullCaption(caption, hashtags);
  return (
    <div className="overflow-hidden rounded-[16px] border border-border bg-card">
      <p className="truncate px-4 py-3 text-sm font-semibold">{brand.name}</p>
      <div className="relative bg-muted" role="img" aria-label={t("Pratinjau foto {i} dari {n}", { i: count ? i + 1 : 0, n: count })}>
        {count === 0 ? (
          <div className="grid aspect-[4/5] place-items-center text-muted-foreground">
            <ImageIcon className="size-8" />
          </div>
        ) : design && i === 0 ? (
          <ScaledPoster design={design} brand={brand} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- tenant upload
          <img src={photos[i - (design ? 1 : 0)]} alt="" className="aspect-[4/5] w-full object-contain" />
        )}
      </div>
      {count > 1 && (
        <div className="flex items-center justify-between px-3 pt-2 text-xs tabular-nums text-muted-foreground">
          <Button type="button" variant="ghost" size="icon-sm" disabled={i === 0} aria-label={t("Foto sebelumnya")} onClick={() => setAt(i - 1)}>
            <ChevronLeft className="size-4" />
          </Button>
          {i + 1} / {count}
          <Button type="button" variant="ghost" size="icon-sm" disabled={i === count - 1} aria-label={t("Foto berikutnya")} onClick={() => setAt(i + 1)}>
            <ChevronRight className="size-4" />
          </Button>
        </div>
      )}
      <p className="max-h-60 overflow-y-auto whitespace-pre-wrap break-words px-4 py-3 text-sm">{text || <span className="text-muted-foreground">{t("Caption tampil di sini")}</span>}</p>
    </div>
  );
}
