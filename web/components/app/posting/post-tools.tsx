"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Download, Loader2, RotateCcw, Undo2 } from "lucide-react";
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

/** Every picture of the post, as separate files in order. */
export function DownloadPictures({ urls, title }: { urls: string[]; title?: string }) {
  const t = useT();
  const label = urls.length > 1 ? t("Unduh {n} gambar", { n: urls.length }) : t("Unduh gambar");
  const run = async () => {
    for (const [i, url] of urls.entries()) {
      const a = document.createElement("a");
      a.href = url;
      a.download = `postingan-${i + 1}.jpg`;
      a.click();
      await new Promise((done) => setTimeout(done, 400)); // browsers drop downloads that start together
    }
  };
  // With a title = the small icon button on a card.
  return (
    <Button type="button" variant="outline" size={title ? "icon-sm" : "sm"} aria-label={title && `${label}: ${title}`} title={title && label} onClick={run} className={title && "relative z-10 ml-auto shrink-0"}>
      <Download className="size-3.5" /> {!title && label}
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
