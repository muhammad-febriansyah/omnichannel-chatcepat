"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useT } from "@/components/i18n-provider";

// List search kept in the URL (?q=) so it covers every page, not just the one shown.
// `keep` = other filters to carry along.
export function UrlSearch({ q, path, keep = {}, placeholder, label, className }: { q: string; path: string; keep?: Record<string, string>; placeholder: string; label: string; className?: string }) {
  const t = useT();
  const router = useRouter();
  const [text, setText] = useState(q);
  const sent = useRef(q);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // The URL changed from elsewhere (back button, the Flow tab): follow it.
  useEffect(() => {
    if (q === sent.current) return;
    sent.current = q;
    setText(q);
  }, [q]);
  useEffect(() => () => clearTimeout(timer.current), []);

  function change(value: string, delay = 300) {
    setText(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const next = value.trim();
      if (next === sent.current) return;
      sent.current = next;
      const params = new URLSearchParams({ ...keep, ...(next && { q: next }) });
      router.replace(params.size ? `${path}?${params}` : path, { scroll: false });
    }, delay);
  }

  return (
    <div className={cn("relative w-full max-w-sm", className)}>
      <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input value={text} onChange={(e) => change(e.target.value)} placeholder={placeholder} aria-label={label} className="px-11" />
      {text && (
        <button
          type="button"
          onClick={() => change("", 0)}
          aria-label={t("Hapus pencarian")}
          className="absolute right-3 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}
