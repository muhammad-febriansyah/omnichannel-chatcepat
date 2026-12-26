// "One account, one flow": a linked account (WhatsApp number, Page, bot, …) is answered by
// at most one ACTIVE flow, and an active flow answers exactly one account. Broadcast flows
// are exempt: they send, and one number may send many. Pure module — used by saveFlow
// (server, blocking), the save dialog, the trigger's account picker, and by tests.

import { BROADCAST_CHANNEL_TYPES } from "./broadcast-flow";

export type TriggerKindLike = "keyword" | "button" | "welcome" | "fallback" | "comment" | "broadcast";

export type FlowTriggerInfo = {
  id: string;
  name: string;
  kind: TriggerKindLike;
  channels: string[]; // empty = every account (flows activated before this rule)
};

export type FlowConflict = { flowId: string; flowName: string; account: string };

export const PICK_ACCOUNT = "Pilih satu akun di Pemicu sebelum mengaktifkan flow";

/** Can a flow with this trigger run on this account type? */
export function accountFits(kind: TriggerKindLike, accountType: string): boolean {
  if (kind === "comment") return accountType === "facebook" || accountType === "instagram";
  return kind !== "broadcast" || BROADCAST_CHANNEL_TYPES.includes(accountType);
}

/** The definition with its trigger on `accountId`, in the runtime nodes and on the canvas. Null = no trigger. */
export function withTriggerAccount(definition: unknown, accountId: string): Record<string, unknown> | null {
  type AnyNode = { type?: string; trigger?: object; data?: object };
  const def = (definition ?? {}) as { nodes?: AnyNode[]; ui?: { nodes?: AnyNode[] } };
  if (!def.nodes?.some((n) => n?.type === "trigger")) return null;
  const channels = [accountId];
  return {
    ...def,
    nodes: def.nodes.map((n) => (n?.type === "trigger" ? { ...n, trigger: { ...n.trigger, channels } } : n)),
    ...(def.ui?.nodes && {
      ui: { ...def.ui, nodes: def.ui.nodes.map((n) => (n?.type === "trigger" ? { ...n, data: { ...n.data, channels } } : n)) },
    }),
  };
}

/** Trigger info from a stored flow definition (runtime trigger node). */
export function triggerInfo(flow: { id: string; name: string; trigger: string; definition: unknown }): FlowTriggerInfo {
  const nodes = ((flow.definition as { nodes?: unknown[] } | null)?.nodes ?? []) as {
    type?: string;
    trigger?: { kind?: string; channels?: unknown };
  }[];
  const t = nodes.find((n) => n?.type === "trigger")?.trigger ?? {};
  return {
    id: flow.id,
    name: flow.name,
    kind: (t.kind ?? flow.trigger) as TriggerKindLike,
    channels: (Array.isArray(t.channels) ? t.channels : []).map(String),
  };
}

/** Other flows already answering an account of `mine` (pass only active ones). */
export function findFlowConflicts(
  mine: FlowTriggerInfo,
  others: FlowTriggerInfo[],
  accountName: (id: string) => string,
): FlowConflict[] {
  if (mine.kind === "broadcast") return [];
  const out: FlowConflict[] = [];
  for (const other of others) {
    if (other.id === mine.id || other.kind === "broadcast") continue;
    const shared = other.channels.length ? mine.channels.filter((c) => other.channels.includes(c)) : mine.channels;
    if (shared.length) out.push({ flowId: other.id, flowName: other.name, account: shared.map(accountName).join(", ") });
  }
  return out;
}

export function conflictMessage(c: FlowConflict): string {
  return `Akun ${c.account} sudah dipakai flow "${c.flowName}". Satu akun hanya boleh punya satu flow aktif — pilih akun lain, atau nonaktifkan flow itu dulu.`;
}

/** Accounts already taken: account id (or "*" = every account) → name of the flow holding it. */
export function takenAccounts(others: FlowTriggerInfo[]): Map<string, string> {
  const taken = new Map<string, string>();
  for (const o of others) {
    if (o.kind === "broadcast") continue;
    for (const ch of o.channels.length ? o.channels : ["*"]) taken.set(ch, o.name);
  }
  return taken;
}

/** The active comment flow answering this post (its own posts, or every post), if any. */
export function commentFlowFor<F extends { id: string; name: string; trigger: string; definition: unknown }>(
  active: F[],
  channelId: string,
  postId: string,
): F | undefined {
  return active.find((f) => {
    const info = triggerInfo(f);
    if (info.kind !== "comment" || (info.channels.length && !info.channels.includes(channelId))) return false;
    const nodes = ((f.definition as { nodes?: unknown[] } | null)?.nodes ?? []) as { type?: string; trigger?: { posts?: unknown } }[];
    const posts = nodes.find((n) => n?.type === "trigger")?.trigger?.posts;
    // Facebook ids are "<page>_<post>"; the engine accepts either form too.
    return !Array.isArray(posts) || posts.length === 0 || posts.some((p) => postId === String(p) || postId.endsWith(`_${p}`));
  });
}
