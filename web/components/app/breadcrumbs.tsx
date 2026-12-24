"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { useT } from "@/components/i18n-provider";

// Label per segment route. Segmen tak dikenal: id (uuid/angka) → "Detail", lainnya Title Case.
const LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  inbox: "Inbox",
  contacts: "Kontak",
  broadcasts: "Broadcast",
  templates: "Template Pesan",
  flows: "Automation",
  "ai-agent": "Asisten AI",
  knowledge: "Pengetahuan",
  faq: "Tanya-jawab",
  docs: "Dokumen",
  reports: "Laporan",
  channels: "Channel",
  tags: "Tag & Label",
  settings: "Pengaturan",
  users: "Tim",
  "business-hours": "Jam Operasional",
  web: "Website",
  new: "Baru",
  edit: "Edit",
  delete: "Hapus",
  connect: "Hubungkan",
  facebook: "Facebook & Instagram",
  select: "Pilih Akun",
  pair: "Pairing",
  import: "Impor",
  acquire: "Akuisisi",
  admin: "Konsol",
  agents: "Agent",
  promos: "Promo",
  activity: "Aktivitas",
  analytics: "Analitik",
  transactions: "Transaksi",
  plans: "Paket",
  ai: "AI & Token",
  tenants: "Tenant",
  products: "Produk",
  billing: "Tagihan & Paket",
  automation: "Otomasi Sosial",
  checkout: "Checkout",
  profile: "Profil",
};

function labelFor(seg: string): string {
  if (LABELS[seg]) return LABELS[seg];
  if (/^[0-9a-f]{8}-/i.test(seg) || /^\d+$/.test(seg) || seg.length >= 16) return "Detail";
  return seg.charAt(0).toUpperCase() + seg.slice(1).replace(/-/g, " ");
}

// Rendered inside the scrolling content, right above the page title (admin panel
// pattern): negative bottom margin cancels most of the page's own top padding.
export function Breadcrumbs({ rootLabel = "ChatCepat" }: { rootLabel?: string }) {
  const pathname = usePathname();
  const t = useT();
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0) return null;
  // Full-bleed workspaces (chat panes, flow canvas) have their own header.
  if (segments[0] === "inbox" || (segments[0] === "flows" && segments.length > 1)) return null;

  const crumbs = segments.map((seg, i) => ({
    label: t(labelFor(seg)),
    href: "/" + segments.slice(0, i + 1).join("/"),
    last: i === segments.length - 1,
  }));

  return (
    <nav
      aria-label="Breadcrumb"
      className="-mb-4 flex flex-wrap items-center gap-1.5 px-6 pt-6 text-[12px]"
    >
      <Link href="/dashboard" className="text-muted-foreground/80 transition-colors hover:text-foreground">
        {rootLabel}
      </Link>
      {crumbs.map((c) => (
        <span key={c.href} className="flex items-center gap-1.5">
          <ChevronRight className="size-3 text-muted-foreground/50" />
          {c.last ? (
            <span className="font-medium text-foreground">{c.label}</span>
          ) : (
            <Link href={c.href} className="text-muted-foreground transition-colors hover:text-foreground">
              {c.label}
            </Link>
          )}
        </span>
      ))}
    </nav>
  );
}
