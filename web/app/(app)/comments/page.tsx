import { and, asc, eq, inArray } from "drizzle-orm";
import Link from "next/link";
import { ArrowLeft, Bot, CornerDownRight, MessageCircle, MessageSquare, Plug, Send, Workflow } from "lucide-react";
import { ActionLink } from "@/components/app/action-link";
import { ChannelBadge } from "@/components/app/channel-icon";
import { CommentReplyActions } from "@/components/app/comment-reply";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { PlanLock } from "@/components/app/plan-lock";
import { PostInfo } from "@/components/app/post-info";
import { RealtimeRefresher } from "@/components/app/realtime-refresher";
import { StatusPill } from "@/components/app/status-pill";
import { UrlSearch } from "@/components/app/url-search";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { createFlowForPost } from "@/lib/actions";
import { getCommentPosts, getPostComments, type CommentFilter, type CommentPost, type CommentRow } from "@/lib/comments";
import { db } from "@/lib/db";
import { channels, flows } from "@/lib/db/schema";
import { allowedFlowNodes, hasFeature } from "@/lib/entitlements";
import { commentFlowFor } from "@/lib/flow-conflicts";
import { findTemplate } from "@/lib/flow-templates";
import { nodeAllowed } from "@/lib/plan-config";
import { initials, timeAgo } from "@/lib/format";
import { makeT, type Lang, type TFn } from "@/lib/i18n/core";
import { getLang } from "@/lib/i18n/server";
import { can } from "@/lib/rbac";
import { realtimeToken } from "@/lib/realtime-token";
import { requirePageAbility, type Session } from "@/lib/session";
import { cn } from "@/lib/utils";

const POSTS = 12;
const COMMENTS = 20;

type Params = { akun?: string; post?: string; belum?: string; q?: string; np?: string; nk?: string };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const amount = (raw: string, step: number) => Math.min(1000, Math.max(step, Math.floor(Number(raw)) || step));

function href(p: Params): string {
  const params = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]);
  return params.size ? `/comments?${params}` : "/comments";
}

