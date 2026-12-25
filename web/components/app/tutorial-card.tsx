"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Play, X } from "lucide-react";
import { ActionLink } from "@/components/app/action-link";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/i18n-provider";
import { TUTORIAL_CHAPTERS, TUTORIAL_HIDE_COOKIE, TUTORIAL_POSTER, TUTORIAL_SECONDS, clock } from "@/lib/tutorial";

// Dashboard invitation to the tutorial. Closing it is remembered in this browser; the menu keeps the page.
export function TutorialCard() {
  const t = useT();
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;

  function hide() {
    document.cookie = `${TUTORIAL_HIDE_COOKIE}=1; path=/; max-age=31536000; samesite=lax`;
    setHidden(true);
  }

  return (
    <section className="relative flex flex-col gap-4 rounded-[16px] bg-card p-4 sm:flex-row sm:items-center sm:gap-6">
      <Link href="/tutorial" aria-label={t("Tonton tutorial")} className="relative block aspect-video shrink-0 overflow-hidden rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:w-60">
        {/* unoptimized: the image optimizer fetches without the login cookie and gets the login page. */}
        <Image src={TUTORIAL_POSTER} alt="" fill unoptimized loading="eager" className="object-cover" />
        <span className="absolute bottom-2 right-2 rounded-md bg-black/70 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-white">{clock(TUTORIAL_SECONDS)}</span>
      </Link>
      <div className="min-w-0 sm:pr-10">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">{t("Baru mulai? Tonton tutorialnya")}</h2>
        <p className="mt-1 max-w-[60ch] text-sm text-muted-foreground">
          {t("{n} bagian singkat, dari menghubungkan channel sampai membaca laporan.", { n: TUTORIAL_CHAPTERS.length })}
        </p>
        <ActionLink href="/tutorial" size="default" className="mt-4">
          <Play data-icon="inline-start" /> {t("Tonton tutorial")}
        </ActionLink>
      </div>
      <Button variant="secondary" size="icon-sm" onClick={hide} aria-label={t("Sembunyikan tutorial")} className="absolute right-3 top-3 max-sm:right-6 max-sm:top-6">
        <X />
      </Button>
    </section>
  );
}
