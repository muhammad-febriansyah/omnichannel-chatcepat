"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { useT } from "@/components/i18n-provider";
import { cn } from "@/lib/utils";

// Label per segment route. Segmen tak dikenal: id (uuid/angka) → "Detail", lainnya Title Case.
const LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  tutorial: "Tutorial",
  inbox: "Inbox",
  comments: "Komentar",
  posts: "Postingan",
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
  return: "Status Pembayaran",
  referrals: "Referral",
};

// Segments that only group other routes: shown as text, a link would 404.
const NO_PAGE = new Set(["tenants", "checkout", "faq", "docs", "facebook"]);

// Full-bleed workspaces (chat panes, flow canvas) fill the screen instead of scrolling.
export function isWorkspace(pathname: string): boolean {
  return pathname.startsWith("/inbox") || pathname.startsWith("/flows/");
}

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

  const crumbs = segments.map((seg, i) => {
    const label = segments[0] === "admin" && seg === "users" ? "Pengguna" : labelFor(seg);
    return {
      label: t(label),
      href: "/" + segments.slice(0, i + 1).join("/"),
      last: i === segments.length - 1,
      // Record ids have no page of their own, only /edit or /pair below them.
      link: label !== "Detail" && !NO_PAGE.has(seg),
    };
  });

  return (
    <nav
      aria-label="Breadcrumb"
      className={cn(
        "flex flex-wrap items-center gap-1.5 text-[12px]",
        isWorkspace(pathname) ? "shrink-0 border-b border-border bg-card px-4 py-2" : "-mb-4 px-6 pt-6",
      )}
    >
      <Link href="/dashboard" className="text-muted-foreground/80 transition-colors hover:text-foreground">
        {rootLabel}
      </Link>
      {crumbs.map((c) => (
        <span key={c.href} className="flex items-center gap-1.5">
          <ChevronRight className="size-3 text-muted-foreground/50" />
          {c.last ? (
            <span aria-current="page" className="font-medium text-foreground">{c.label}</span>
          ) : !c.link ? (
            <span className="text-muted-foreground">{c.label}</span>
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