export default async function CommentsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requirePageAbility("conversation.view_assigned");
  const lang = await getLang();
  const t = makeT(lang);
  if (!(await hasFeature(session, "comments"))) {
    return <PlanLock title={t("Komentar")} feature={t("Komentar")} needs={["comments"]} description={t("Komentar pelanggan di postingan Facebook dan Instagram, dikelompokkan per postingan.")} />;
  }
  const sp = await searchParams;
  const accounts = session.tenantId
    ? await db.query.channels.findMany({
        where: and(eq(channels.tenantId, session.tenantId), inArray(channels.type, ["facebook", "instagram"])),
        columns: { id: true, name: true, type: true },
        orderBy: [asc(channels.type), asc(channels.name)],
      })
    : [];
  const account = accounts.find((a) => a.id === one(sp.akun))?.id ?? "";
  const q = one(sp.q).trim().slice(0, 100);
  const pending = one(sp.belum) === "1";
  const base: Params = { akun: account, belum: pending ? "1" : "", q };
  const filter: CommentFilter = { channelId: account || undefined, pending, q: q || undefined };

  const header = (
    <PageHeader title="Komentar" description={t("Komentar pelanggan di postingan Facebook dan Instagram, dikelompokkan per postingan.")} />
  );
  if (accounts.length === 0) {
    return (
      <div className="p-6">
        {header}
        <EmptyState
          icon={MessageCircle}
          title={t("Belum ada akun Facebook atau Instagram")}
          description={t("Hubungkan Facebook Page atau Instagram supaya komentar di postingannya masuk ke sini.")}
          action={
            <ActionLink href="/channels/connect">
              <Plug className="size-4" /> {t("Hubungkan Channel")}
            </ActionLink>
          }
        />
      </div>
    );
  }

  const postLimit = amount(one(sp.np), POSTS);
  const list = await getCommentPosts(session, filter, postLimit);
  // Nothing picked: a wide screen opens the newest post, a phone shows the list first.
  const picked = one(sp.post);
  const postId = picked || list.posts[0]?.postId || "";
  // Whole-post numbers: a picked post may be outside the list or hidden by a filter.
  const [selected] = postId ? (await getCommentPosts(session, { postId }, 1)).posts : [];

  const pill = (active: boolean) =>
    cn(
      "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
      active ? "border-brand-blue bg-blue-50 text-brand-blue dark:bg-blue-500/10 dark:text-blue-300" : "border-border bg-card text-muted-foreground hover:text-foreground",
    );

  return (
    <div className="p-6">
      {session.tenantId && <RealtimeRefresher tenantId={session.tenantId} token={realtimeToken(session.tenantId)} />}
      <div className={cn(picked && "hidden lg:block")}>
        {header}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <UrlSearch
            key={`${account}:${pending}`}
            q={q}
            path="/comments"
            keep={{ ...(account && { akun: account }), ...(pending && { belum: "1" }) }}
            placeholder={t("Cari isi komentar atau nama…")}
            label={t("Cari komentar")}
          />
          <Link href={href({ ...base, belum: pending ? "" : "1" })} aria-pressed={pending} className={pill(pending)}>
            {t("Belum dibalas")}
          </Link>
          {accounts.length > 1 && (
            <>
              <span aria-hidden className="mx-1 hidden h-5 w-px bg-border sm:block" />
              <Link href={href({ ...base, akun: "" })} className={pill(!account)}>
                {t("Semua akun")}
              </Link>
              {accounts.map((a) => (
                <Link key={a.id} href={href({ ...base, akun: a.id })} className={pill(a.id === account)}>
                  <ChannelBadge type={a.type} size="sm" /> <span className="max-w-40 truncate">{a.name}</span>
                </Link>
              ))}
            </>
          )}
        </div>
      </div>

      {list.posts.length === 0 && !selected ? (
        <EmptyState
          icon={MessageCircle}
          title={t(q ? "Tidak ada komentar yang cocok" : pending ? "Semua komentar sudah dibalas" : "Belum ada komentar")}
          description={
            q || pending ? undefined : t("Komentar baru di postingan akun yang terhubung muncul di sini. Komentar sebelum akun dihubungkan tidak ikut.")
          }
        />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
          <Card className={cn("gap-0 p-2", picked && "hidden lg:flex")}>
            {list.posts.length === 0 && (
              <p className="p-6 text-center text-sm text-muted-foreground">
                {t(q ? "Tidak ada komentar yang cocok" : "Semua komentar sudah dibalas")}
              </p>
            )}
            {list.posts.map((p) => (
              <Link
                key={`${p.channelId}:${p.postId}`}
                href={href({ ...base, post: p.postId, np: one(sp.np) })}
                scroll={false}
                aria-current={p.postId === postId ? "true" : undefined}
                className={cn(
                  "block rounded-xl p-2.5 outline-none transition-colors hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50",
                  p.postId === postId && "lg:bg-blue-50 lg:dark:bg-blue-500/10",
                )}
              >
                <PostInfo tenantId={session.tenantId!} channelId={p.channelId} channelType={p.channelType} postId={p.postId} />
                <div className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <ChannelBadge type={p.channelType} size="sm" />
                  <span className="min-w-0 flex-1 truncate">{p.channelName}</span>
                  {!pending && <span className="shrink-0">{t("{n} komentar", { n: p.total })}</span>}
                  {p.pending > 0 && <StatusPill tone="amber" className="shrink-0">{t("{n} belum dibalas", { n: p.pending })}</StatusPill>}
                </div>
              </Link>
            ))}
            {list.more && (
              <Link href={href({ ...base, post: picked, np: String(postLimit + POSTS) })} scroll={false} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "mt-1 w-full")}>
                {t("Postingan lainnya")}
              </Link>
            )}
          </Card>

          <div className={cn(!picked && "hidden lg:block")}>
            {picked && (
              <Link href={href(base)} className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground lg:hidden">
                <ArrowLeft className="size-4" /> {t("Semua postingan")}
              </Link>
            )}
            {selected ? (
              <PostPanel session={session} post={selected} filter={filter} base={{ ...base, post: postId, np: one(sp.np) }} limit={amount(one(sp.nk), COMMENTS)} t={t} lang={lang} />
            ) : (
              <EmptyState icon={MessageCircle} title={t("Postingan tidak ditemukan")} description={t("Belum ada komentar yang tercatat untuk postingan ini.")} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

async function PostPanel({ session, post, filter, base, limit, t, lang }: { session: Session; post: CommentPost; filter: CommentFilter; base: Params; limit: number; t: TFn; lang: Lang }) {
  const [{ comments, more }, flow] = await Promise.all([
    getPostComments(session, { pending: filter.pending, q: filter.q, postId: post.postId }, limit),
    flowButton(session, post, t),
  ]);
  return (
    <Card className="gap-0 p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
        <div className="min-w-0 flex-1 basis-64">
          <PostInfo tenantId={session.tenantId!} channelId={post.channelId} channelType={post.channelType} postId={post.postId} showLink>
            <span className="inline-flex items-center gap-1">
              <ChannelBadge type={post.channelType} size="sm" /> {post.channelName}
            </span>
          </PostInfo>
        </div>
        {flow}
      </div>
      {comments.length === 0 ? (
        <p className="px-4 py-14 text-center text-sm text-muted-foreground">
          {t(filter.q ? "Tidak ada komentar yang cocok" : "Semua komentar di postingan ini sudah dibalas")}
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {comments.map((c) => (
            <Comment key={c.id} c={c} t={t} lang={lang} />
          ))}
        </ul>
      )}
      {more && (
        <div className="border-t border-border p-2">
          <Link href={href({ ...base, nk: String(limit + COMMENTS) })} scroll={false} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "w-full")}>
            {t("Komentar sebelumnya")}
          </Link>
        </div>
      )}
    </Card>
  );
}

function Comment({ c, t, lang }: { c: CommentRow; t: TFn; lang: Lang }) {
  const name = c.name ?? t("Tanpa Nama");
  const dmSent = c.replies.some((r) => r.mode === "private" && r.status !== "failed");
  return (
    <li className="flex gap-3 p-4">
      <Avatar className="size-9 shrink-0">
        <AvatarFallback className="text-xs font-semibold">{initials(name)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate text-sm font-semibold">{name}</span>
          <span className="text-xs text-muted-foreground">{timeAgo(c.createdAt, lang)}</span>
          <StatusPill tone={c.replied ? "emerald" : "amber"}>{c.replied ? t("Sudah dibalas") : t("Belum dibalas")}</StatusPill>
          <Link href={`/inbox/${c.conversationId}`} className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-brand-blue hover:underline">
            <MessageSquare className="size-3.5" /> {t("Buka chat")}
          </Link>
        </div>
        {c.nested && <p className="mt-0.5 text-[11px] text-muted-foreground">{t("Membalas komentar lain")}</p>}
        <p className="mt-1 whitespace-pre-wrap break-words text-sm">{c.body}</p>
        {c.replies.map((r) => (
          <div key={r.id} className="mt-2 flex gap-2 rounded-xl bg-muted/60 px-3 py-2 text-sm">
            <CornerDownRight className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-x-1.5 text-[11px] font-medium text-muted-foreground">
                {r.mode === "private" ? <Send className="size-3" /> : <MessageCircle className="size-3" />}
                {r.mode === "private" ? t("DM untuk komentar") : t("Balasan publik di komentar")}
                <span aria-hidden>·</span>
                {r.sender === "bot" ? (
                  <span className="inline-flex items-center gap-1">
                    <Bot className="size-3" /> {t("Bot otomatis")}
                  </span>
                ) : (
                  t("Agen")
                )}
                <span aria-hidden>·</span> {timeAgo(r.createdAt, lang)}
                {r.status === "failed" && <StatusPill tone="red">{t("Gagal terkirim")}</StatusPill>}
              </p>
              <p className="mt-0.5 whitespace-pre-wrap break-words">{r.body}</p>
            </div>
          </div>
        ))}
        <CommentReplyActions conversationId={c.conversationId} messageId={c.id} dmSent={dmSent} />
      </div>
    </li>
  );
}

// The flow already answering this post, else a button that starts one for it.
async function flowButton(session: Session, post: CommentPost, t: TFn): Promise<React.ReactNode> {
  if (!can(session, "flow.manage") || !(await hasFeature(session, "automation"))) return null;
  const active = await db.query.flows.findMany({
    where: and(eq(flows.tenantId, session.tenantId!), eq(flows.status, "active")),
    columns: { id: true, name: true, trigger: true, definition: true },
  });
  const flow = commentFlowFor(active, post.channelId, post.postId);
  if (flow) {
    return (
      <Link href={`/flows/${flow.id}`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "max-w-full")}>
        <Workflow className="size-3.5" /> <span className="truncate">{t("Flow aktif: {name}", { name: flow.name })}</span>
      </Link>
    );
  }
  const allowed = await allowedFlowNodes(session);
  if (!findTemplate("comment-per-post")!.build().nodes.every((n) => nodeAllowed(allowed, n.type))) return null;
  return (
    <form action={createFlowForPost.bind(null, post.channelId, post.postId)}>
      <Button type="submit" size="sm">
        <Workflow className="size-3.5" /> {t("Buat flow untuk postingan ini")}
      </Button>
    </form>
  );
}
