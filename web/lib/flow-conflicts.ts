// "One account, one flow": a linked account (WhatsApp number, Page, bot, …) is answered by
// at most one ACTIVE flow, and an active flow answers exactly one account. Broadcast flows
// are exempt: they send, and one number may send many. Pure module — used by saveFlow
// (server, blocking), the save dialog, the trigger's account picker, and by tests.

export type TriggerKindLike = "keyword" | "button" | "welcome" | "fallback" | "comment" | "broadcast";

export type FlowTriggerInfo = {
  id: string;
  name: string;
  kind: TriggerKindLike;
  channels: string[]; // empty = every account (flows activated before this rule)
};

export type FlowConflict = { flowId: string; flowName: string; account: string };

export const PICK_ACCOUNT = "Pilih satu akun di Pemicu sebelum mengaktifkan flow";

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
