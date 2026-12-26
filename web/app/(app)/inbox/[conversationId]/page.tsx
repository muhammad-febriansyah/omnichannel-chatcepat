import { and, eq, ne } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Phone,
  Tag,
  Clock,
  AlertTriangle,
  ArrowLeft,
  Bot,
  MessageSquare,
  Check,
  CheckCheck,
  CircleAlert,
  PanelRight,
  MessageCircle,
  Send,
} from "lucide-react";
import { Message, MessageContent, MessageGroup } from "@/components/ui/message";
import { ChatScroll } from "@/components/app/chat-scroll";
import { MessageMedia } from "@/components/app/message-media";
import { ChannelBadge } from "@/components/app/channel-icon";
import { Composer } from "@/components/app/composer";
import { MarkRead } from "@/components/app/mark-read";
import { ConversationActions } from "@/components/app/conversation-actions";
import { getConversation, getThread } from "@/lib/queries";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { hasFeature } from "@/lib/entitlements";
import { requireSession } from "@/lib/session";
import { can } from "@/lib/rbac";
import { CHANNEL_META, ChannelType, clock, dayKey, dayLabel, initials, statusLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getLang } from "@/lib/i18n/server";
import { makeT, type TFn } from "@/lib/i18n/core";
import { CommentReplyActions } from "@/components/app/comment-reply";
import { PostInfo } from "@/components/app/post-info";
import { COMMENT_PREFIX } from "@/lib/comments";

// Sisa service window (24 jam WA official sejak pesan masuk terakhir).
function serviceWindow(expiresAt: string | null, t: TFn): { expired: boolean; text: string } {
  if (!expiresAt) return { expired: true, text: t("Lewat 24 jam · perlu template") };
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (ms <= 0) return { expired: true, text: t("Lewat 24 jam · perlu template") };
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return { expired: false, text: t("Window {h}j {m}m", { h, m }) };
}

type CommentRef = { commentId: string; postId: string | null };

// A Facebook/Instagram comment in the thread. New comments carry their ids in media;
// older ones only the body label (comment id = provider message id).
function commentOf(m: { direction: string; body: string | null; media: unknown; providerMessageId?: string | null }): CommentRef | null {
  if (m.direction !== "inbound") return null;
  const c = (m.media as { comment?: { comment_id?: string; post_id?: string } } | null)?.comment;
  if (c?.comment_id) return { commentId: c.comment_id, postId: c.post_id ?? null };
  if (m.body?.startsWith(COMMENT_PREFIX) && m.providerMessageId) return { commentId: m.providerMessageId, postId: null };
  return null;
}

// Messenger/Instagram DM window (24 h since the contact's last DM) is closed.
function windowClosed(expiresAt: string | null): boolean {
  return !expiresAt || new Date(expiresAt).getTime() <= Date.now();
}

function commentReplyOf(m: { direction: string; media: unknown }): { commentId: string; mode: "public" | "private" } | null {
  if (m.direction !== "outbound") return null;
  const r = (m.media as { comment_reply?: { comment_id?: string; mode?: string } } | null)?.comment_reply;
  return r?.comment_id ? { commentId: r.comment_id, mode: r.mode === "private" ? "private" : "public" } : null;
}

// Indikator status kirim pesan keluar (queued→sent→delivered→read, atau failed).
function MessageStatus({ status, t }: { status: string; t: TFn }) {
  if (status === "failed")
    return (
      <span className="inline-flex items-center gap-0.5 text-danger">
        <CircleAlert className="size-3" /> {t("Gagal")}
      </span>
    );
  if (status === "read") return <CheckCheck className="size-3.5 text-[#53bdeb]" />;
  if (status === "delivered") return <CheckCheck className="size-3.5 text-[#667781]" />;
  if (status === "sent") return <Check className="size-3.5 text-[#667781]" />;
  return <Clock className="size-3 text-[#667781]" />; // queued
}

