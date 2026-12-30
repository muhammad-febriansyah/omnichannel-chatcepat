"use client";

import { useTransition } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { errorMessage } from "@/lib/action-error";
import { renameChannel } from "@/lib/actions";
import { Button } from "@/components/ui/button";
import { gooeyToast } from "@/components/ui/goey-toaster";
import { useT } from "@/components/i18n-provider";

export function UseWaNameButton({ id, name }: { id: string; name: string }) {
  const t = useT();
  const [pending, start] = useTransition();

  function apply() {
    start(async () => {
      try {
        await renameChannel(id, name);
        gooeyToast.success(t("Nama channel disimpan"));
      } catch (e) {
        gooeyToast.error(errorMessage(e) ?? t("Gagal menyimpan nama"));
      }
    });
  }

  return (
    <Button type="button" variant="outline" size="xs" disabled={pending} onClick={apply}>
      {pending ? <Loader2 className="animate-spin" /> : <RefreshCw />} {t("Pakai nama ini di dashboard")}
    </Button>
  );
}
