import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { ChannelBadge } from "@/components/app/channel-icon";
import { PostThumb } from "@/components/app/post-thumb";
import { DownloadPictures } from "@/components/app/posting/post-tools";
import { StatusPill } from "@/components/app/status-pill";
import { formatWib } from "@/lib/broadcast-flow";
import type { makeT } from "@/lib/i18n/core";
import type { listPosts } from "@/lib/post-server";
import { POST_STATE, postState, type PosterDesign } from "@/lib/posting";

/** One made post: open it, or download its picture. Status and accounts only matter once posting is on. */
export function PostCard({ post: p, posting, t }: { post: Awaited<ReturnType<typeof listPosts>>["posts"][number]; posting: boolean; t: ReturnType<typeof makeT> }) {
  const state = POST_STATE[postState(p.status, p.targets)];
  const title = (p.design as PosterDesign | null)?.headline || p.caption.split("\n")[0] || t("Tanpa judul");
  return (
    <div className="relative flex h-full gap-3.5 rounded-[16px] bg-card p-3.5 transition-shadow hover:shadow-md">
      <PostThumb src={p.images[0] ?? null} className="aspect-[4/5] w-24" />
      <div className="flex min-w-0 flex-1 flex-col">
        {(posting || p.images.length > 1) && (
          <div className="mb-1.5 flex flex-wrap gap-1.5">
            {posting && <StatusPill tone={state.tone}>{t(state.label)}</StatusPill>}
            {p.images.length > 1 && <StatusPill tone="blue">{t("Carousel · {n} gambar", { n: p.images.length })}</StatusPill>}
          </div>
        )}
        <Link href={`/posts/${p.id}`} className="truncate text-sm font-semibold outline-none after:absolute after:inset-0 after:rounded-[16px] focus-visible:after:ring-3 focus-visible:after:ring-ring/50">
          {title}
        </Link>
        <p className="mt-0.5 line-clamp-2 break-words text-xs text-muted-foreground">{p.caption || t("Belum ada caption")}</p>
        <div className="mt-auto flex items-center gap-1.5 pt-2 text-[11px] text-muted-foreground">
          {posting && p.targets.map((x) => <ChannelBadge key={x.id} type={x.channelType as never} size="sm" />)}
          {posting && p.status === "scheduled" && p.scheduledAt ? (
            <span className="inline-flex min-w-0 items-center gap-1">
              <CalendarClock className="size-3 shrink-0" /> <span className="truncate">{formatWib(p.scheduledAt)}</span>
            </span>
          ) : (
            !posting && <span className="truncate">{formatWib(p.createdAt)}</span>
          )}
          {p.images[0] && (
            <DownloadPictures urls={p.images} title={title} />
          )}
        </div>
      </div>
    </div>
  );
}
