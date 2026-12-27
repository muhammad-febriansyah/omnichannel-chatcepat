"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Eye, LogOut } from "lucide-react";
import { Sidebar } from "@/components/app/sidebar";
import { Topbar } from "@/components/app/topbar";
import { useNotifications } from "@/components/app/notification-sheet";
import { Breadcrumbs, isWorkspace } from "@/components/app/breadcrumbs";
import { navFor } from "@/lib/nav";
import { stopImpersonation } from "@/lib/actions";
import { cn } from "@/lib/utils";
import { useT } from "@/components/i18n-provider";
import type { Session } from "@/lib/session";
import type { SidebarStats } from "@/lib/plan";
import type { PlanFeature } from "@/lib/plan-config";

export function AppShell({
  session,
  workspaceName,
  stats,
  features,
  supportHref,
  logoUrl,
  siteName,
  tenants,
  children,
  banner,
}: {
  session: Session;
  workspaceName?: string;
  stats: SidebarStats;
  features: Record<PlanFeature, boolean> | null; // menus outside the plan are hidden; null = show all
  supportHref: string | null;
  logoUrl?: string;
  siteName?: string;
  tenants?: { id: string; name: string; slug: string }[];
  children: React.ReactNode;
  banner?: React.ReactNode; // full-width notice above the breadcrumb (e.g. trial / expiry)
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const notifications = useNotifications();
  const t = useT();
  const sections = navFor({ role: session.role, features, impersonating: !!session.impersonating });

  // Tutup drawer mobile saat pindah halaman (sinkron UI drawer ke perubahan route).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMobileOpen(false);
  }, [pathname]);

  function toggle() {
    if (typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches) {
      setCollapsed((c) => !c);
    } else {
      setMobileOpen((o) => !o);
    }
  }

  return (
    <div data-panel className="flex h-screen overflow-hidden bg-background">
      {/* Backdrop (mobile) */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar: static di desktop, drawer overlay di mobile */}
      <div
        className={cn(
          "fixed inset-y-0 left-0 z-50 transition-transform duration-200 lg:static lg:z-auto lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        )}
      >
        <Sidebar workspaceName={workspaceName} collapsed={collapsed} role={session.role} sections={sections} stats={stats} unanswered={notifications.data?.unanswered} supportHref={supportHref} logoUrl={logoUrl} siteName={siteName} impersonating={session.impersonating} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {session.impersonating && (
          <div className="flex items-center justify-between gap-3 bg-amber-500 px-4 py-2 text-sm font-medium text-white">
            <span className="flex items-center gap-2">
              <Eye className="size-4" />
              {t("Mode tenant:")} <span className="font-semibold">{session.tenantName ?? "—"}</span>
            </span>
            <form action={stopImpersonation}>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-1 text-xs font-semibold transition hover:bg-white/30"
              >
                <LogOut className="size-3.5" /> {t("Keluar mode tenant")}
              </button>
            </form>
          </div>
        )}
        <Topbar
          session={session}
          onToggleSidebar={toggle}
          tenants={tenants}
          navSections={sections}
          notifications={notifications}
        />
        <main className="flex flex-1 flex-col overflow-y-auto">
          {banner}
          <Breadcrumbs rootLabel={siteName || "ChatCepat"} />
          {/* Workspaces get exactly the space that is left; other pages grow and scroll. */}
          <div className={cn("flex-1", isWorkspace(pathname) && "min-h-0")}>{children}</div>
        </main>
      </div>
    </div>
  );
}
