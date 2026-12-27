import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "./db";
import { conversations, messages } from "./db/schema";
import { canViewAllConversations } from "./rbac";
import type { Session } from "./session";

// Inbox list — eager contact + channel (zero N+1). Scope agent → assigned saja (03).
export async function getConversations(session: Session) {
  if (!session.tenantId) return [];
  const filters = [eq(conversations.tenantId, session.tenantId)];
  if (!canViewAllConversations(session)) {
    filters.push(eq(conversations.assignedAgentId, session.id));
  }
  try {
    return await db.query.conversations.findMany({
      where: and(...filters),
      with: {
        contact: { columns: { id: true, name: true, phone: true } },
        channel: { columns: { id: true, type: true, name: true } },
      },
      orderBy: [desc(conversations.lastMessageAt)],
      limit: 300, // enough for per-account filtering in the list
    });
  } catch {
    return [];
  }
}

// Chats nobody on the team opened yet, or whose last customer message has no answer yet, for the
// menu badge and the dashboard card (both show 99+ past 99, so counting stops at 100). Once a chat
// is handed to a person only a person's reply counts; broadcasts (sender system) never do.
export async function countWaitingChats(session: Session, channelType?: string | null): Promise<number> {
  if (!session.tenantId) return 0;
  const mine = canViewAllConversations(session) ? sql`` : sql`AND cv.assigned_agent_id = ${session.id}`;
  const onType = channelType
    ? sql`AND cv.channel_id IN (SELECT ch.id FROM channels ch WHERE ch.tenant_id = ${session.tenantId} AND ch.type::text = ${channelType})`
    : sql``;
  const [row] = (await db.execute(sql`
    SELECT count(*)::int AS n FROM (
      SELECT 1
      FROM conversations cv
      LEFT JOIN LATERAL (
        SELECT m.created_at FROM messages m
        WHERE m.conversation_id = cv.id AND m.direction = 'inbound' AND (m.media ? 'comment') IS NOT TRUE
        ORDER BY m.created_at DESC LIMIT 1
      ) asked ON true
      WHERE cv.tenant_id = ${session.tenantId} AND cv.status <> 'resolved' ${mine} ${onType}
        AND (cv.unread_count > 0 OR asked.created_at IS NOT NULL AND NOT EXISTS (
          SELECT 1 FROM messages a
          WHERE a.conversation_id = cv.id AND a.created_at > asked.created_at
            AND a.direction = 'outbound' AND a.status <> 'failed' AND (a.media ? 'comment_reply') IS NOT TRUE
            AND (a.sender = 'agent' OR (a.sender = 'bot' AND cv.handler <> 'agent'))
        ))
      LIMIT 100
    ) x`)) as unknown as { n: number }[];
  return row.n;
}

export async function getConversation(session: Session, conversationId: string) {
  if (!session.tenantId) return null;
  // Scope agent → hanya percakapan yang di-assign (03). Konsisten dgn getConversations.
  const filters = [
    eq(conversations.id, conversationId),
    eq(conversations.tenantId, session.tenantId),
  ];
  if (!canViewAllConversations(session)) {
    filters.push(eq(conversations.assignedAgentId, session.id));
  }
  try {
    return await db.query.conversations.findFirst({
      where: and(...filters),
      with: {
        contact: true,
        channel: { columns: { id: true, type: true, name: true } },
      },
    });
  } catch {
    return null;
  }
}

export async function getThread(session: Session, conversationId: string) {
  if (!session.tenantId) return [];
  // Pastikan percakapan boleh diakses (tenant + assignment utk agent) sebelum baca pesan.
  const conv = await getConversation(session, conversationId);
  if (!conv) return [];
  try {
    // 200 pesan TERBARU, ditampilkan dari lama ke baru.
    const latest = await db.query.messages.findMany({
      where: and(
        eq(messages.conversationId, conversationId),
        eq(messages.tenantId, session.tenantId),
      ),
      orderBy: [desc(messages.createdAt)],
      limit: 200,
    });
    return latest.reverse();
  } catch {
    return [];
  }
}
