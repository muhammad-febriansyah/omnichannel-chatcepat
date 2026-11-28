"use client";

import { errorMessage } from "@/lib/action-error";
import { useState, useTransition } from "react";
import { Trash2, Loader2, AlertTriangle } from "lucide-react";
import { gooeyToast } from "@/components/ui/goey-toaster";
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { useT } from "@/components/i18n-provider";

// Konfirmasi hapus via AlertDialog (shadcn/base-ui). onConfirm = server action
// (sudah ter-bind id). Action hanya revalidatePath — refresh list di tempat.
export function DeleteButton({
  onConfirm,
  title,
  description,
  successMessage,
  triggerLabel,
}: {
  onConfirm: () => Promise<unknown>;
  title: string;
  description: React.ReactNode;
  successMessage?: string;
  triggerLabel?: string;
}) {
  const t = useT();
  const okMsg = successMessage ?? t("Berhasil dihapus");
  const label = triggerLabel ?? t("Hapus");
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  function confirm() {
    start(async () => {
      try {
        await onConfirm();
        gooeyToast.success(okMsg);
        setOpen(false);
      } catch (err) {
        gooeyToast.error(errorMessage(err) ?? t("Gagal menghapus"));
      }
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger
        aria-label={label}
        title={label}
        className="inline-flex h-7 items-center gap-1 rounded-[min(var(--radius-md),12px)] bg-destructive/10 px-2.5 text-[0.8rem] font-medium text-destructive transition-colors hover:bg-destructive/20"
      >
        <Trash2 className="size-3.5" /> {label}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <div className="flex size-11 items-center justify-center rounded-2xl bg-red-50 text-danger">
            <AlertTriangle className="size-5" />
          </div>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{t("Batal")}</AlertDialogCancel>
          <button
            type="button"
            onClick={confirm}
            disabled={pending}
            className="flex h-9 items-center justify-center gap-2 rounded-lg bg-danger px-4 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
          >
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
            {pending ? "Menghapus…" : "Ya, hapus"}
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
