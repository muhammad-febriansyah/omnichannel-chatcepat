// Shared pieces of the flow trigger "Broadcast terjadwal" (client + server, no React).

import type { PreviewButton } from "@/components/app/wa-template-preview";
import type { TemplateParam, TemplateParamSource } from "./flow-graph";

// Approved WA template offered in the "Pesan Broadcast" step. channelId = the WABA
// channel that owns it (a template only works on that account).
export type BroadcastTemplateOpt = {
  name: string;
  body: string;
  language: string;
  channelId: string;
  variableCount: number;
  examples: string[];
  headerFormat: string;
  headerText: string;
  footer: string;
  buttons: PreviewButton[];
  unsupported: boolean; // needs values we cannot fill, see hasUnfillableVars
};

/** Approved templates, plus why an account may have none: still in review at Meta, or Meta could not be read. */
export type BroadcastTemplates = { templates: BroadcastTemplateOpt[]; waiting: string[]; failed: boolean };

export const PARAM_SOURCE_LABEL: Record<TemplateParamSource, string> = {
  contact_name: "Nama penerima (otomatis)",
  contact_phone: "Nomor penerima (otomatis)",
  static: "Teks sama untuk semua",
};

export type BroadcastCounts = { sent: number; failed: number; skipped: number; pending: number };

/** Badge for a broadcast: once it is done, what really happened to its messages. */
export function broadcastBadge(status: string, c: BroadcastCounts): { label: string; tone: "blue" | "amber" | "emerald" | "red" | "slate" } {
  if (status === "scheduled") return { label: "Terjadwal", tone: "blue" };
  if (status === "running") return { label: "Mengirim", tone: "amber" };
  if (status === "failed") return { label: "Gagal", tone: "red" };
  if (status === "cancelled") return { label: "Dibatalkan", tone: "slate" };
  if (status !== "done") return { label: "Draf", tone: "slate" };
  if (c.failed > 0) return c.sent > 0 ? { label: "Sebagian gagal", tone: "amber" } : { label: "Gagal", tone: "red" };
  return c.sent > 0 ? { label: "Terkirim", tone: "emerald" } : { label: "Tidak ada penerima", tone: "slate" };
}

// Limits of the "pick recipients" choice in the broadcast form. Typed numbers stay few:
// each one is a declaration of consent, not a way around the contact import rules.
export const MAX_PICKED = 500;
export const MAX_TYPED = 50;

/** "Pilih semua": adds every listed person who may be sent to, or removes them when all are already picked. */
export function toggleAll<T extends { id: string; optedIn: boolean }>(picked: T[], listed: T[]): T[] {
  const allowed = listed.filter((c) => c.optedIn);
  const have = new Set(picked.map((c) => c.id));
  const add = allowed.filter((c) => !have.has(c.id));
  if (add.length) return [...picked, ...add].slice(0, MAX_PICKED);
  const drop = new Set(allowed.map((c) => c.id));
  return picked.filter((c) => !drop.has(c.id));
}

export const BROADCAST_CHANNEL_TYPES = ["wa_official", "wa_unofficial"];

// <input type="datetime-local"> works in the browser's zone; schedules are WIB.
// "2026-11-08T09:00" (WIB) → ISO UTC.
export function wibInputToIso(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const d = new Date(`${value}:00+07:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

// ISO UTC → "2026-11-08T09:00" in WIB.
export function isoToWibInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 16);
}

export function formatWib(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "jadwal tidak valid";
  return `${d.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })} WIB`;
}

/** Only {{1}}, {{2}} in the body can be filled. Variables in the header or a link button, or named
 *  ones like {{nama}} (all possible in Meta's own editor), would make Meta reject every message. */
export function hasUnfillableVars(t: { body: string; headerText: string; buttons: { text: string; url?: string }[] }): boolean {
  return t.headerText.includes("{{") || t.buttons.some((b) => b.url?.includes("{{")) || /\{\{\s*[^\d\s}]/.test(t.body);
}
export const UNFILLABLE_TEMPLATE = "Template ini belum bisa dipakai: ada variabel di header, di link tombol, atau variabel bernama. Yang didukung hanya {{1}}, {{2}}, dan seterusnya di isi pesan.";

// Template body with {{n}} shown the way a recipient would roughly see it.
export function previewTemplateBody(body: string, params: TemplateParam[]): string {
  return body.replace(/\{\{\s*(\d+)\s*\}\}/g, (m, n) => {
    const p = params[Number(n) - 1];
    if (!p) return m;
    if (p.source === "contact_name") return "[Nama kontak]";
    if (p.source === "contact_phone") return "[Nomor kontak]";
    return p.value || m;
  });
}

/** A sent broadcast's text with the values it was sent with. Names differ per recipient, so they stay a label. */
export function broadcastText(body: string, templateParams: unknown): string {
  const params = (templateParams as { body?: TemplateParam[] } | null)?.body ?? [];
  return previewTemplateBody(body, params).replace(/\{\{\s*nama\s*\}\}/gi, "[Nama kontak]");
}

/** The words around {{n}} in a template, so people can see which part of the message they are filling in. */
export function variableContext(body: string, n: number, params: TemplateParam[]): { before: string; after: string } {
  const flat = body.replace(/\*/g, "").replace(/\s+/g, " ").trim();
  const hit = new RegExp(`\\{\\{\\s*${n}\\s*\\}\\}`).exec(flat);
  if (!hit) return { before: "", after: "" };
  const show = (part: string) => previewTemplateBody(part, params).replace(/\{\{\s*\d+\s*\}\}/g, "___");
  const before = show(flat.slice(0, hit.index));
  const after = show(flat.slice(hit.index + hit[0].length));
  return {
    before: before.length > 45 ? `…${before.slice(-45).replace(/^\S*\s/, "")}` : before,
    after: after.length > 45 ? `${after.slice(0, 45).replace(/\s\S*$/, "")}…` : after,
  };
}
