"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Loader2, RotateCcw, Undo2 } from "lucide-react";
import { DeleteButton } from "@/components/app/delete-button";
import { useT } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import { gooeyToast } from "@/components/ui/goey-toaster";
import { errorMessage } from "@/lib/action-error";
import { cancelPost, deletePost, resolveTarget } from "@/lib/post-actions";

/** Follow a post that is being sent. */
export function PostRefresher() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}

function useRun() {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<void>, ok: string) =>
    start(async () => {
      try {
        await fn();
        gooeyToast.success(t(ok));
        router.refresh();
      } catch (e) {
        gooeyToast.error(t(errorMessage(e) ?? "Gagal memproses"));
      }
    });
  return { t, pending, run };
}

export function TargetActions({ id, unknown }: { id: string; unknown: boolean }) {
  const { t, pending, run } = useRun();
  return (
    <div className="flex flex-wrap gap-2">
      {unknown && (
        <Button size="sm" disabled={pending} onClick={() => run(() => resolveTarget(id, "live"), "Ditandai sudah terbit")}>
          <Check className="size-3.5" /> {t("Sudah terbit")}
        </Button>
      )}
      <Button variant="outline" size="sm" disabled={pending} onClick={() => run(() => resolveTarget(id, "retry"), "Dikirim ulang")}>
        {pending ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCcw className="size-3.5" />} {t(unknown ? "Belum terbit, kirim ulang" : "Coba lagi")}
      </Button>
    </div>
  );
}

export function CancelPost({ id }: { id: string }) {
  const { t, pending, run } = useRun();
  return (
    <Button variant="outline" size="sm" disabled={pending} onClick={() => run(() => cancelPost(id), "Dikembalikan ke draft")}>
      <Undo2 className="size-3.5" /> {t("Batalkan kirim")}
    </Button>
  );
}

export function CopyCaption({ text }: { text: string }) {
  const t = useT();
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() =>
        navigator.clipboard.writeText(text).then(
          () => gooeyToast.success(t("Caption disalin")),
          () => gooeyToast.error(t("Gagal menyalin")),
        )
      }
    >
      <Copy className="size-3.5" /> {t("Salin caption")}
    </Button>
  );
}

export function DeletePost({ id, live }: { id: string; live: boolean }) {
  const t = useT();
  const router = useRouter();
  return (
    <DeleteButton
      title={t("Hapus postingan ini?")}
      description={t(live ? "Hanya riwayat di ChatCepat yang dihapus. Postingan di Facebook/Instagram tetap ada." : "Postingan dan semua gambarnya dihapus permanen.")}
      successMessage={t("Postingan dihapus")}
      onConfirm={async () => {
        await deletePost(id);
        router.push("/posts");
      }}
    />
  );
}
