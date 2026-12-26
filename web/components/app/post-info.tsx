import { Suspense } from "react";
import { ExternalLink } from "lucide-react";
import { PostThumb } from "@/components/app/post-thumb";
import { Skeleton } from "@/components/ui/skeleton";
import { dayLabel } from "@/lib/format";
import { getLang } from "@/lib/i18n/server";
import { makeT } from "@/lib/i18n/core";
import { getPost } from "@/lib/meta-posts";

type Props = {
  tenantId: string;
  channelId: string;
  channelType: string;
  postId: string;
  showLink?: boolean; // off when the whole block is already a link
  children?: React.ReactNode; // small line under the caption
};

// Picture, caption and date of a Facebook/Instagram post. Read from Meta while the rest
// of the page is already on screen.
export function PostInfo(props: Props) {
  return (
    <Suspense
      fallback={
        <div className="flex gap-2.5">
          <Skeleton className="size-12 shrink-0 rounded-lg" />
          <div className="flex-1 space-y-1.5 py-1">
            <Skeleton className="h-3 w-4/5" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      }
    >
      <Loaded {...props} />
    </Suspense>
  );
}

async function Loaded({ tenantId, channelId, channelType, postId, showLink, children }: Props) {
  const [post, lang] = await Promise.all([getPost(tenantId, channelId, postId), getLang()]);
  const t = makeT(lang);
  // Facebook opens a post by its id; Instagram only by the link Meta gives.
  const link = post?.link ?? (channelType === "facebook" ? `https://www.facebook.com/${encodeURIComponent(postId)}` : null);
  return (
    <div className="flex min-w-0 gap-2.5">
      <PostThumb src={post?.image ?? null} className="size-12" />
      <div className="min-w-0 flex-1 text-xs">
        <p className="line-clamp-2 break-words text-[13px] font-medium leading-snug">
          {post ? post.caption || t("Postingan tanpa teks") : t("Detail postingan tidak tersedia")}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-muted-foreground">
          {post?.createdAt && <span>{dayLabel(post.createdAt, lang)}</span>}
          {showLink && link && (
            <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 font-medium text-[#027eb5] hover:underline dark:text-[#53bdeb]">
              {t("Lihat postingan")} <ExternalLink className="size-3" />
            </a>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}
