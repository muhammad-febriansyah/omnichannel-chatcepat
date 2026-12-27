import "server-only";
import { and, desc, eq, gt, inArray } from "drizzle-orm";
import { db } from "./db";
import { loadAiRemaining } from "./ai-balance";
import { countPendingComments } from "./comments";
import { channels, conversations } from "./db/schema";
import { sessionEntitlements } from "./entitlements";
import { countWaitingChats } from "./queries";
import { can, canViewAllConversations } from "./rbac";
import type { Session } from "./session";

export type Notifications = {
  plan: { expired: boolean; trial: boolean; daysLeft: number } | null;
  tokens: { level: "empty" | "low"; remaining: number } | null;
  channels: { id: string; name: string; status: string }[];
  messages: { id: string; name: string | null; channelType: string | null; preview: string | null; unread: number; at: string | null }[];
  unanswered: { inbox: number; comments: number }; // menu badges
};

// What needs attention right now. Nothing is stored: an item disappears by itself once
// the chat is opened, the channel is connected again, or the plan is renewed.
export async function getNotifications(session: Session): Promise<Notifications> {
  if (!session.tenantId) return { plan: null, tokens: null, channels: [], messages: [], unanswered: { inbox: 0, comments: 0 } };
  const daysLeft = session.planExpiresAt
    ? Math.ceil((new Date(session.planExpiresAt).getTime() - session.evaluatedAt) / 86_400_000)
    : Infinity;
  const tenantId = session.tenantId;
  const [unread, broken, ai, inbox, comments] = await Promise.all([
    db.query.conversations.findMany({
      where: and(
        eq(conversations.tenantId, session.tenantId),
        gt(conversations.unreadCount, 0),
        inArray(conversations.status, ["open", "pending"]),
        canViewAllConversations(session) ? undefined : eq(conversations.assignedAgentId, session.id),
      ),
      columns: { id: true, unreadCount: true, lastMessagePreview: true, lastMessageAt: true },
      with: { contact: { columns: { name: true, phone: true } }, channel: { columns: { type: true } } },
      orderBy: [desc(conversations.lastMessageAt)],
      limit: 100, // the bell counts these rows and shows 99+ past 99
    }),
    can(session, "channel.view")
      ? db.query.channels.findMany({
          where: and(eq(channels.tenantId, session.tenantId), inArray(channels.status, ["disconnected", "banned"])),
          columns: { id: true, name: true, status: true },
          limit: 20,
        })
      : [],
    can(session, "billing.tenant")
      ? sessionEntitlements(session).then((e) => loadAiRemaining(tenantId, e.aiTokensMonthly))
      : null,
    countWaitingChats(session),
    countPendingComments(session),
  ]);
  return {
    plan: can(session, "billing.tenant") && (session.planExpired || daysLeft <= 7)
      ? { expired: session.planExpired, trial: session.planTrial, daysLeft }
      : null,
    tokens: ai?.level ? { level: ai.level, remaining: ai.remaining } : null,
    channels: broken,
    messages: unread.map((c) => ({
      id: c.id,
      name: c.contact?.name ?? c.contact?.phone ?? null,
      channelType: c.channel?.type ?? null,
      preview: c.lastMessagePreview,
      unread: c.unreadCount,
      at: c.lastMessageAt ? new Date(c.lastMessageAt).toISOString() : null,
    })),
    unanswered: { inbox, comments },
  };
}
