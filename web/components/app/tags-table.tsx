"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/ui/data-table";
import { DeleteButton } from "@/components/app/delete-button";
import { EditButton } from "@/components/app/action-button";
import { deleteTag } from "@/lib/actions";
import { useMemo } from "react";
import { useT } from "@/components/i18n-provider";
import type { TFn } from "@/lib/i18n/core";

export interface TagRow {
  id: string;
  name: string;
  color: string | null;
}

const buildColumns = (t: TFn): ColumnDef<TagRow>[] => [
  {
    accessorKey: "name",
    header: t("Tag"),
    cell: ({ row }) => {
      const c = row.original.color ?? "#64748b";
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium" style={{ background: `${c}1a`, color: c }}>
          <span className="size-2 rounded-full" style={{ background: c }} />
          {row.original.name}
        </span>
      );
    },
  },
  {
    id: "color",
    accessorFn: (r) => r.color ?? "",
    header: t("Warna"),
    cell: ({ row }) => <span className="font-mono text-xs text-muted-foreground">{row.original.color ?? "—"}</span>,
  },
  {
    id: "actions",
    header: () => <span className="sr-only">{t("Aksi")}</span>,
    enableSorting: false,
    cell: ({ row }) => (
      <div className="flex items-center justify-end gap-1.5">
        <EditButton href={`/tags/${row.original.id}/edit`} />
        <DeleteButton
          onConfirm={() => deleteTag(row.original.id)}
          title={t("Hapus tag?")}
          description={
            <>
              {t("Tag")} <span className="font-semibold text-foreground">{row.original.name}</span>{" "}
              {t("akan dihapus. Kontak yang sudah ditandai tidak otomatis berubah.")}
            </>
          }
          successMessage={t("Tag dihapus")}
        />
      </div>
    ),
  },
];

export function TagsTable({ rows }: { rows: TagRow[] }) {
  const t = useT();
  const columns = useMemo(() => buildColumns(t), [t]);
  return <DataTable columns={columns} data={rows} searchPlaceholder={t("Cari tag…")} emptyMessage={t("Belum ada tag. Buat tag pertama.")} />;
}
