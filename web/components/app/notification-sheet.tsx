"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, BellOff, Clock, Sparkles, Unplug } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ChannelBadge } from "@/components/app/channel-icon";
import { useLang, useT } from "@/components/i18n-provider";
import { statusLabel, timeAgo, type ChannelType } from "@/lib/format";
import type { Notifications } from "@/lib/notifications";

export const NOTIFICATIONS_CHANGED = "notifications:changed";
const POLL_MS = 60_000;

const row = "flex items-start gap-3 rounded-xl px-3 py-3 transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none";
const icon = "grid size-9 shrink-0 place-items-center rounded-full";

// One poll feeds both the bell and the menu badges.
export function useNotifications() {
  const pathname = usePathname();
  const [data, setData] = useState<Notifications | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      setData(await res.json());
      setFailed(false);
    } catch {
      setFailed(true); // keep the last list; the next round tries again
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, POLL_MS);
    window.addEventListener(NOTIFICATIONS_CHANGED, load);
    return () => {
      clearInterval(timer);
      window.removeEventListener(NOTIFICATIONS_CHANGED, load);
    };
  }, [load, pathname]);

  return { data, failed, load };
}

export function NotificationSheet({ data, failed, load }: ReturnType<typeof useNotifications>) {
  const t = useT();
  const lang = useLang();
  const [open, setOpen] = useState(false);

  const total = data ? data.messages.length + data.channels.length + (data.plan ? 1 : 0) + (data.tokens ? 1 : 0) : 0;
  const count = total > 99 ? "99+" : total;
  const close = () => setOpen(false);

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) void load();
      }}
    >
      <SheetTrigger
        className="relative grid size-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        aria-label={total ? t("Notifikasi, {n} perlu dilihat", { n: count }) : t("Notifikasi")}
      >
        <Bell className="size-[18px]" />
        {total > 0 && (
          <span aria-hidden className="absolute left-1/2 top-0 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold tabular-nums text-white ring-2 ring-card">
            {count}
          </span>
        )}
      </SheetTrigger>
      <SheetContent className="gap-0 data-[side=right]:w-full">
        <SheetHeader className="border-b border-border pr-12">
          <SheetTitle className="font-semibold">{t("Notifikasi")}</SheetTitle>
          <SheetDescription>{t("Chat belum dibaca, channel terputus, token AI, dan masa paket.")}</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {data?.plan && (
            <Link href="/billing" onClick={close} className={row}>
              <span className={`${icon} bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300`}><Clock className="size-4" /></span>
              <span className="min-w-0 flex-1 self-center text-sm font-medium">
                {data.plan.expired
                  ? data.plan.trial
                    ? t("Masa trial Pro berakhir — fitur turun ke paket Basic, token AI bulanan berhenti.")
                    : t("Langganan berakhir — fitur turun ke paket Basic, token AI bulanan berhenti.")
                  : data.plan.trial
                    ? t("Trial Pro gratis — tersisa {n} hari. Semua fitur Pro aktif.", { n: data.plan.daysLeft })
                    : t("Langganan habis dalam {n} hari.", { n: data.plan.daysLeft })}
              </span>
            </Link>
          )}
          {data?.tokens && (
            <Link href="/billing#topup" onClick={close} className={row}>
              <span className={`${icon} ${data.tokens.level === "empty" ? "bg-red-100 text-danger dark:bg-red-500/15" : "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"}`}><Sparkles className="size-4" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{data.tokens.level === "empty" ? t("Token AI habis") : t("Token AI menipis")}</span>
                <span className="block text-xs text-muted-foreground">
                  {data.tokens.level === "empty"
                    ? t("AI berhenti membalas, chat dialihkan ke CS.")
                    : t("Sisa {n} token.", { n: data.tokens.remaining.toLocaleString("id-ID") })}
                </span>
              </span>
            </Link>
          )}
          {data?.channels.map((c) => (
            <Link key={c.id} href="/channels" onClick={close} className={row}>
              <span className={`${icon} bg-red-100 text-danger dark:bg-red-500/15`}><Unplug className="size-4" /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{c.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {t(statusLabel(c.status))} · {t("Hubungkan lagi supaya pesan masuk.")}
                </span>
              </span>
            </Link>
          ))}
          {data?.messages.map((m) => (
            <Link key={m.id} href={`/inbox/${m.id}`} onClick={close} className={row}>
              <ChannelBadge type={(m.channelType ?? "wa_official") as ChannelType} size="lg" className="size-9 [&>svg]:size-[18px]" />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-semibold">{m.name ?? t("Tanpa Nama")}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(m.at, lang)}</span>
                </span>
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs text-muted-foreground">{m.preview}</span>
                  <span className="shrink-0 rounded-full bg-primary px-1.5 text-[11px] font-semibold leading-5 text-primary-foreground">{m.unread}</span>
                </span>
              </span>
            </Link>
          ))}
          {total === 0 && (
            <div className="flex flex-col items-center gap-2 px-6 py-16 text-center text-sm text-muted-foreground">
              <BellOff className="size-6" />
              {failed ? t("Notifikasi gagal dimuat. Coba buka lagi.") : data ? t("Tidak ada yang perlu dilihat.") : t("Memuat…")}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
