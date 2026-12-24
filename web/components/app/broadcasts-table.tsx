"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { MousePointerClick, Workflow } from "lucide-react";
import { DataTable } from "@/components/ui/data-table";
import { StatusPill } from "@/components/app/status-pill";
import { ChannelBadge } from "@/components/app/channel-icon";
import { cleanIDR, type ChannelType } from "@/lib/format";
import { useMemo } from "react";
import { useLang, useT } from "@/components/i18n-provider";
import { localeOf, type Lang, type TFn } from "@/lib/i18n/core";

export interface BroadcastRow {
  id: string;
  name: string;
  status: string;
  channel: string;
  channelType: string;
  flowId: string | null;
  flowName: string | null;
  when: string; // scheduled time, else created time
  sent: number;
  total: number;
  skipped: number;
  clicks: number;
  error: string | null;
}

const BROADCAST_STATUS: Record<string, { label: string; tone: "blue" | "amber" | "emerald" | "red" | "slate" }> = {
  draft: { label: "Draf", tone: "slate" },
  scheduled: { label: "Terjadwal", tone: "blue" },
  running: { label: "Mengirim", tone: "amber" },
  done: { label: "Selesai", tone: "emerald" },
  failed: { label: "Gagal", tone: "red" },
  cancelled: { label: "Dibatalkan", tone: "slate" },
};

const fmtWhen = (iso: string, lang: Lang) =>
  new Intl.DateTimeFormat(localeOf(lang), {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(new Date(iso));

const buildColumns = (t: TFn, lang: Lang): ColumnDef<BroadcastRow>[] => [
  {
    accessorKey: "name",
    header: "Broadcast",
    cell: ({ row }) => {
      const r = row.original;
      return (
        <div className="min-w-0">
          <Link href={`/broadcasts/${r.id}`} className="font-medium text-brand-blue hover:underline">
            {r.name}
          </Link>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
            {r.channelType && <ChannelBadge type={r.channelType as ChannelType} size="sm" />}
            <span className="truncate">{r.channel}</span>
            {r.flowId && (
              <Link href={`/flows/${r.flowId}`} className="inline-flex items-center gap-1 hover:text-brand-blue">
                · <Workflow className="size-3" /> {r.flowName}
              </Link>
            )}
          </div>
        </div>
      );
    },
  },
  {
    accessorKey: "status",
    header: t("Status"),
    cell: ({ row }) => {
      const s = BROADCAST_STATUS[row.original.status];
      return (
        <div>
          <StatusPill tone={s?.tone ?? "slate"}>{t(s?.label ?? row.original.status)}</StatusPill>
          {row.original.error && <p className="mt-1 max-w-[220px] truncate text-[11px] text-red-600" title={row.original.error}>{row.original.error}</p>}
        </div>
      );
    },
  },
  {
    accessorKey: "when",
    header: t("Waktu kirim"),
    cell: ({ row }) => <span className="whitespace-nowrap text-muted-foreground">{fmtWhen(row.original.when, lang)} WIB</span>,
  },
  {
    id: "sent",
    accessorFn: (r) => r.sent,
    header: t("Terkirim"),
    cell: ({ row }) => (
      <span className="tabular-nums text-muted-foreground">
        <b className="text-foreground">{cleanIDR(row.original.sent)}</b> / {cleanIDR(row.original.total)}
        {row.original.skipped > 0 && <span className="block text-[11px]">{t("{n} opt-out dilewati", { n: cleanIDR(row.original.skipped) })}</span>}
      </span>
    ),
  },
  {
    accessorKey: "clicks",
    header: t("Klik tombol"),
    cell: ({ row }) => (
      <span className="inline-flex items-center gap-1 tabular-nums text-muted-foreground">
        <MousePointerClick className="size-3.5 text-indigo-500" /> {cleanIDR(row.original.clicks)}
      </span>
    ),
  },
];

export function BroadcastsTable({ rows }: { rows: BroadcastRow[] }) {
  const t = useT();
  const lang = useLang();
  const columns = useMemo(() => buildColumns(t, lang), [t, lang]);
  return <DataTable columns={columns} data={rows} searchPlaceholder={t("Cari broadcast…")} emptyMessage={t("Belum ada broadcast.")} />;
}
