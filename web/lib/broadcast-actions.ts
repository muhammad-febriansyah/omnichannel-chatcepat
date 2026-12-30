"use server";

import { revalidatePath } from "next/cache";
import { and, asc, eq, ilike, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { userError } from "./action-error";
import { writeAudit } from "./audit";
import { MAX_PICKED, MAX_TYPED } from "./broadcast-flow";
import { db } from "./db";
import { broadcasts, contacts } from "./db/schema";
import { assertBroadcastQuota, requireFeature } from "./entitlements";
import { audienceSize, buildBroadcast } from "./flow-broadcast";
import { parsePhones } from "./phone";
import { requireAbility } from "./rbac";
import { requireSession } from "./session";

async function broadcaster() {
  const session = await requireSession();
  requireAbility(session, "broadcast.manage");
  if (!session.tenantId) throw userError("Tenant tidak ditemukan");
  await requireFeature(session, "broadcast", "Broadcast");
  return { session, tenantId: session.tenantId };
}

export type ContactOption = { id: string; name: string | null; phone: string; optedIn: boolean };

// People without consent are listed too, so it is clear why they cannot be picked.
export async function searchBroadcastContacts(query: string): Promise<ContactOption[]> {
  const { tenantId } = await broadcaster();
  const q = query.trim().slice(0, 60).replace(/[\\%_]/g, "\\$&");
  const digits = q.replace(/\D/g, "").replace(/^0/, "");
  const rows = await db.query.contacts.findMany({
    where: and(
      eq(contacts.tenantId, tenantId),
      isNotNull(contacts.phone),
      q ? or(ilike(contacts.name, `%${q}%`), digits ? ilike(contacts.phone, `%${digits}%`) : undefined) : undefined,
    ),
    columns: { id: true, name: true, phone: true, optInStatus: true },
    orderBy: [sql`${contacts.optInStatus} <> 'opted_in'`, asc(contacts.name)],
    limit: MAX_PICKED, // "Pilih semua" must cover everyone the search found
  });
  return rows.map((c) => ({ id: c.id, name: c.name, phone: c.phone!, optedIn: c.optInStatus === "opted_in" }));
}

const inputSchema = z.object({
  name: z.string().trim().min(1, "Nama broadcast wajib diisi").max(120, "Nama broadcast maksimal 120 karakter"),
  channelId: z.uuid("Pilih akun WhatsApp pengirim"),
  text: z.string().max(4096, "Isi pesan maksimal 4096 karakter"),
  mediaUrl: z.string().max(500),
  template: z
    .object({
      name: z.string().max(512),
      lang: z.string().max(20),
      header_url: z.string().max(500),
      params: z.array(z.object({ source: z.string(), value: z.string().max(1024), fallback: z.string().max(200) })).max(50),
    })
    .nullable(),
  scheduleAt: z.string().nullable(),
  audience: z.discriminatedUnion("mode", [
    z.object({ mode: z.literal("all") }),
    z.object({ mode: z.literal("tags"), tags: z.array(z.string().trim().min(1)).min(1, "Pilih minimal satu tag") }),
    z.object({
      mode: z.literal("pick"),
      contactIds: z.array(z.uuid()).max(MAX_PICKED, `Maksimal ${MAX_PICKED} kontak pilihan`),
      numbers: z.string().max(5000),
      consent: z.boolean(),
    }),
  ]),
});
export type BroadcastInput = z.infer<typeof inputSchema>;

export async function createBroadcast(raw: BroadcastInput): Promise<{ id: string }> {
  const { session, tenantId } = await broadcaster();
  const parsed = inputSchema.safeParse(raw);
  if (!parsed.success) throw userError(parsed.error.issues[0]?.message ?? "Data broadcast tidak valid");
  const { audience, ...input } = parsed.data;

  const typed = audience.mode === "pick" ? parsePhones(audience.numbers) : { phones: [], invalid: [] };
  if (typed.invalid.length) throw userError(`Nomor tidak valid: ${typed.invalid.slice(0, 3).join(", ")}`);
  if (typed.phones.length > MAX_TYPED) throw userError(`Maksimal ${MAX_TYPED} nomor yang diketik per broadcast`);

  const filter: Record<string, unknown> = audience.mode === "tags" ? { tags: audience.tags } : {};
  // Checks the account, the message, and the schedule before anything is written.
  const snapshot = await buildBroadcast(
    tenantId,
    input.channelId,
    { text: input.text, media_url: input.mediaUrl, template: input.template ?? undefined },
    input.scheduleAt,
    filter,
  );

  const result = await db.transaction(async (tx) => {
    let recipients: number;
    let consented: string[] = [];
    if (audience.mode === "pick") {
      const picked = audience.contactIds.length
        ? await tx
            .select({ id: contacts.id })
            .from(contacts)
            .where(and(eq(contacts.tenantId, tenantId), inArray(contacts.id, audience.contactIds), eq(contacts.optInStatus, "opted_in"), isNotNull(contacts.phone)))
        : [];
      const ids = new Set(picked.map((c) => c.id));

      if (typed.phones.length) {
        // WhatsApp Official stores numbers with "+".
        const find = () =>
          tx
            .select({ id: contacts.id, phone: contacts.phone, status: contacts.optInStatus })
            .from(contacts)
            .where(and(eq(contacts.tenantId, tenantId), inArray(contacts.phone, typed.phones.flatMap((p) => [p, `+${p}`]))));
        const known = await find();
        const bare = (phone: string | null) => (phone ?? "").replace(/^\+/, "");
        const stopped = known.filter((c) => c.status === "opted_out");
        if (stopped.length) throw userError(`Sudah minta berhenti menerima broadcast, hapus dari daftar: ${stopped.slice(0, 3).map((c) => bare(c.phone)).join(", ")}`);

        // Same declaration as "Opted-in" in the contact form, for these numbers only.
        const allowed = new Set(known.filter((c) => c.status === "opted_in").map((c) => bare(c.phone)));
        consented = typed.phones.filter((p) => !allowed.has(p));
        if (consented.length) {
          if (!audience.consent) throw userError("Centang pernyataan bahwa pemilik nomor sudah setuju menerima pesan");
          requireAbility(session, "contact.manage");
          const now = new Date().toISOString();
          const optIn = { optInStatus: "opted_in" as const, optInSource: "form" as const, optInAt: now };
          const unknown = known.filter((c) => c.status === "unknown").map((c) => c.id);
          // Guarded on "unknown": a STOP arriving right now must win.
          if (unknown.length) await tx.update(contacts).set({ ...optIn, updatedAt: now }).where(and(eq(contacts.tenantId, tenantId), inArray(contacts.id, unknown), eq(contacts.optInStatus, "unknown")));
          const have = new Set(known.map((c) => bare(c.phone)));
          const fresh = consented.filter((p) => !have.has(p));
          if (fresh.length) await tx.insert(contacts).values(fresh.map((phone) => ({ tenantId, phone: snapshot.templateId ? `+${phone}` : phone, ...optIn, tags: [] }))).onConflictDoNothing();
        }
        // One contact per number, even when it is saved both with and without "+".
        const byPhone = new Map((await find()).filter((c) => c.status === "opted_in").map((c) => [bare(c.phone), c.id]));
        for (const id of byPhone.values()) ids.add(id);
      }
      snapshot.audienceFilter = { contact_ids: [...ids] };
      recipients = ids.size;
      if (!recipients) throw userError("Pilih kontak atau ketik nomor penerima");
    } else {
      recipients = await audienceSize(tx, tenantId, filter);
      if (!recipients) throw userError("Belum ada kontak opt-in yang cocok");
    }
    await assertBroadcastQuota(session, recipients);
    const [row] = await tx
      .insert(broadcasts)
      .values({ tenantId, ...snapshot, name: input.name, status: "scheduled" }) // the engine worker starts it when due
      .returning({ id: broadcasts.id });
    return { id: row.id, consented };
  });

  if (result.consented.length) {
    await writeAudit(session, {
      action: "broadcast.numbers_consent",
      targetType: "broadcast",
      targetId: result.id,
      targetLabel: input.name,
      tenantId,
      metadata: { numbers: result.consented },
    });
  }
  revalidatePath("/broadcasts");
  return { id: result.id };
}

// Flow broadcasts are cancelled from their flow; this is for the ones sent from the form.
export async function cancelBroadcast(id: string): Promise<void> {
  const { tenantId } = await broadcaster();
  if (!z.uuid().safeParse(id).success) throw userError("Broadcast tidak ditemukan");
  const done = await db
    .update(broadcasts)
    .set({ status: "cancelled", updatedAt: sql`now()` })
    .where(and(eq(broadcasts.id, id), eq(broadcasts.tenantId, tenantId), eq(broadcasts.status, "scheduled"), isNull(broadcasts.flowId)))
    .returning({ id: broadcasts.id });
  if (!done.length) throw userError("Broadcast sudah mulai dikirim, tidak bisa dibatalkan");
  revalidatePath("/broadcasts");
}
