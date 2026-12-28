"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, CornerDownLeft } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { NavSection } from "@/lib/nav";
import { useT } from "@/components/i18n-provider";

// ⌘K menu search: opens a dialog, type to filter the menus this user can see, Enter to open.
export function MenuSearch({ sections }: { sections: NavSection[] }) {
  const router = useRouter();
  const t = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);

  const items = useMemo(() => {
    const all = sections.flatMap((s) => s.items.map((it) => ({ ...it, label: t(it.label), section: t(s.title) })));
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter((it) => `${it.label} ${it.section} ${it.keywords ?? ""}`.toLowerCase().includes(q));
  }, [sections, query, t]);

  function toggle(next: boolean) {
    setOpen(next);
    if (next) {
      setQuery("");
      setCursor(0);
    }
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        toggle(!open);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function move(next: number) {
    if (!items[next]) return;
    setCursor(next);
    document.getElementById(`menu-search-${next}`)?.scrollIntoView({ block: "nearest" });
  }

  function go(index: number) {
    const it = items[index];
    if (!it) return;
    setOpen(false);
    router.push(it.href);
  }

  return (
    <Dialog open={open} onOpenChange={toggle}>
      <DialogTrigger
        aria-label={t("Cari menu")}
        className="flex h-10 w-full min-w-0 max-w-[380px] cursor-pointer items-center gap-2 rounded-full border border-field-border bg-field px-3 text-left text-muted-foreground transition outline-none hover:bg-muted focus-visible:border-brand-blue focus-visible:shadow-[0_0_0_4px_rgba(59,130,246,0.12)] sm:px-4"
      >
        <Search className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-sm">{t("Cari menu…")}</span>
        <kbd className="hidden rounded-md border border-border bg-card px-1.5 py-0.5 text-[11px] font-semibold tracking-wide text-muted-foreground sm:inline">
          ⌘K
        </kbd>
      </DialogTrigger>

      {/* Anchored to the top so the box doesn't jump while the list shrinks. */}
      <DialogContent initialFocus={inputRef} className="top-[14dvh] translate-y-0 gap-0 overflow-hidden rounded-2xl p-0 shadow-2xl">
        <DialogTitle className="sr-only">{t("Cari menu")}</DialogTitle>
        <div className="p-2">
          <div className="flex h-11 items-center gap-2.5 rounded-xl border border-field-border bg-field px-3.5 text-muted-foreground">
            <Search className="size-4 shrink-0" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setCursor(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  move(cursor + 1);
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  move(cursor - 1);
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  go(cursor);
                }
              }}
              className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground/70 sm:text-sm"
              placeholder={t("Cari menu…")}
              aria-label={t("Cari menu")}
              role="combobox"
              aria-expanded
              aria-controls="menu-search-list"
              aria-activedescendant={items.length > 0 ? `menu-search-${cursor}` : undefined}
              autoComplete="off"
            />
          </div>
        </div>

        <div id="menu-search-list" role="listbox" aria-label={t("Cari menu")} className="max-h-[min(24rem,50dvh)] overflow-y-auto px-2 pb-2">
          {items.length === 0 ? (
            <div className="px-3 py-8 text-center text-sm text-muted-foreground">{t("Menu tidak ditemukan")}</div>
          ) : (
            items.map((it, i) => {
              const Icon = it.icon;
              return (
                <div key={it.href} role="presentation">
                  {it.section !== items[i - 1]?.section && (
                    <div role="presentation" className="px-3 pb-1 pt-3 text-xs font-medium text-muted-foreground">
                      {it.section}
                    </div>
                  )}
                  <button
                    id={`menu-search-${i}`}
                    type="button"
                    role="option"
                    aria-selected={i === cursor}
                    tabIndex={-1}
                    onMouseMove={() => setCursor(i)}
                    onClick={() => go(i)}
                    className={cn(
                      "flex w-full scroll-mt-9 items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-foreground",
                      i === cursor && "bg-muted",
                    )}
                  >
                    <Icon className={cn("size-4 shrink-0", i === cursor ? "text-brand-blue" : "text-muted-foreground")} />
                    <span className="truncate">{it.label}</span>
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center gap-2 border-t border-border bg-muted/50 px-4 py-2.5 text-xs font-medium text-muted-foreground">
          <kbd className="grid size-5 place-items-center rounded-md border border-border bg-card">
            <CornerDownLeft className="size-3" />
          </kbd>
          {t("Buka halaman")}
        </div>
      </DialogContent>
    </Dialog>
  );
}
