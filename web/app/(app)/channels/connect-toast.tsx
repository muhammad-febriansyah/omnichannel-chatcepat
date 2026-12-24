"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { gooeyToast } from "@/components/ui/goey-toaster";
import { useT } from "@/components/i18n-provider";

// Tampilkan feedback hasil OAuth/connect lalu bersihkan query agar tak dobel saat refresh.
export function ConnectToast() {
  const params = useSearchParams();
  const router = useRouter();
  const t = useT();

  useEffect(() => {
    if (params.get("connected")) {
      gooeyToast.success(t("Channel berhasil terhubung"));
      router.replace("/channels");
    } else if (params.get("error")) {
      gooeyToast.error(decodeURIComponent(params.get("error")!));
      router.replace("/channels");
    }
  }, [params, router, t]);

  return null;
}
