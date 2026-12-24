"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/ui/data-table";
import { DeleteButton } from "@/components/app/delete-button";
import { EditButton } from "@/components/app/action-button";
import { StatusPill, type PillTone } from "@/components/app/status-pill";
import { deleteUser } from "@/lib/actions";
import { initials } from "@/lib/format";
import { useMemo } from "react";
import { useT } from "@/components/i18n-provider";
import type { TFn } from "@/lib/i18n/core";

export interface UserRow {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  isSelf: boolean;
}

const ROLE: Record<string, { label: string; tone: PillTone }> = {
  admin: { label: "Admin", tone: "blue" },
  client: { label: "Client", tone: "slate" },
};
const STATUS: Record<string, { label: string; cls: string }> = {
  active: { label: "Aktif", cls: "text-success" },
  invited: { label: "Diundang", cls: "text-brand-blue" },
  disabled: { label: "Nonaktif", cls: "text-muted-foreground" },
};

const buildColumns = (t: TFn): ColumnDef<UserRow>[] => [
  {
    accessorKey: "name",
    header: "Nama",
    cell: ({ row }) => (
      <div className="flex items-center gap-2.5">
        <div className="flex size-8 items-center justify-center rounded-full bg-gradient-to-br from-brand-navy to-brand-blue text-[11px] font-semibold text-white">
          {initials(row.original.name)}
        </div>
        <span className="font-medium">
          {row.original.name}
          {row.original.isSelf && <span className="ml-1.5 text-xs font-normal text-muted-foreground">{t("(kamu)")}</span>}
        </span>
      </div>
    ),
  },
  {
    accessorKey: "email",
    header: "Email",
    cell: ({ row }) => <span className="text-muted-foreground">{row.original.email}</span>,
  },
  {
    accessorKey: "role",
    header: "Role",
    cell: ({ row }) => {
      const r = ROLE[row.original.role] ?? ROLE.client;
      return <StatusPill tone={r.tone}>{r.label}</StatusPill>;
    },
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => {
      const s = STATUS[row.original.status] ?? STATUS.disabled;
      return (
        <span className={`inline-flex items-center gap-1.5 text-[12.5px] font-medium ${s.cls}`}>
          <span className={`size-1.5 rounded-full ${row.original.status === "active" ? "bg-success" : row.original.status === "invited" ? "bg-brand-blue" : "bg-muted-foreground"}`} />
          {t(s.label)}
        </span>
      );
    },
  },
  {
    id: "actions",
    header: () => <span className="sr-only">{t("Aksi")}</span>,
    enableSorting: false,
    cell: ({ row }) => (
      <div className="flex items-center justify-end gap-1.5">
        <EditButton href={`/settings/users/${row.original.id}/edit`} />
        {!row.original.isSelf && (
          <DeleteButton
            onConfirm={() => deleteUser(row.original.id)}
            title={t("Hapus user?")}
            description={
              <>
                <span className="font-semibold text-foreground">{row.original.name}</span> ({row.original.email}){" "}
                {t("akan kehilangan akses ke workspace ini.")}
              </>
            }
            successMessage={t("User dihapus")}
            triggerLabel={t("Hapus user")}
          />
        )}
      </div>
    ),
  },
];

export function UsersTable({ rows }: { rows: UserRow[] }) {
  const t = useT();
  const columns = useMemo(() => buildColumns(t), [t]);
  return <DataTable columns={columns} data={rows} searchPlaceholder={t("Cari nama atau email…")} emptyMessage={t("Belum ada anggota tim.")} />;
}
