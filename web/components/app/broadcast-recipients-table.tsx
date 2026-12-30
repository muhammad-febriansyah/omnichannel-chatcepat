"use client";

import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/ui/data-table";
import { SimpleSelect } from "@/components/app/simple-select";
import { StatusPill, type PillTone } from "@/components/app/status-pill";
import { useLang, useT } from "@/components/i18n-provider";
import { timeAgo } from "@/lib/format";
import type { Lang, TFn } from "@/lib/i18n/core";

export interface RecipientRow {
  id: string;
  name: string | null;
  phone: string | null;
  status: "pending" | "sent" | "delivered" | "failed" | "skipped_optout";
  error: string | null;
  at: string;
}

const STATUS: Record<RecipientRow["status"], { label: string; tone: PillTone }> = {
  failed: { label: "Gagal", tone: "red" },
  pending: { label: "Menunggu", tone: "slate" },
  sent: { label: "Terkirim", tone: "blue" },
  delivered: { label: "Diterima", tone: "emerald" },
  skipped_optout: { label: "Dilewati (berhenti)", tone: "amber" },
};

const buildColumns = (t: TFn, lang: Lang): ColumnDef<RecipientRow>[] => [
  {
    id: "contact",
    accessorFn: (r) => `${r.name ?? ""} ${r.phone ?? ""}`,
    header: t("Kontak"),
    cell: ({ row }) => (
      <div>
        <div className="font-medium text-foreground">{row.original.name || t("Tanpa nama")}</div>
        <div className="text-xs text-muted-foreground">{row.original.phone ?? ""}</div>
      </div>
    ),
  },
  {
    id: "status",
    accessorFn: (r) => t(STATUS[r.status].label),
    header: t("Status"),
    cell: ({ row }) => {
      const { status, error } = row.original;
      return (
        <div>
          <StatusPill tone={STATUS[status].tone}>{t(STATUS[status].label)}</StatusPill>
          {status === "failed" && <p className="mt-1 max-w-md whitespace-normal text-xs text-red-600 dark:text-red-400">{error || t("Tidak ada keterangan dari WhatsApp.")}</p>}
        </div>
      );
    },
  },
  {
    accessorKey: "at",
    header: t("Diperbarui"),
    cell: ({ row }) => <span suppressHydrationWarning className="whitespace-nowrap text-xs text-muted-foreground">{timeAgo(row.original.at, lang)}</span>,
  },
];

export function BroadcastRecipientsTable({ rows }: { rows: RecipientRow[] }) {
  const t = useT();
  const lang = useLang();
  const [status, setStatus] = useState("all");
  const columns = useMemo(() => buildColumns(t, lang), [t, lang]);
  const present = (Object.keys(STATUS) as RecipientRow["status"][]).filter((s) => rows.some((r) => r.status === s));
  return (
    <DataTable
      columns={columns}
      data={status === "all" ? rows : rows.filter((r) => r.status === status)}
      searchPlaceholder={t("Cari nama atau nomor…")}
      emptyMessage={t("Tidak ada penerima dengan status ini.")}
      toolbar={
        present.length > 1 ? (
          <SimpleSelect
            value={status}
            onChange={(v) => setStatus(v || "all")}
            ariaLabel={t("Saring status")}
            className="w-44"
            options={[{ value: "all", label: t("Semua status") }, ...present.map((s) => ({ value: s, label: t(STATUS[s].label) }))]}
          />
        ) : undefined
      }
    />
  );
}
