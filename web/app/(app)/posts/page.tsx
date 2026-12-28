import Link from "next/link";
import { ChevronLeft, ChevronRight, ImagePlus, Plus } from "lucide-react";
import { ActionLink } from "@/components/app/action-link";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { PostCard } from "@/components/app/posting/post-card";
import { PostRefresher } from "@/components/app/posting/post-tools";
import { UrlSearch } from "@/components/app/url-search";
import { PlanLock } from "@/components/app/plan-lock";
import { buttonVariants } from "@/components/ui/button";
import { hasFeature } from "@/lib/entitlements";
import { makeT } from "@/lib/i18n/core";
import { getLang } from "@/lib/i18n/server";
import { metaPostingEnabled } from "@/lib/facebook";
import { listPosts, type PostCursor } from "@/lib/post-server";
import { postState, type PostState } from "@/lib/posting";
import { requirePageAbility } from "@/lib/session";
import { cn } from "@/lib/utils";

const PAGE = 12;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// "2026-12-26 10:44:00.123456+00_<uuid>": the post a page starts after, or ends before.
function cursorOf(value: string | string[] | undefined, back: boolean): PostCursor | undefined {
  const m = typeof value === "string" && /^(\d{4}-\d\d-\d\d[ T][\d:.]+[+-][\d:]+)_([0-9a-f-]{36})$/i.exec(value);
  return m && !Number.isNaN(Date.parse(m[1])) && UUID.test(m[2]) ? { at: m[1], id: m[2], back } : undefined;
}

function PageLink({ href, label, children }: { href: string | null; label: string; children: React.ReactNode }) {
  const cls = buttonVariants({ variant: "outline", size: "icon-sm" });
  return href ? <Link href={href} aria-label={label} className={cls}>{children}</Link> : <span aria-hidden className={cn(cls, "opacity-50")}>{children}</span>;
}

const FILTERS: { value: PostState | ""; label: string }[] = [
  { value: "", label: "Semua" },
  { value: "draft", label: "Draft" },
  { value: "scheduled", label: "Terjadwal" },
  { value: "published", label: "Terbit" },
  { value: "failed", label: "Perlu tindakan" },
];

export default async function PostsPage({ searchParams }: { searchParams: Promise<Record<"status" | "q" | "setelah" | "sebelum", string | string[] | undefined>> }) {
  const session = await requirePageAbility("broadcast.manage");
  const t = makeT(await getLang());
  if (!(await hasFeature(session, "posts"))) {
    return (
      <PlanLock
        title={t("Postingan")}
        feature={t("Postingan")}
        needs={["posts"]}
        description={t("Buat gambar dan caption untuk Facebook dan Instagram dari satu permintaan.")}
      />
    );
  }
  const sp = await searchParams;
  const posting = metaPostingEnabled(session.tenantId);
  const status = (posting && FILTERS.find((f) => f.value && f.value === sp.status)?.value) || "";
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const cursor = cursorOf(sp.setelah, false) ?? cursorOf(sp.sebelum, true);
  const { posts, total, before } = session.tenantId ? await listPosts(session.tenantId, PAGE, { state: status || undefined, q, cursor }) : { posts: [], total: 0, before: 0 };
  const href = (params: Record<string, string>) => {
    const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v));
    return query.size ? `/posts?${query}` : "/posts";
  };
  const at = (p: (typeof posts)[number]) => `${p.createdAt}_${p.id}`;
  const items = posts.map((p) => ({ ...p, state: postState(p.status, p.targets) }));
  const now = new Date().toISOString();
  const sending = items.some((p) => p.state === "publishing" || (p.state === "scheduled" && new Date(p.scheduledAt!).toISOString() <= now));
  const create = (
    <ActionLink href="/posts/new">
      <Plus className="size-4" /> {t("Buat Postingan")}
    </ActionLink>
  );
  return (
    <div className="p-6">
      {sending && <PostRefresher />}
      <PageHeader title="Postingan" description={t("Buat gambar dan caption untuk Facebook dan Instagram dari satu permintaan.")} actions={create} />
      {(items.length > 0 || q) && (
        <UrlSearch key={status} q={q} path="/posts" keep={status ? { status } : {}} placeholder={t("Cari judul, caption, atau hashtag…")} label={t("Cari postingan")} className="mb-4" />
      )}
      {posting && (
        <nav className="mb-4 flex flex-wrap gap-2" aria-label={t("Filter status")}>
          {FILTERS.map((f) => (
            <Link
              key={f.value}
              href={href({ status: f.value, q })}
              aria-current={f.value === status ? "page" : undefined}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                f.value === status ? "border-brand-blue bg-blue-50 text-brand-blue dark:bg-blue-500/10 dark:text-blue-300" : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {t(f.label)}
            </Link>
          ))}
        </nav>
      )}
      {items.length === 0 && q ? (
        <p className="py-12 text-center text-sm text-muted-foreground">{t("Tidak ada hasil untuk “{q}”.", { q })}</p>
      ) : items.length === 0 ? (
        <EmptyState
          icon={ImagePlus}
          title={t(status ? "Tidak ada postingan dengan status ini" : "Belum ada postingan")}
          description={status ? undefined : t("Tulis satu permintaan, mis. “buatkan postingan lowongan kerja”, lalu AI menyiapkan gambar dan captionnya.")}
          action={status ? undefined : create}
        />
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((p) => (
            <li key={p.id}>
              <PostCard post={p} posting={posting} t={t} />
            </li>
          ))}
        </ul>
      )}
      {total > PAGE && (
        <nav aria-label={t("Halaman postingan")} className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
          <span>
            {t("Menampilkan")} <b className="font-semibold tabular-nums text-foreground">{before + 1}–{before + items.length}</b> {t("dari")} {total}
          </span>
          <div className="flex items-center gap-2">
            <PageLink href={before > 0 ? href({ status, q, sebelum: at(posts[0]) }) : null} label={t("Halaman sebelumnya")}>
              <ChevronLeft className="size-4" />
            </PageLink>
            <PageLink href={before + items.length < total ? href({ status, q, setelah: at(posts[posts.length - 1]) }) : null} label={t("Halaman berikutnya")}>
              <ChevronRight className="size-4" />
            </PageLink>
          </div>
        </nav>
      )}
    </div>
  );
}
