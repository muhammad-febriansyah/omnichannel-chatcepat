"use client";

import { useTransition } from "react";
import { EyeOff, Loader2 } from "lucide-react";
import { errorMessage } from "@/lib/action-error";
import { gooeyToast } from "@/components/ui/goey-toaster";
import { Button } from "@/components/ui/button";
import { setUnansweredStatus } from "@/lib/knowledge-actions";
import { useT } from "@/components/i18n-provider";

// Hide a question that doesn't need an answer (spam, off-topic, one-off).
export function IgnoreQuestionButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const t = useT();
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          try {
            await setUnansweredStatus(id, "ignored");
            gooeyToast.success(t("Pertanyaan diabaikan"));
          } catch (e) {
            gooeyToast.error(errorMessage(e) ?? t("Gagal mengabaikan pertanyaan"));
          }
        })
      }
    >
      {pending ? <Loader2 className="size-3.5 animate-spin" /> : <EyeOff className="size-3.5" />} {t("Abaikan")}
    </Button>
  );
}
