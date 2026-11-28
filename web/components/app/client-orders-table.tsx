"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/ui/data-table";
import { rupiah } from "@/lib/format";
import { StatusPill, type PillTone } from "@/components/app/status-pill";
import { useMemo } from "react";
import { useLang, useT } from "@/components/i18n-provider";
import { localeOf, type Lang, type TFn } from "@/lib/i18n/core";

export interface ClientOrderRow {
  id: string;
  createdAt: string | Date;
  planName: string;
  amountIdr: number;
  status: string;
  merchantOrderId: string;
}

const ORDER_STATUS: Record<string, { label: string; tone: PillTone }> = {
  paid: { label: "Lunas", tone: "emerald" },
  pending: { label: "Menunggu", tone: "amber" },
  failed: { label: "Gagal", tone: "red" },
  expired: { label: "Kadaluarsa", tone: "red" },
};

function tglWaktu(v: string | Date, lang: Lang): string {
  return new Intl.DateTimeFormat(localeOf(lang), {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(new Date(v));
}

const buildColumns = (t: TFn, lang: Lang): ColumnDef<ClientOrderRow>[] => [
  {
    accessorKey: "createdAt",
    header: t("Tanggal"),
    cell: ({ row }) => <span className="whitespace-nowrap text-muted-foreground">{tglWaktu(row.original.createdAt, lang)}</span>,
  },
  {
    accessorKey: "planName",
    header: t("Paket"),
    cell: ({ row }) => <span className="font-medium text-foreground">{row.original.planName}</span>,
  },
  {
    accessorKey: "amountIdr",
    header: t("Jumlah"),
    cell: ({ row }) => <span className="whitespace-nowrap tabular-nums">{rupiah(row.original.amountIdr)}</span>,
  },
  {
    accessorKey: "status",
    header: t("Status"),
    cell: ({ row }) => {
      const st = ORDER_STATUS[row.original.status] ?? { label: row.original.status, tone: "slate" as PillTone };
      return <StatusPill tone={st.tone}>{t(st.label)}</StatusPill>;
    },
  },
  {
    accessorKey: "merchantOrderId",
    header: "Order ID",
    cell: ({ row }) => <span className="font-mono text-xs text-muted-foreground">{row.original.merchantOrderId}</span>,
  },
];

export function ClientOrdersTable({ rows }: { rows: ClientOrderRow[] }) {
  const t = useT();
  const lang = useLang();
  const columns = useMemo(() => buildColumns(t, lang), [t, lang]);
  return (
    <DataTable
      columns={columns}
      data={rows}
      searchPlaceholder={t("Cari paket / order id…")}
      pageSize={10}
      emptyMessage={t("Belum ada transaksi.")}
    />
  );
}
