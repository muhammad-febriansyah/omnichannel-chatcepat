import "server-only";
// Facebook/Instagram comments grouped by post, for the Komentar page. Comments are
// ordinary messages tagged media.comment; their answers are tagged media.comment_reply.
import { sql, type SQL } from "drizzle-orm";
import { db } from "./db";
import { canViewAllConversations } from "./rbac";
import type { Session } from "./session";

export const COMMENT_PREFIX = "💬 Komentar: ";

export type CommentFilter = { channelId?: string; postId?: string; pending?: boolean; q?: string };

export type CommentPost = {
  postId: string;
  channelId: string;
  channelName: string;
  channelType: "facebook" | "instagram";
  total: number;
  pending: number;
  lastAt: string;
};

export type CommentReply = { id: string; body: string; sender: string; mode: "public" | "private"; status: string; createdAt: string };

export type CommentRow = {
  id: string;
  commentId: string;
  conversationId: string;
  name: string | null;
  body: string;
  nested: boolean; // answers another comment, not the post itself
  replied: boolean;
  createdAt: string;
  replies: CommentReply[];
};

const rows = async <T>(q: SQL) => (await db.execute(q)) as unknown as T[];

// Comments this user may see. A reply Meta refused doesn't count as an answer.
function visible(session: Session, f: CommentFilter): SQL {
  const where = [
    sql`m.tenant_id = ${session.tenantId}`,
    sql`m.media ? 'comment'`,
    sql`m.direction = 'inbound'`,
    sql`m.media -> 'comment' ->> 'post_id' IS NOT NULL`,
  ];
  if (!canViewAllConversations(session)) where.push(sql`cv.assigned_agent_id = ${session.id}`);
  if (f.channelId) where.push(sql`m.channel_id = ${f.channelId}`);
  if (f.postId) where.push(sql`m.media -> 'comment' ->> 'post_id' = ${f.postId}`);
  if (f.pending) where.push(sql`r.comment_id IS NULL`);
  if (f.q) {
    where.push(sql`strpos(lower(concat_ws(' ', ct.name, replace(m.body, ${COMMENT_PREFIX}, ''))), lower(${f.q})) > 0`);
  }
  return sql`
    WITH replied AS (
      SELECT DISTINCT media -> 'comment_reply' ->> 'comment_id' AS comment_id
      FROM messages
      WHERE tenant_id = ${session.tenantId} AND media ? 'comment_reply' AND status <> 'failed'
    ), c AS (
      SELECT m.id, m.channel_id, m.conversation_id, m.created_at, ct.name,
             replace(coalesce(m.body, ''), ${COMMENT_PREFIX}, '') AS body,
             m.media -> 'comment' ->> 'post_id' AS post_id,
             m.media -> 'comment' ->> 'comment_id' AS comment_id,
             m.media -> 'comment' ->> 'parent_id' IS NOT NULL AS nested,
             r.comment_id IS NOT NULL AS replied
      FROM messages m
      JOIN conversations cv ON cv.id = m.conversation_id
      JOIN contacts ct ON ct.id = cv.contact_id
      LEFT JOIN replied r ON r.comment_id = m.media -> 'comment' ->> 'comment_id'
      WHERE ${sql.join(where, sql` AND `)}
    )`;
}

/** Posts with comments, the latest comment first. `more` = there are older ones. */
export async function getCommentPosts(session: Session, f: CommentFilter, limit: number): Promise<{ posts: CommentPost[]; more: boolean }> {
  if (!session.tenantId) return { posts: [], more: false };
  const posts = await rows<CommentPost>(sql`${visible(session, f)}
    SELECT c.post_id AS "postId", c.channel_id AS "channelId", ch.name AS "channelName", ch.type AS "channelType",
           count(*)::int AS total, (count(*) FILTER (WHERE NOT c.replied))::int AS pending, max(c.created_at) AS "lastAt"
    FROM c JOIN channels ch ON ch.id = c.channel_id
    GROUP BY c.post_id, c.channel_id, ch.name, ch.type
    ORDER BY max(c.created_at) DESC, c.post_id
    LIMIT ${limit + 1}`);
  return { posts: posts.slice(0, limit), more: posts.length > limit };
}

/** Comments nobody answered yet, for the menu badge (which shows 99+ past 99, so counting stops at 100). */
export async function countPendingComments(session: Session): Promise<number> {
  if (!session.tenantId) return 0;
  const [row] = await rows<{ n: number }>(sql`${visible(session, { pending: true })}
    SELECT count(*)::int AS n FROM (SELECT 1 FROM c LIMIT 100) x`);
  return row.n;
}

/** Comments of one post with their answers, newest first. */
export async function getPostComments(
  session: Session,
  f: CommentFilter & { postId: string },
  limit: number,
): Promise<{ comments: CommentRow[]; more: boolean }> {
  if (!session.tenantId) return { comments: [], more: false };
  const found = await rows<Omit<CommentRow, "replies">>(sql`${visible(session, f)}
    SELECT id, comment_id AS "commentId", conversation_id AS "conversationId", name, body, nested, replied, created_at AS "createdAt"
    FROM c ORDER BY created_at DESC, id LIMIT ${limit + 1}`);
  const comments = found.slice(0, limit);
  if (comments.length === 0) return { comments: [], more: false };
  const replies = await rows<CommentReply & { commentId: string }>(sql`
    SELECT id, coalesce(body, '') AS body, sender, status, created_at AS "createdAt",
           media -> 'comment_reply' ->> 'mode' AS mode, media -> 'comment_reply' ->> 'comment_id' AS "commentId"
    FROM messages
    WHERE tenant_id = ${session.tenantId} AND media ? 'comment_reply'
      AND media -> 'comment_reply' ->> 'comment_id' IN (${sql.join(comments.map((c) => sql`${c.commentId}`), sql`, `)})
    ORDER BY created_at`);
  const byComment = Map.groupBy(replies, (r) => r.commentId);
  return { comments: comments.map((c) => ({ ...c, replies: byComment.get(c.commentId) ?? [] })), more: found.length > limit };
}
