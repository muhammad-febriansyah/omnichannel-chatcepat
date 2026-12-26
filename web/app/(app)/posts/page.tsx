import Link from "next/link";
import { CalendarClock, ImagePlus, Plus } from "lucide-react";
import { ActionLink } from "@/components/app/action-link";
import { ChannelBadge } from "@/components/app/channel-icon";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { PostRefresher } from "@/components/app/posting/post-tools";
import { PlanLock } from "@/components/app/plan-lock";
import { PostThumb } from "@/components/app/post-thumb";
import { StatusPill } from "@/components/app/status-pill";
import { buttonVariants } from "@/components/ui/button";
import { formatWib } from "@/lib/broadcast-flow";
import { hasFeature } from "@/lib/entitlements";
import { makeT } from "@/lib/i18n/core";
import { getLang } from "@/lib/i18n/server";
import { listPosts } from "@/lib/post-server";
import { POST_STATE, postState, type PostState, type PosterDesign } from "@/lib/posting";
import { requirePageAbility } from "@/lib/session";
import { cn } from "@/lib/utils";

const PAGE = 12;

const FILTERS: { value: PostState | ""; label: string }[] = [
  { value: "", label: "Semua" },
  { value: "draft", label: "Draft" },
  { value: "scheduled", label: "Terjadwal" },
  { value: "published", label: "Terbit" },
  { value: "failed", label: "Perlu tindakan" },
];

export default async function PostsPage({ searchParams }: { searchParams: Promise<{ status?: string | string[]; n?: string }> }) {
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
  const status = FILTERS.find((f) => f.value && f.value === sp.status)?.value ?? "";
  const limit = Math.min(1000, Math.max(PAGE, Math.floor(Number(sp.n)) || PAGE));
  const { posts, more } = session.tenantId ? await listPosts(session.tenantId, status || undefined, limit) : { posts: [], more: false };
  const href = (s: string, n?: number) => {
    const q = new URLSearchParams({ ...(s && { status: s }), ...(n && { n: String(n) }) });
    return q.size ? `/posts?${q}` : "/posts";
  };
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
      <nav className="mb-4 flex flex-wrap gap-2" aria-label={t("Filter status")}>
        {FILTERS.map((f) => (
          <Link
            key={f.value}
            href={href(f.value)}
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
      {items.length === 0 ? (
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
              <Link href={`/posts/${p.id}`} className="flex h-full gap-3.5 rounded-[16px] bg-card p-3.5 outline-none transition-shadow hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50">
                <PostThumb src={p.images[0] ?? null} className="aspect-[4/5] w-24" />
                <div className="flex min-w-0 flex-1 flex-col">
                  <StatusPill tone={POST_STATE[p.state].tone} className="self-start">{t(POST_STATE[p.state].label)}</StatusPill>
                  <p className="mt-1.5 truncate text-sm font-semibold">{(p.design as PosterDesign | null)?.headline || p.caption.split("\n")[0] || t("Tanpa judul")}</p>
                  <p className="mt-0.5 line-clamp-2 break-words text-xs text-muted-foreground">{p.caption || t("Belum ada caption")}</p>
                  <div className="mt-auto flex items-center gap-1.5 pt-2 text-[11px] text-muted-foreground">
                    {p.targets.map((x) => (
                      <ChannelBadge key={x.id} type={x.channelType as never} size="sm" />
                    ))}
                    {p.status === "scheduled" && p.scheduledAt && (
                      <span className="ml-auto inline-flex min-w-0 items-center gap-1">
                        <CalendarClock className="size-3 shrink-0" /> <span className="truncate">{formatWib(p.scheduledAt)}</span>
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {more && (
        <Link href={href(status, limit + PAGE)} scroll={false} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mx-auto mt-4 flex w-fit")}>
          {t("Postingan lainnya")}
        </Link>
      )}
    </div>
  );
}
