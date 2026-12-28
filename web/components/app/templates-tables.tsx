"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/ui/data-table";
import { DeleteButton } from "@/components/app/delete-button";
import { EditButton } from "@/components/app/action-button";
import { StatusPill, type PillTone } from "@/components/app/status-pill";
import { deleteTemplate } from "@/lib/actions";
import { useMemo, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WaRejectionDialog } from "@/components/app/wa-rejection-dialog";
import { WaTemplateDialog } from "@/components/app/wa-template-dialog";
import type { PreviewButton } from "@/components/app/wa-template-preview";
import { cn } from "@/lib/utils";
import { useT } from "@/components/i18n-provider";
import type { TFn } from "@/lib/i18n/core";

export interface WaTemplateRow {
  key: string;
  name: string;
  language: string;
  category: string;
  status: string;
  body: string;
  channelName: string;
  buttons: PreviewButton[];
  rejectedReason: string;
  headerFormat: string;
  headerText: string;
  headerExample: string;
  footer: string;
}

export interface QuickReplyRow {
  id: string;
  name: string;
  body: string;
}

// Meta review status → display.
const WA_STATUS_TONE: Record<string, PillTone> = {
  APPROVED: "emerald",
  PENDING: "amber",
  REJECTED: "red",
  PAUSED: "amber",
  DISABLED: "slate",
};
const WA_STATUS_LABEL: Record<string, string> = {
  APPROVED: "Disetujui",
  PENDING: "Menunggu Meta",
  REJECTED: "Ditolak",
  PAUSED: "Dijeda",
  DISABLED: "Nonaktif",
};

const buildWaColumns = (t: TFn): ColumnDef<WaTemplateRow>[] => [
  {
    accessorKey: "name",
    header: t("Template"),
    cell: ({ row }) => (
      <div className="min-w-0 max-w-[420px]">
        <div className="truncate font-medium text-foreground">{row.original.name}</div>
        <div className="truncate text-xs text-muted-foreground">{row.original.body}</div>
      </div>
    ),
  },
  {
    accessorKey: "category",
    header: t("Kategori"),
    cell: ({ row }) => <StatusPill tone="slate">{row.original.category || "—"}</StatusPill>,
  },
  { accessorKey: "language", header: t("Bahasa"), cell: ({ row }) => <span className="text-muted-foreground">{row.original.language}</span> },
  {
    id: "buttons",
    accessorFn: (r) => r.buttons.length,
    header: t("Tombol"),
    cell: ({ row }) => <span className="tabular-nums text-muted-foreground">{row.original.buttons.length || "—"}</span>,
  },
  { accessorKey: "channelName", header: t("Channel"), cell: ({ row }) => <span className="text-muted-foreground">{row.original.channelName}</span> },
  {
    accessorKey: "status",
    header: t("Status"),
    cell: ({ row }) => (
      <div className="flex items-center gap-2">
        <StatusPill tone={WA_STATUS_TONE[row.original.status] ?? "slate"}>
          {t(WA_STATUS_LABEL[row.original.status] ?? row.original.status)}
        </StatusPill>
        {row.original.status === "REJECTED" && <WaRejectionDialog template={row.original} />}
      </div>
    ),
  },
  {
    id: "actions",
    header: () => <span className="sr-only">{t("Aksi")}</span>,
    enableSorting: false,
    cell: ({ row }) => (
      <div className="flex justify-end">
        <WaTemplateDialog template={row.original} />
      </div>
    ),
  },
];

const buildQuickColumns = (t: TFn): ColumnDef<QuickReplyRow>[] => [
  {
    accessorKey: "name",
    header: t("Nama"),
    cell: ({ row }) => <span className="font-medium text-foreground">{row.original.name}</span>,
  },
  {
    accessorKey: "body",
    header: t("Isi"),
    cell: ({ row }) => <span className="line-clamp-1 max-w-[520px] text-muted-foreground">{row.original.body}</span>,
  },
  {
    id: "actions",
    header: () => <span className="sr-only">{t("Aksi")}</span>,
    enableSorting: false,
    cell: ({ row }) => (
      <div className="flex items-center justify-end gap-1.5">
        <EditButton href={`/templates/${row.original.id}/edit`} />
        <DeleteButton
          onConfirm={() => deleteTemplate(row.original.id)}
          title={t("Hapus template?")}
          description={
            <>
              {t("Template")} <span className="font-semibold text-foreground">{row.original.name}</span> {t("akan dihapus permanen.")}
            </>
          }
          successMessage={t("Template dihapus")}
        />
      </div>
    ),
  },
];

export function WaTemplatesTable({ rows }: { rows: WaTemplateRow[] }) {
  const t = useT();
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const waColumns = useMemo(() => buildWaColumns(t), [t]);
  return (
    <DataTable
      columns={waColumns}
      data={rows}
      searchPlaceholder={t("Cari template WhatsApp…")}
      toolbar={
        <Button type="button" size="sm" disabled={refreshing} onClick={() => startRefresh(() => router.refresh())}>
          <RefreshCw className={cn(refreshing && "animate-spin")} /> {t(refreshing ? "Mengecek…" : "Refresh status")}
        </Button>
      }
      emptyMessage={t("Belum ada template WhatsApp. Buat lewat “Template Baru” → Template WhatsApp.")}
    />
  );
}

export function QuickRepliesTable({ rows }: { rows: QuickReplyRow[] }) {
  const t = useT();
  const quickColumns = useMemo(() => buildQuickColumns(t), [t]);
  return <DataTable columns={quickColumns} data={rows} searchPlaceholder={t("Cari balasan cepat…")} emptyMessage={t("Belum ada balasan cepat.")} />;
}