export default async function ThreadPage({
  params,
  searchParams,
}: {
  params: Promise<{ conversationId: string }>;
  searchParams: Promise<{ profil?: string }>;
}) {
  const { conversationId } = await params;
  const showProfile = (await searchParams).profil === "1";
  const session = await requireSession();
  const lang = await getLang();
  const t = makeT(lang);
  const conv = await getConversation(session, conversationId);
  if (!conv) notFound();
  const thread = await getThread(session, conversationId);
  const channelType = (conv.channel?.type ?? "wa_official") as ChannelType;
  const meta = CHANNEL_META[channelType];
  const name = conv.contact?.name ?? conv.contact?.phone ?? t("Tanpa Nama");

  const showComments = await hasFeature(session, "comments");
  const canAssign = can(session, "conversation.assign");
  let agents: { id: string; name: string }[] = [];
  if (canAssign && session.tenantId) {
    try {
      const rows = await db.query.users.findMany({
        where: and(eq(users.tenantId, session.tenantId), eq(users.status, "active"), ne(users.role, "admin")),
        columns: { id: true, name: true },
        limit: 100,
      });
      agents = rows.map((u) => ({ id: u.id, name: u.name }));
    } catch {
      /* abaikan */
    }
  }

  const sw = channelType === "wa_official" ? serviceWindow(conv.serviceWindowExpiresAt, t) : null;
  const isMetaSocial = channelType === "facebook" || channelType === "instagram";
  // Comments answered with the one allowed private DM (by an agent or the bot). A DM
  // Meta refused doesn't count, so the agent can try again.
  const dmSent = new Set(
    thread
      .filter((m) => m.status !== "failed")
      .map((m) => commentReplyOf(m))
      .filter((r) => r?.mode === "private")
      .map((r) => r!.commentId),
  );
  const hasComments = isMetaSocial && thread.some((m) => commentOf(m));
  const metaWindowClosed = isMetaSocial && windowClosed(conv.serviceWindowExpiresAt);

  // Kelompokkan pesan per hari (WIB) untuk pemisah tanggal.
  type Msg = (typeof thread)[number];
  const groups: { day: string; label: string; items: Msg[] }[] = [];
  for (const m of thread) {
    const k = dayKey(m.createdAt);
    const last = groups[groups.length - 1];
    if (last && last.day === k) last.items.push(m);
    else groups.push({ day: k, label: dayLabel(m.createdAt, lang), items: [m] });
  }

  return (
    <div className="flex h-full">
      {/* A platform admin looking into a tenant must not clear the tenant's unread chats. */}
      {!session.impersonating && <MarkRead conversationId={conversationId} unread={conv.unreadCount} />}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* header: identitas kontak */}
        <div className="@container flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-card px-4 py-2 sm:px-5">
          <Link
            href="/inbox"
            aria-label={t("Kembali ke daftar")}
            className="-ml-1 grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
          >
            <ArrowLeft className="size-5" />
          </Link>
          <div className="relative shrink-0">
            <div
              className="flex size-9 items-center justify-center rounded-full text-xs font-semibold text-white"
              style={{ background: meta?.color ?? "#94a3b8" }}
            >
              {initials(name)}
            </div>
            <ChannelBadge type={channelType} size="sm" className="absolute -bottom-0.5 -right-0.5 ring-2 ring-card" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-semibold">{name}</h1>
              {sw && (
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                    sw.expired ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700",
                  )}
                  title={t("Service window WhatsApp 24 jam")}
                >
                  {sw.expired ? <AlertTriangle className="size-3" /> : <Clock className="size-3" />}
                  {sw.text}
                </span>
              )}
            </div>
            <div className="truncate text-xs text-muted-foreground">
              {conv.channel?.name ? `${conv.channel.name} · ` : ""}
              {meta?.label} · {t(statusLabel(conv.status))}
              {conv.handler === "agent" && ` · ${t("ditangani agen")}`}
            </div>
          </div>
          <div className="order-last w-full @xl:order-none @xl:w-auto">
            <ConversationActions
              conversationId={conversationId}
              status={conv.status}
              handler={conv.handler}
              canAssign={canAssign}
              agents={agents}
            />
          </div>
          <Link
            href={showProfile ? `/inbox/${conversationId}` : `/inbox/${conversationId}?profil=1`}
            scroll={false}
            aria-pressed={showProfile}
            title={showProfile ? t("Sembunyikan profil kontak") : t("Lihat profil kontak")}
            className={cn(
              "hidden size-9 place-items-center rounded-lg transition-colors lg:grid",
              showProfile ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <PanelRight className="size-[18px]" />
          </Link>
        </div>

        {/* messages — WhatsApp-style wallpaper + shadcn Message components */}
        <ChatScroll count={thread.length} className="wa-wallpaper px-4 py-4 sm:px-[6%]">
          {thread.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-sm text-[#667781]">
              <MessageSquare className="size-8 opacity-40" />
              {t("Belum ada pesan")}
            </div>
          ) : (
            groups.map((g) => (
              <MessageGroup key={g.day} className="gap-1">
                <div className="pointer-events-none sticky top-0 z-10 flex justify-center py-2">
                  <span className="rounded-lg bg-white px-3 py-1 text-[11.5px] font-medium text-[#54656f] shadow-sm dark:bg-[#182229] dark:text-[#8696a0]">
                    {g.label}
                  </span>
                </div>
                {g.items.map((m, i) => {
                  const out = m.direction === "outbound";
                  const prev = g.items[i - 1];
                  const firstOfRun = !prev || prev.direction !== m.direction;
                  const comment = isMetaSocial ? commentOf(m) : null;
                  const commentReply = commentReplyOf(m);
                  const body = comment && m.body?.startsWith(COMMENT_PREFIX) ? m.body.slice(COMMENT_PREFIX.length) : m.body;
                  return (
                    <Message key={m.id} align={out ? "end" : "start"} className={cn(firstOfRun && i > 0 && "mt-2")}>
                      <MessageContent className="max-w-[85%] sm:max-w-[70%] lg:max-w-[62%]">
                        <div
                          className={cn(
                            "relative w-fit rounded-lg px-2.5 pb-1.5 pt-1.5 text-[14.2px] leading-[19px] text-[#111b21] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] dark:text-[#e9edef]",
                            out ? "bg-[#d9fdd3] dark:bg-[#005c4b]" : "bg-white dark:bg-[#202c33]",
                            firstOfRun && (out ? "rounded-tr-none" : "rounded-tl-none"),
                          )}
                        >
                          {m.sender === "bot" && (
                            <div className="mb-0.5 flex items-center gap-1 text-[11.5px] font-semibold text-[#027eb5] dark:text-[#53bdeb]">
                              <Bot className="size-3.5" /> {t("Bot otomatis")}
                            </div>
                          )}
                          {comment && (
                            <div className="mb-0.5 flex items-center gap-1 text-[11.5px] font-semibold text-[#e1306c]">
                              <MessageCircle className="size-3.5" /> {t("Komentar di postingan")}
                            </div>
                          )}
                          {comment?.postId && conv.channel && (
                            <div className="mb-1 w-64 max-w-full rounded-lg bg-black/5 p-2 dark:bg-white/5">
                              <PostInfo tenantId={conv.tenantId} channelId={conv.channel.id} channelType={channelType} postId={comment.postId} showLink>
                                {showComments && (
                                  <Link href={`/comments?post=${encodeURIComponent(comment.postId)}`} className="font-medium text-[#027eb5] hover:underline dark:text-[#53bdeb]">
                                    {t("Semua komentar")}
                                  </Link>
                                )}
                              </PostInfo>
                            </div>
                          )}
                          {commentReply && (
                            <div className="mb-0.5 flex items-center gap-1 text-[11.5px] font-semibold text-[#06cf9c]">
                              {commentReply.mode === "public" ? <MessageCircle className="size-3.5" /> : <Send className="size-3.5" />}
                              {commentReply.mode === "public" ? t("Balasan publik di komentar") : t("DM untuk komentar")}
                            </div>
                          )}
                          {m.sender === "agent" && out && !commentReply && (
                            <div className="mb-0.5 text-[11.5px] font-semibold text-[#06cf9c]">{t("Agen")}</div>
                          )}
                          <MessageMedia media={m.media as Record<string, unknown> | null} outbound={out} />
                          {body && <span className="whitespace-pre-wrap break-words">{body}</span>}
                          {/* spacer keeps the last line clear of the time stamp */}
                          <span className="inline-block w-[64px]" aria-hidden />
                          <span className="absolute bottom-1 right-2 flex items-center gap-1 text-[11px] tabular-nums text-[#667781] dark:text-[#8696a0]">
                            {clock(m.createdAt)}
                            {out && <MessageStatus status={m.status} t={t} />}
                          </span>
                        </div>
                        {comment && (
                          <CommentReplyActions conversationId={conversationId} messageId={m.id} dmSent={dmSent.has(comment.commentId)} />
                        )}
                      </MessageContent>
                    </Message>
                  );
                })}
              </MessageGroup>
            ))
          )}
        </ChatScroll>

        <Composer
          conversationId={conversationId}
          blockedReason={
            channelType === "wa_official" && sw?.expired
              ? t("WhatsApp resmi: window 24 jam habis, balasan teks bebas akan ditolak.")
              : hasComments && metaWindowClosed
                ? t("Kontak ini baru berkomentar, belum mengirim DM. Balas lewat tombol Balas komentar / Balas via DM di bawah komentarnya.")
                : undefined
          }
        />
      </div>

      {/* contact panel */}
      {showProfile && (
      <aside className="hidden w-72 shrink-0 flex-col border-l border-border bg-card p-5 lg:flex">
        <div className="flex flex-col items-center text-center">
          <div
            className="flex size-16 items-center justify-center rounded-full text-lg font-semibold text-white"
            style={{ background: meta?.color ?? "#94a3b8" }}
          >
            {initials(name)}
          </div>
          <div className="mt-2 text-sm font-semibold">{name}</div>
          <div className="text-xs text-muted-foreground">{meta?.label}</div>
        </div>

        <div className="mt-5 space-y-3 text-sm">
          {conv.contact?.phone && (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Phone className="size-4" /> {conv.contact.phone}
            </div>
          )}
          {Array.isArray(conv.contact?.tags) && conv.contact.tags.length > 0 && (
            <div className="flex items-start gap-2 text-muted-foreground">
              <Tag className="size-4" />
              <div className="flex flex-wrap gap-1">
                {conv.contact.tags.map((t: string) => (
                  <span key={t} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px]">
                    {t}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>
      )}
    </div>
  );
}
