"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { useT } from "@/components/i18n-provider";
import { TUTORIAL_CHAPTERS, TUTORIAL_POSTER, TUTORIAL_VIDEO, clock } from "@/lib/tutorial";
import { cn } from "@/lib/utils";

// The video next to its chapters: a chapter jumps the video, "Buka" goes to the page it explains.
// open[i]: is the page of chapter i in this user's menu?
export function TutorialPlayer({ open }: { open: boolean[] }) {
  const t = useT();
  const video = useRef<HTMLVideoElement>(null);
  const [active, setActive] = useState(-1);

  function jump(at: number) {
    const el = video.current;
    if (!el) return;
    el.currentTime = at;
    void el.play().catch(() => {}); // the browser may refuse to start; the controls stay usable
    el.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <video
        ref={video}
        src={TUTORIAL_VIDEO}
        poster={TUTORIAL_POSTER}
        controls
        playsInline
        preload="metadata"
        aria-label={t("Video tutorial")}
        onTimeUpdate={(e) => {
          const now = e.currentTarget.currentTime;
          setActive(TUTORIAL_CHAPTERS.findLastIndex((c) => c.at <= now + 0.05));
        }}
        className="aspect-video w-full scroll-mt-4 rounded-[16px] bg-[#14116b] xl:sticky xl:top-6"
      />
      <ol className="flex flex-col gap-1 rounded-[16px] bg-card p-2">
        {TUTORIAL_CHAPTERS.map((c, i) => (
          <li key={c.title} className={cn("flex items-center gap-1 rounded-xl pr-2 transition-colors", i === active ? "bg-primary/10" : "hover:bg-muted")}>
            <button
              type="button"
              onClick={() => jump(c.at)}
              aria-current={i === active || undefined}
              className="flex min-w-0 flex-1 items-start gap-3 rounded-xl p-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className={cn("mt-px w-9 shrink-0 text-sm font-semibold tabular-nums", i === active ? "text-primary" : "text-muted-foreground")}>{clock(c.at)}</span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">{t(c.title)}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{t(c.text)}</span>
              </span>
            </button>
            {open[i] && <Link href={c.href} aria-label={t("Buka halaman {title}", { title: t(c.title) })} className={buttonVariants({ variant: "ghost", size: "sm" })}>
              {t("Buka")} <ArrowRight data-icon="inline-end" />
            </Link>}
          </li>
        ))}
      </ol>
    </div>
  );
}
