"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { gooeyToast } from "@/components/ui/goey-toaster";
import { errorMessage } from "@/lib/action-error";
import { cancelBroadcast } from "@/lib/broadcast-actions";
import { useT } from "@/components/i18n-provider";

export function CancelBroadcastButton({ id }: { id: string }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          try {
            await cancelBroadcast(id);
            gooeyToast.success(t("Broadcast dibatalkan"));
          } catch (err) {
            gooeyToast.error(t(errorMessage(err) ?? "Gagal membatalkan broadcast"));
          }
          router.refresh();
        })
      }
    >
      {pending ? <Loader2 className="size-4 animate-spin" /> : <XCircle className="size-4" />} {t("Batalkan broadcast")}
    </Button>
  );
}
