"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Link2, Loader2, Plug, Unplug } from "lucide-react";
import { ChannelBadge } from "@/components/app/channel-icon";
import { StatusPill } from "@/components/app/status-pill";
import { useT } from "@/components/i18n-provider";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { gooeyToast } from "@/components/ui/goey-toaster";
import { errorMessage } from "@/lib/action-error";
import { linkFlowAccount } from "@/lib/actions";
import { accountFits, type TriggerKindLike } from "@/lib/flow-conflicts";
import { CHANNEL_META, statusLabel, type ChannelType } from "@/lib/format";
import { cn } from "@/lib/utils";

export type LinkableAccount = { id: string; name: string; type: string; status?: string };

type PickerProps = {
  kind: TriggerKindLike;
  flowName: string;
  accounts: LinkableAccount[];
  taken: Map<string, string>; // account id (or "*") → active flow already using it
  onPick: (accountId: string) => void;
  pending?: boolean;
  onCancel: () => void;
  onSkip?: () => void; // editor only: go on without an account
};

const NEEDS: Partial<Record<TriggerKindLike, { text: string; connect: ChannelType }>> = {
  comment: { text: "Flow ini membalas komentar, jadi butuh akun Facebook atau Instagram.", connect: "facebook" },
  broadcast: { text: "Flow ini mengirim broadcast, jadi butuh akun WhatsApp.", connect: "wa_official" },
};

function Picker({ kind, flowName, accounts, taken, onPick, pending = false, onCancel, onSkip }: PickerProps) {
  const t = useT();
  const router = useRouter();
  const options = accounts.filter((a) => accountFits(kind, a.type));
  // Broadcast flows only send, so several may share one account.
  const holder = (id: string) => (kind === "broadcast" ? undefined : (taken.get(id) ?? taken.get("*")));
  const free = options.filter((a) => !holder(a.id));
  const [choice, setChoice] = useState<string | null>(null);
  const selected = free.find((a) => a.id === choice)?.id ?? (free.length === 1 ? free[0].id : null);
  const need = NEEDS[kind];
  const connectHref = need ? `/channels/connect?type=${need.connect}` : "/channels/connect";

  // Accounts are connected in another tab: reload the list when the user comes back.
  useEffect(() => {
    const refresh = () => router.refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [router]);

  return (
    <>
      <DialogHeader>
        <span className="mb-1 grid size-11 place-items-center rounded-xl bg-blue-50 text-brand-blue dark:bg-blue-500/15">
          <Link2 className="size-5" />
        </span>
        <DialogTitle>{t("Tautkan akun ke flow")}</DialogTitle>
        <DialogDescription>
          {t("Flow \"{name}\" belum punya akun, jadi belum bisa membalas pelanggan. Pilih satu akun.", { name: flowName })}
          {need && <> {t(need.text)}</>}
        </DialogDescription>
      </DialogHeader>

      {options.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border px-6 py-10 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
            <Unplug className="size-6" />
          </span>
          <p className="font-semibold">{t("Belum ada akun yang cocok")}</p>
          <p className="max-w-sm text-sm text-muted-foreground">{t("Hubungkan akunnya di tab baru, lalu kembali ke sini. Daftar ini diperbarui otomatis.")}</p>
          <a href={connectHref} target="_blank" rel="noopener" className={buttonVariants({ size: "lg" })}>
            <Plug className="size-4" /> {t("Hubungkan Channel")}
          </a>
        </div>
      ) : (
        <>
          <div role="radiogroup" aria-label={t("Pilih akun")} className="grid max-h-[50vh] grid-cols-1 gap-2.5 overflow-y-auto p-1 sm:grid-cols-2">
            {options.map((a) => {
              const usedBy = holder(a.id);
              const on = selected === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={!!usedBy || pending}
                  onClick={() => setChoice(a.id)}
                  className={cn(
                    "flex min-w-0 items-center gap-3 rounded-2xl border p-3.5 text-left outline-none transition focus-visible:ring-3 focus-visible:ring-ring/50",
                    on ? "border-brand-blue bg-blue-50 ring-1 ring-brand-blue/20 dark:bg-blue-500/10" : "border-border hover:border-brand-blue/40 hover:bg-muted/40",
                    usedBy && "cursor-not-allowed opacity-60 hover:border-border hover:bg-transparent",
                  )}
                >
                  <ChannelBadge type={a.type as ChannelType} size="lg" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{a.name}</span>
                    <span className={cn("block truncate text-xs", usedBy ? "text-red-600 dark:text-red-400" : "text-muted-foreground")}>
                      {usedBy ? t("Dipakai flow \"{name}\"", { name: usedBy }) : (CHANNEL_META[a.type as ChannelType]?.label ?? a.type)}
                    </span>
                  </span>
                  {a.status && a.status !== "connected" && <StatusPill tone="amber">{t(statusLabel(a.status))}</StatusPill>}
                  {on && (
                    <span className="grid size-5 shrink-0 place-items-center rounded-full bg-brand-blue text-white">
                      <Check className="size-3" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">
            {free.length === 0 && <>{t("Semua akun yang cocok sudah dipakai flow aktif lain. Nonaktifkan flow itu dulu, atau hubungkan akun baru.")} </>}
            <a href={connectHref} target="_blank" rel="noopener" className="font-medium text-brand-blue hover:underline">
              {t("Hubungkan akun lain")}
            </a>
          </p>
        </>
      )}

      <DialogFooter>
        <Button variant="outline" size="lg" onClick={onCancel} disabled={pending}>
          {t("Batal")}
        </Button>
        {onSkip && (
          <Button variant={options.length > 0 ? "outline" : "default"} size="lg" onClick={onSkip}>
            {t("Lewati, simpan sebagai draft")}
          </Button>
        )}
        {options.length > 0 && (
          <Button size="lg" onClick={() => selected && onPick(selected)} disabled={!selected || pending}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />}
            {t(onSkip ? "Tautkan & lanjut simpan" : "Tautkan")}
          </Button>
        )}
      </DialogFooter>
    </>
  );
}

export function LinkAccountDialog({ open, onOpenChange, ...picker }: { open: boolean; onOpenChange: (open: boolean) => void } & Omit<PickerProps, "onCancel">) {
  return (
    <Dialog open={open} onOpenChange={(o) => !picker.pending && onOpenChange(o)}>
      <DialogContent className="gap-5 sm:max-w-2xl">
        <Picker {...picker} onCancel={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

// Flow card: the "no account" strip. Opens the dialog and saves the choice right away.
export function LinkAccountStrip({ flowId, ...picker }: { flowId: string } & Pick<PickerProps, "kind" | "flowName" | "accounts" | "taken">) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  function pick(accountId: string) {
    start(async () => {
      try {
        await linkFlowAccount(flowId, accountId);
        setOpen(false);
        gooeyToast.success(t("Akun ditautkan ke flow \"{name}\"", { name: picker.flowName }));
      } catch (e) {
        gooeyToast.error(errorMessage(e) ?? t("Gagal menautkan akun"));
      }
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-auto flex items-center gap-2 rounded-xl border border-dashed border-amber-300 bg-amber-50 px-3 py-2 text-left text-xs text-amber-800 outline-none transition hover:border-amber-400 hover:bg-amber-100 focus-visible:ring-3 focus-visible:ring-ring/50 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/20"
      >
        <Unplug className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate">{t("Belum ada akun tertaut")}</span>
        <span className="shrink-0 font-semibold">{t("Tautkan")}</span>
      </button>
      <LinkAccountDialog {...picker} open={open} onOpenChange={setOpen} onPick={pick} pending={pending} />
    </>
  );
}
