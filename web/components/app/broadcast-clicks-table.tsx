"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/ui/data-table";
import { timeAgo } from "@/lib/format";
import { useMemo } from "react";
import { useLang, useT } from "@/components/i18n-provider";
import type { Lang, TFn } from "@/lib/i18n/core";

export interface ClickRow {
  name: string | null;
  phone: string | null;
  button: string;
  at: string;
}

const buildColumns = (t: TFn, lang: Lang): ColumnDef<ClickRow>[] => [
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
    accessorKey: "button",
    header: t("Tombol"),
    cell: ({ row }) => (
      <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
        {row.original.button}
      </span>
    ),
  },
  {
    accessorKey: "at",
    header: t("Waktu"),
    cell: ({ row }) => <span className="text-xs text-muted-foreground">{timeAgo(row.original.at, lang)}</span>,
  },
];

export function BroadcastClicksTable({ rows }: { rows: ClickRow[] }) {
  const t = useT();
  const lang = useLang();
  const columns = useMemo(() => buildColumns(t, lang), [t, lang]);
  return <DataTable columns={columns} data={rows} searchPlaceholder={t("Cari kontak atau tombol…")} emptyMessage={t("Belum ada yang klik.")} />;
}
