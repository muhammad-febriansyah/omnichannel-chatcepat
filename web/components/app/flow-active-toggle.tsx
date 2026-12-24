"use client";

import { useState, useTransition } from "react";
import { errorMessage } from "@/lib/action-error";
import { gooeyToast } from "@/components/ui/goey-toaster";
import { Switch } from "@/components/ui/switch";
import { setFlowActive } from "@/lib/actions";
import { useT } from "@/components/i18n-provider";

// Flow card switch: on = flow answers messages, off = kept as draft.
export function FlowActiveToggle({ id, name, active }: { id: string; name: string; active: boolean }) {
  const t = useT();
  const [on, setOn] = useState(active);
  const [pending, start] = useTransition();

  function change(next: boolean) {
    setOn(next);
    start(async () => {
      try {
        await setFlowActive(id, next);
        gooeyToast.success(next ? t("Flow \"{name}\" aktif", { name }) : t("Flow \"{name}\" dinonaktifkan", { name }));
      } catch (e) {
        setOn(!next);
        gooeyToast.error(errorMessage(e) ?? t("Gagal mengubah status flow"));
      }
    });
  }

  return (
    <Switch
      checked={on}
      onCheckedChange={change}
      disabled={pending}
      aria-label={on ? `${t("Nonaktifkan flow")} ${name}` : `${t("Aktifkan flow")} ${name}`}
      title={on ? t("Nonaktifkan flow") : t("Aktifkan flow")}
    />
  );
}
