import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, MessageCircle, Workflow } from "lucide-react";
import { ChannelBadge } from "@/components/app/channel-icon";
import { PageHeader } from "@/components/app/page-header";
import { PostEditor } from "@/components/app/posting/post-editor";
import { PostCard } from "@/components/app/posting/post-card";
import { CancelPost, CopyCaption, DeletePost, DownloadPictures, LiveFacebookActions, PostRefresher, TargetActions } from "@/components/app/posting/post-tools";
import { PostPreview } from "@/components/app/posting/post-preview";
import { SectionCard } from "@/components/app/section-card";
import { StatusPill } from "@/components/app/status-pill";
import { Button, buttonVariants } from "@/components/ui/button";
import { createFlowForPost } from "@/lib/actions";
import { formatWib } from "@/lib/broadcast-flow";
import { hasFeature, requirePageFeature } from "@/lib/entitlements";
import { metaPostingEnabled } from "@/lib/facebook";
import { makeT } from "@/lib/i18n/core";
import { getLang } from "@/lib/i18n/server";
import { getPost } from "@/lib/meta-posts";
import { getPostRow, listPosts, pictureTokens, postAccounts, productPhotos } from "@/lib/post-server";
import { POST_STATE, fullCaption, postState, type PosterDesign, type PostState } from "@/lib/posting";
import { can } from "@/lib/rbac";
import { requirePageAbility } from "@/lib/session";
import { getWebSettingsByTenant } from "@/lib/web-settings-server";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requirePageAbility("broadcast.manage");
  await requirePageFeature(session, "/posts", "posts");
  const { id } = await params;
  const tenantId = session.tenantId;
  if (!tenantId || (id !== "new" && !UUID.test(id))) notFound();
  const t = makeT(await getLang());
  const [post, accounts, products, ws, recent, tokens] = await Promise.all([
    id === "new" ? null : getPostRow(tenantId, id),
    postAccounts(tenantId),
    productPhotos(tenantId),
    getWebSettingsByTenant(tenantId),
    id === "new" ? listPosts(tenantId, 6) : null,
    pictureTokens(),
  ]);
  if (id !== "new" && !post) notFound();
  const posting = metaPostingEnabled(tenantId);
  const brand = { name: ws.siteName, logoUrl: ws.logoUrl };
  const state = post ? postState(post.status, post.targets) : "draft";
  const due = !!post?.scheduledAt && new Date(post.scheduledAt) <= new Date();
  const editable = !post || state === "draft" || (state === "scheduled" && !due && post.targets.every((x) => x.status === "pending"));

  const caption = post ? fullCaption(post.caption, post.hashtags) : "";
  const tools = post && (
    <>
      {caption && <CopyCaption text={caption} />}
      {post.images.length > 0 && <DownloadPictures urls={post.images} />}
      {state !== "publishing" && <DeletePost id={post.id} live={post.targets.some((x) => x.status === "published")} />}
    </>
  );

  if (editable) {
    return (
      <div className="p-6">
        <PageHeader
          title={post ? "Edit Postingan" : "Buat Postingan"}
          description={post?.status === "scheduled" ? t("Terjadwal {when}.", { when: formatWib(post.scheduledAt!) }) : t(posting ? "Tidak ada yang terbit sebelum Anda menekan tombol posting atau jadwalkan." : "AI membuat gambar dan caption. Unduh gambarnya, salin captionnya, lalu posting sendiri.")}
          actions={tools}
        />
        <PostEditor
          // Not updatedAt: the editor saves AI results itself and must keep what is being typed.
          key={post?.id ?? "new"}
          initial={
            post && {
              id: post.id,
              prompt: post.prompt,
              caption: post.caption,
              hashtags: post.hashtags,
              design: post.design as PosterDesign | null,
              photos: post.photos,
              channelIds: post.targets.map((x) => x.channelId),
              scheduledAt: post.scheduledAt && new Date(post.scheduledAt).toISOString(),
            }
          }
          scheduled={post?.status === "scheduled"}
          accounts={accounts.map((a) => ({ id: a.id, name: a.name, type: a.type, connected: a.status === "connected" }))}
          products={products.filter((p) => p.photo.startsWith(`/uploads/${tenantId}/`))}
          brand={brand}
          color={/^#[0-9a-f]{6}$/i.test(ws.themeColor) ? ws.themeColor.toLowerCase() : "#0f52ba"}
          canPublish={posting}
          pictureTokens={tokens}
        >
          {recent && recent.posts.length > 0 && (
            <SectionCard
              title="Riwayat"
              description="Hasil AI tersimpan otomatis di sini."
              action={<Link href="/posts" className={buttonVariants({ variant: "outline", size: "sm" })}>{t("Lihat semua")}</Link>}
            >
              <ul className="grid gap-3 xl:grid-cols-2 [&_li>div]:border [&_li>div]:border-border">
                {recent.posts.map((p) => (
                  <li key={p.id} className="min-w-0">
                    <PostCard post={p} posting={posting} t={t} />
                  </li>
                ))}
              </ul>
            </SectionCard>
          )}
        </PostEditor>
      </div>
    );
  }

  const canFlow = can(session, "flow.manage") && (await hasFeature(session, "automation"));
  const nameOf = (type: string) => post!.targets.find((x) => x.channelType === type)?.channelName;
  // Facebook's own text: an edit there may differ from what was sent.
  const onFacebook = posting ? post!.targets.filter((x) => x.channelType === "facebook" && x.status === "published" && x.providerPostId) : [];
  const liveText = new Map(await Promise.all(onFacebook.map(async (x) => [x.id, (await getPost(tenantId, x.channelId, x.providerPostId!))?.caption ?? caption] as const)));
  const waiting = state === "publishing" || post!.targets.some((x) => x.status === "pending");
  return (
    <div className="p-6">
      {waiting && <PostRefresher />}
      <PageHeader title="Postingan" description={post!.scheduledAt && t("Waktu posting: {when}", { when: formatWib(post!.scheduledAt) })} actions={tools} />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <SectionCard
          title="Hasil per akun"
          action={post!.targets.every((x) => x.status === "pending") && <CancelPost id={post!.id} />}
        >
          <ul className="divide-y divide-border">
            {post!.targets.map((x) => {
              const s = POST_STATE[(x.status === "pending" ? "scheduled" : x.status) as PostState];
              return (
                <li key={x.id} className="space-y-2.5 py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <ChannelBadge type={x.channelType as never} size="sm" />
                    <span className="min-w-0 truncate text-sm font-medium">{x.channelName}</span>
                    <StatusPill tone={s.tone}>{x.status === "pending" ? t("Menunggu dikirim") : t(s.label)}</StatusPill>
                  </div>
                  {x.error && <p className="text-sm text-muted-foreground">{t(x.error)}</p>}
                  {(x.status === "failed" || x.status === "unknown") && <TargetActions id={x.id} unknown={x.status === "unknown"} />}
                  {x.status === "published" && (
                    <div className="flex flex-wrap gap-2">
                      {x.permalink && (
                        <a href={x.permalink} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", size: "sm" })}>
                          <ExternalLink className="size-3.5" /> {t("Lihat postingan")}
                        </a>
                      )}
                      {x.providerPostId && (
                        <>
                          <Link href={`/comments?post=${encodeURIComponent(x.providerPostId)}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                            <MessageCircle className="size-3.5" /> {t("Lihat komentar")}
                          </Link>
                          {canFlow && (
                            <form action={createFlowForPost.bind(null, x.channelId, x.providerPostId)}>
                              <Button type="submit" variant="outline" size="sm">
                                <Workflow className="size-3.5" /> {t("Buat flow untuk postingan ini")}
                              </Button>
                            </form>
                          )}
                        </>
                      )}
                      {liveText.has(x.id) && <LiveFacebookActions id={x.id} text={liveText.get(x.id)!} />}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </SectionCard>
        <PostPreview design={null} photos={post!.images} caption={post!.caption} hashtags={post!.hashtags} brand={brand} names={{ facebook: nameOf("facebook"), instagram: nameOf("instagram") }} />
      </div>
    </div>
  );
}
