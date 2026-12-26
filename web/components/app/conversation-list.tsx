"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Search, Inbox as InboxIcon, PenLine } from "lucide-react";
import { SimpleSelect } from "@/components/app/simple-select";
import { ChannelBadge, ChannelIcon } from "@/components/app/channel-icon";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { CHANNEL_META, ChannelType, initials, timeAgo } from "@/lib/format";
import { useLang, useT } from "@/components/i18n-provider";

export type ConvItem = {
  id: string;
  name: string;
  channelType: string;
  channelId: string | null;
  channelName: string | null;
  preview: string | null;
  lastAt: string | null;
  unread: number;
  status: string;
};

// Label + warna status percakapan supaya agen langsung paham keadaannya.
const STATUS_META: Record<string, { label: string; cls: string }> = {
  open: { label: "Aktif", cls: "bg-blue-50 text-brand-blue dark:bg-blue-500/10 dark:text-blue-300" },
  pending: { label: "Menunggu", cls: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300" },
  resolved: { label: "Selesai", cls: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300" },
  snoozed: { label: "Snooze", cls: "bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300" },
};

type Filter = "all" | "unread" | "read" | "active" | "done";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Semua" },
  { key: "unread", label: "Belum dibaca" },
  { key: "read", label: "Dibaca" },
  { key: "active", label: "Aktif" },
  { key: "done", label: "Selesai" },
];

// One tab per platform; both WhatsApp types share a tab.
type Group = "all" | "whatsapp" | "instagram" | "facebook" | "telegram";
const CHANNEL_GROUP: Record<string, Group> = {
  wa_official: "whatsapp",
  wa_unofficial: "whatsapp",
  instagram: "instagram",
  facebook: "facebook",
  telegram: "telegram",
};
const TABS: { key: Group; label: string; icon?: ChannelType }[] = [
  { key: "all", label: "Semua" },
  { key: "whatsapp", label: "WhatsApp", icon: "wa_official" },
  { key: "instagram", label: "Instagram", icon: "instagram" },
  { key: "facebook", label: "Facebook", icon: "facebook" },
  { key: "telegram", label: "Telegram", icon: "telegram" },
];

export type AccountOption = { id: string; name: string; type: string };

export function ConversationList({ items, accounts = [] }: { items: ConvItem[]; accounts?: AccountOption[] }) {
  const params = useParams<{ conversationId?: string }>();
  const t = useT();
  const lang = useLang();
  const active = params?.conversationId;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [group, setGroup] = useState<Group>("all");
  const [account, setAccount] = useState("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((c) => {
      if (group !== "all" && CHANNEL_GROUP[c.channelType] !== group) return false;
      if (account !== "all" && c.channelId !== account) return false;
      if (filter === "unread" && c.unread <= 0) return false;
      if (filter === "read" && c.unread > 0) return false;
      if (filter === "active" && !(c.status === "open" || c.status === "pending")) return false;
      if (filter === "done" && c.status !== "resolved") return false;
      if (q && !c.name.toLowerCase().includes(q) && !(c.preview ?? "").toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, query, filter, group, account]);

  const unreadIn = (g: Group) => items.filter((c) => c.unread > 0 && (g === "all" || CHANNEL_GROUP[c.channelType] === g)).length;
  const unreadTotal = unreadIn("all");
  const groupAccounts = accounts.filter((a) => group === "all" || CHANNEL_GROUP[a.type] === group);

  return (
    <div className="flex h-full w-full flex-col border-r border-border bg-card">
      {/* Header */}
      <div className="flex items-center justify-between px-4 pb-2 pt-3.5">
        <div className="flex items-center gap-2">
          <h1 className="text-base font-semibold">Inbox</h1>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
            {unreadTotal > 0 ? t("{n} belum dibaca", { n: unreadTotal }) : t("{n} percakapan", { n: items.length })}
          </span>
        </div>
        <Link
          href="/inbox/new"
          className="inline-flex items-center gap-1.5 rounded-full bg-brand-blue px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-brand-blue/90"
        >
          <PenLine className="size-3.5" /> {t("Pesan Baru")}
        </Link>
      </div>

      <p className="-mt-1 px-4 pb-2.5 text-xs text-muted-foreground">{t("Balas chat pelanggan dari semua channel di satu tempat.")}</p>

      {/* Platform tabs */}
      <div className="mb-2.5 grid grid-cols-5 border-b border-border px-2">
        {TABS.map((tab) => {
          const on = group === tab.key;
          const unread = unreadIn(tab.key);
          return (
            <button
              key={tab.key}
              type="button"
              aria-pressed={on}
              onClick={() => {
                setGroup(tab.key);
                setAccount("all");
              }}
              className={cn(
                "-mb-px flex min-w-0 flex-col items-center gap-1 rounded-t-lg border-b-2 pb-2 pt-1.5 text-[11px] font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                on ? "border-brand-blue text-brand-blue dark:text-blue-300" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="relative">
                {tab.icon ? (
                  <ChannelBadge type={tab.icon} size="lg" />
                ) : (
                  <span className="grid size-6 place-items-center rounded-full bg-muted text-foreground">
                    <InboxIcon className="size-3.5" />
                  </span>
                )}
                {unread > 0 && (
                  <span className="absolute -right-2.5 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-brand-blue px-1 text-[10px] font-bold text-white ring-2 ring-card">
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </span>
              <span className="max-w-full truncate">{t(tab.label)}</span>
            </button>
          );
        })}
      </div>

      {/* Account picker: only useful when this tab holds more than one account */}
      {groupAccounts.length > 1 && (
        <div className="px-3 pb-2">
          <SimpleSelect
            value={account}
            onChange={(v) => setAccount(v || "all")}
            className="h-9"
            options={[
              { value: "all", label: t("Semua akun ({n})", { n: groupAccounts.length }) },
              ...groupAccounts.map((a) => ({
                value: a.id,
                label: `${a.name} · ${CHANNEL_META[a.type as ChannelType]?.label ?? a.type}`,
                icon: <ChannelBadge type={a.type as ChannelType} size="sm" />,
              })),
            ]}
          />
        </div>
      )}

      {/* Search */}
      <div className="px-3 pb-2">
        <div className="flex h-10 items-center gap-2 rounded-full border border-field-border bg-field px-3.5 text-muted-foreground transition focus-within:border-brand-blue focus-within:ring-4 focus-within:ring-brand-blue/10">
          <Search className="size-4 shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Cari nama atau pesan…")}
            className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
            aria-label={t("Cari percakapan")}
          />
        </div>
      </div>

      {/* Filter pills */}
      <div className="flex gap-1.5 overflow-x-auto px-3 pb-2.5">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            aria-pressed={filter === f.key}
            className={cn(
              "shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors",
              filter === f.key ? "bg-brand-blue text-white" : "bg-muted text-muted-foreground hover:bg-muted/70",
            )}
          >
            {t(f.label)}
          </button>
        ))}
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto border-t border-border">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-12 text-center text-sm text-muted-foreground">
            <InboxIcon className="size-7 text-muted-foreground/40" />
            {items.length === 0 ? t("Belum ada percakapan masuk.") : t("Tidak ada percakapan yang cocok.")}
          </div>
        ) : (
          filtered.map((c) => {
            const meta = CHANNEL_META[c.channelType as ChannelType];
            const isActive = active === c.id;
            const st = STATUS_META[c.status];
            return (
              <Link
                key={c.id}
                href={`/inbox/${c.id}`}
                className={cn(
                  "relative flex gap-3 border-b border-border px-4 py-3 transition-colors",
                  isActive
                    ? "bg-blue-50 before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-brand-blue dark:bg-blue-500/10"
                    : "hover:bg-muted/50",
                )}
              >
                <div className="relative h-fit shrink-0 self-start">
                  <Avatar className="size-10">
                    <AvatarFallback className="bg-gradient-to-br from-brand-navy to-brand-blue text-xs font-semibold text-white">
                      {initials(c.name)}
                    </AvatarFallback>
                  </Avatar>
                  <ChannelBadge
                    type={(c.channelType as ChannelType) ?? "wa_official"}
                    size="md"
                    className="absolute -bottom-1 -right-1 ring-2 ring-card"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className={cn("truncate text-sm", c.unread > 0 ? "font-bold text-foreground" : "font-semibold")}>
                      {c.name}
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">{timeAgo(c.lastAt, lang)}</span>
                  </div>
                  <div className="flex items-center gap-1 truncate text-[10.5px] font-medium" style={{ color: meta?.color ?? undefined }}>
                    <ChannelIcon type={(c.channelType as ChannelType) ?? "wa_official"} className="size-3 shrink-0" />
                    <span className="truncate">{c.channelName ?? meta?.label}</span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <span className={cn("truncate text-xs", c.unread > 0 ? "text-foreground" : "text-muted-foreground")}>
                      {c.preview ?? "—"}
                    </span>
                    {c.unread > 0 && (
                      <span className="grid size-[18px] shrink-0 place-items-center rounded-full bg-brand-blue text-[10px] font-bold text-white">
                        {c.unread}
                      </span>
                    )}
                  </div>
                  {st && (
                    <span className={cn("mt-1.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-medium", st.cls)}>
                      {t(st.label)}
                    </span>
                  )}
                </div>
              </Link>
            );
          })
        )}
      </div>
    </div>
  );
}
