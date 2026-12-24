"use client";

import { useT } from "@/components/i18n-provider";
import type { TVars } from "@/lib/i18n/core";

// Translated text for shared components that render on both server and client
// (where neither getT() nor useT() fits everywhere): <T>Teks Indonesia</T>.
export function T({ children, vars }: { children: string; vars?: TVars }) {
  const t = useT();
  return <>{t(children, vars)}</>;
}

