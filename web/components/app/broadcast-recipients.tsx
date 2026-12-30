"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, Minus, Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/components/app/status-pill";
import { searchBroadcastContacts, type ContactOption } from "@/lib/broadcast-actions";
import { MAX_PICKED, MAX_TYPED, toggleAll } from "@/lib/broadcast-flow";
import { parsePhones } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { useT } from "@/components/i18n-provider";

const MAX_CHIPS = 10;

function Tick({ on }: { on: boolean | "mixed" }) {
  return (
    <span className={cn("grid size-4 shrink-0 place-items-center rounded-[5px] border", on ? "border-brand-blue bg-brand-blue text-white" : "border-muted-foreground/40")}>
      {on === "mixed" ? <Minus className="size-3" /> : on && <Check className="size-3" />}
    </span>
  );
}

// Search the tenant's contacts and tick several of them.
export function BroadcastContactPicker({ value, onChange }: { value: ContactOption[]; onChange: (v: ContactOption[]) => void }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<ContactOption[] | null>(null); // null = loading
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      searchBroadcastContacts(query)
        .then((rows) => {
          if (!live) return;
          setFound(rows);
          setFailed(false);
        })
        .catch(() => {
          if (!live) return;
          setFound([]);
          setFailed(true);
        });
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query]);

  const picked = new Set(value.map((c) => c.id));
  const toggle = (c: ContactOption) => onChange(picked.has(c.id) ? value.filter((x) => x.id !== c.id) : [...value, c]);
  const full = value.length >= MAX_PICKED;
  const allowed = found?.filter((c) => c.optedIn) ?? [];
  const ticked = allowed.filter((c) => picked.has(c.id)).length;
  const all = ticked === 0 ? false : ticked === allowed.length ? true : ("mixed" as const);

  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {value.slice(0, MAX_CHIPS).map((c) => (
            <li key={c.id} className="inline-flex items-center gap-1 rounded-full bg-blue-50 py-1 pl-3 pr-1 text-xs font-medium text-brand-blue dark:bg-blue-500/10">
              {c.name || c.phone}
              <button type="button" onClick={() => toggle(c)} aria-label={t("Hapus {name}", { name: c.name || c.phone })} className="grid size-5 place-items-center rounded-full hover:bg-blue-100 dark:hover:bg-blue-500/20">
                <X className="size-3" />
              </button>
            </li>
          ))}
          {value.length > MAX_CHIPS && <li className="py-1 text-xs font-medium text-muted-foreground">{t("+{n} lainnya", { n: value.length - MAX_CHIPS })}</li>}
        </ul>
      )}
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setFound(null);
          }}
          placeholder={t("Cari nama atau nomor kontak…")}
          aria-label={t("Cari kontak")}
          className="h-10 pl-11 text-sm"
        />
      </div>
      <div className="overflow-hidden rounded-xl border border-border">
        {(allowed.length > 0 || value.length > 0) && (
          <div className="flex items-center justify-between gap-3 border-b border-border bg-muted/40 pr-3 text-sm">
            {allowed.length > 0 ? (
              <button
                type="button"
                role="checkbox"
                aria-checked={all}
                disabled={full && all !== true}
                onClick={() => onChange(toggleAll(value, allowed))}
                className="flex items-center gap-3 px-3 py-2.5 text-left font-medium disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Tick on={all} />
                {query.trim() ? t("Pilih semua hasil ({n})", { n: allowed.length }) : t("Pilih semua ({n})", { n: allowed.length })}
              </button>
            ) : (
              <span className="px-3 py-2.5 text-muted-foreground">{t("{n} dipilih", { n: value.length })}</span>
            )}
            {value.length > 0 && (
              <button type="button" onClick={() => onChange([])} className="shrink-0 text-xs font-medium text-brand-blue hover:underline">
                {t("Kosongkan pilihan")}
              </button>
            )}
          </div>
        )}
        <div className="max-h-60 overflow-y-auto">
          {found === null ? (
            <p className="flex items-center gap-2 p-3 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> {t("Mencari…")}
            </p>
          ) : found.length === 0 ? (
            <p className="p-3 text-sm text-muted-foreground">{failed ? t("Gagal memuat kontak. Coba lagi.") : t("Kontak tidak ditemukan.")}</p>
          ) : (
            <ul className="divide-y divide-border">
              {found.map((c) => {
                const on = picked.has(c.id);
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      disabled={!c.optedIn || (!on && full)}
                      onClick={() => toggle(c)}
                      className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-muted/60 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent"
                    >
                      <Tick on={on} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{c.name || t("Tanpa nama")}</span>
                        <span className="block text-xs text-muted-foreground">{c.phone}</span>
                      </span>
                      {!c.optedIn && <StatusPill>{t("Belum opt-in")}</StatusPill>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
      {((found?.length ?? 0) >= MAX_PICKED || full) && (
        <p className="text-xs text-muted-foreground">{t("Maksimal {n} kontak di sini. Untuk lebih banyak, pakai Per tag atau Semua kontak opt-in.", { n: MAX_PICKED })}</p>
      )}
    </div>
  );
}

// One input per number, with a button for the next one.
export function BroadcastNumberInputs({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const t = useT();
  const [editing, setEditing] = useState<number | null>(null); // no error while still typing
  const [added, setAdded] = useState(false); // focus a row the user just added, not the first one on load
  const full = value.length >= MAX_TYPED;

  function add() {
    if (full) return;
    setAdded(true);
    onChange([...value, ""]);
  }

  return (
    <div className="space-y-2">
      {value.map((number, i) => {
        const invalid = editing !== i && parsePhones(number).invalid.length > 0;
        return (
          <div key={i}>
            <div className="flex items-center gap-2">
              <Input
                value={number}
                autoFocus={added && i === value.length - 1}
                inputMode="tel"
                aria-label={t("Nomor {n}", { n: i + 1 })}
                aria-invalid={invalid}
                placeholder="081234567890"
                className="h-10 max-w-sm text-sm"
                onFocus={() => setEditing(i)}
                onBlur={() => setEditing(null)}
                onChange={(e) => onChange(value.map((x, k) => (k === i ? e.target.value : x)))}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  if (number.trim()) add();
                }}
                onPaste={(e) => {
                  // A pasted list becomes one row per number.
                  const list = e.clipboardData.getData("text").split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);
                  if (list.length < 2) return;
                  e.preventDefault();
                  onChange([...value.slice(0, i), ...(number.trim() ? [number] : []), ...list, ...value.slice(i + 1)].slice(0, MAX_TYPED));
                }}
              />
              {value.length > 1 && (
                <Button type="button" variant="ghost" size="icon" aria-label={t("Hapus nomor {n}", { n: i + 1 })} onClick={() => onChange(value.filter((_, k) => k !== i))}>
                  <X className="size-4" />
                </Button>
              )}
            </div>
            {invalid && <p className="mt-1 text-xs font-medium text-danger">{t("Nomor tidak valid")}</p>}
          </div>
        );
      })}
      <Button type="button" variant="outline" size="sm" disabled={full} onClick={add}>
        <Plus className="size-3.5" /> {t("Tambah nomor")}
      </Button>
    </div>
  );
}
