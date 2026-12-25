// Fills the throwaway demo database with a fictional bag shop. Refuses any other database.
//   node video/scripts/seed.mjs
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(new URL("../../web/package.json", import.meta.url));
const postgres = require("postgres");
const bcrypt = require("bcryptjs");
const sharp = require("sharp");

const sql = postgres("postgresql://demo:demo@127.0.0.1:5434/chatcepat_video", { onnotice() {} });
let s = 7;
const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647); // same data on every run
const pick = (a) => a[Math.floor(rnd() * a.length)];
const ago = (min) => new Date(Date.now() - min * 60_000);
const HOUR = 60, DAY = 1440;

const photo = async (n) => {
  const file = fileURLToPath(new URL(`../public/shop/tas-${n}.png`, import.meta.url));
  const buf = await sharp(file).resize(300, 300, { fit: "contain", background: "#f3efe9" }).extend({ top: 24, bottom: 24, left: 24, right: 24, background: "#f3efe9" }).flatten({ background: "#f3efe9" }).webp({ quality: 82 }).toBuffer();
  return `data:image/webp;base64,${buf.toString("base64")}`;
};

await sql`truncate tenants, users, plans cascade`;

const flags = (v) => ({ automation: v, broadcast: true, catalog: v, reports: v });
const plans = await sql`insert into plans ${sql([
  { tier: "basic", name: "Basic", slug: "basic", price_idr: 249000, quota: 2000, sort_order: 1, highlight: false, description: "Untuk UMKM yang baru mulai omnichannel.", features: sql.json([]), feature_flags: sql.json(flags(false)), ai_tokens_monthly: 100000 },
  { tier: "pro", name: "Pro", slug: "pro", price_idr: 449000, quota: 10000, sort_order: 2, highlight: true, description: "Untuk bisnis berkembang dengan tim.", features: sql.json([]), feature_flags: sql.json(flags(true)), ai_tokens_monthly: 300000 },
  { tier: "enterprise", name: "Enterprise", slug: "enterprise", price_idr: 749000, quota: 50000, sort_order: 3, highlight: false, description: "Untuk skala besar & multi-brand.", features: sql.json([]), feature_flags: sql.json(flags(true)), ai_tokens_monthly: 1000000 },
])} returning id, slug`;

const [tenant] = await sql`insert into tenants ${sql({ name: "Rona Tas", slug: "rona-tas", plan: "pro", status: "active", plan_id: plans[1].id, plan_expires_at: ago(-25 * DAY) })} returning id`;
const T = tenant.id;
const hash = await bcrypt.hash("rona-demo-2026", 10);
const [owner, dina] = await sql`insert into users ${sql([
  { tenant_id: T, name: "Sari Rona", email: "sari@ronatas.test", password_hash: hash, role: "client", status: "active", last_active_at: ago(1) },
  { tenant_id: T, name: "Dina CS", email: "dina@ronatas.test", password_hash: hash, role: "client", status: "active", last_active_at: ago(3) },
])} returning id`;

const ch = Object.fromEntries((await sql`insert into channels ${sql([
  { type: "wa_unofficial", name: "WhatsApp Toko", external_id: "6281200000001" },
  { type: "instagram", name: "@ronatas.id", external_id: "ig-rona" },
  { type: "facebook", name: "Rona Tas", external_id: "fb-rona" },
  { type: "telegram", name: "@ronatas_bot", external_id: "tg-rona" },
].map((c) => ({ ...c, tenant_id: T, status: "connected" })))} returning id, type`).map((c) => [c.type, c.id]));

const TAGS = [["Pelanggan baru", "#2347fa"], ["VIP", "#f59e0b"], ["Reseller", "#10b981"], ["Minat tas kanvas", "#ec4899"]];
await sql`insert into tags ${sql(TAGS.map(([name, color]) => ({ tenant_id: T, name, color })))}`;

const PRODUCTS = [
  ["Tas Kanvas Cokelat", 189000, 14, "TK-CKL", "cokelat"], ["Tas Kanvas Hitam", 189000, 22, "TK-HTM", "hitam"],
  ["Tas Kanvas Hijau", 199000, 9, "TK-HJU", "hijau"], ["Tas Kanvas Biru", 199000, 17, "TK-BRU", "biru"],
];
await sql`insert into products ${sql(await Promise.all(PRODUCTS.map(async ([name, price_idr, stock, sku, p], i) => ({ tenant_id: T, name, price_idr, stock, sku, category: "Tas Kanvas", description: "Kanvas tebal, tali kulit sintetis, muat laptop 14 inci.", photos: [await photo(p)], active: true, created_at: ago(DAY + i) }))))}`;

// Contacts: names and numbers are made up (0812-0000-xxxx).
const FIRST = ["Rina", "Hendra", "Maya", "Agus", "Lestari", "Bayu", "Nadia", "Fajar", "Putri", "Dimas", "Wulan", "Rizal", "Intan", "Yoga", "Citra", "Bagas", "Tiara", "Andi", "Mega", "Reza"];
const LAST = ["Wulandari", "Wijaya", "Putri", "Pratama", "Saputra", "Anggraini", "Permata", "Hidayat", "Kusuma", "Lubis"];
const MAIN = ["Rina Wulandari", "Hendra Wijaya", "Maya Putri", "Agus Pratama", "Lestari Kusuma", "Bayu Saputra", "Nadia Permata", "Fajar Hidayat"];
const rows = [];
for (let i = 0; i < 148; i++) {
  const name = MAIN[i] ?? `${FIRST[i % 20]} ${LAST[(i * 7 + Math.floor(i / 20)) % 10]}`;
  const opted = i < 8 || rnd() < 0.82;
  rows.push({
    tenant_id: T, name, phone: `+62812000${String(10000 + i * 37)}`, opt_in_status: opted ? "opted_in" : rnd() < 0.8 ? "unknown" : "opted_out",
    opt_in_source: opted ? pick(["form", "qr", "click_to_chat", "inbound", "import"]) : null, opt_in_at: opted ? ago(rnd() * 40 * DAY) : null,
    tags: i === 0 ? ["Pelanggan baru", "Minat tas kanvas"] : i === 4 ? ["Reseller"] : rnd() < 0.65 ? [pick(TAGS)[0]] : [],
    last_contacted_at: ago(rnd() * 12 * DAY), created_at: ago(i < 8 ? 30 + i * 60 : rnd() * 28 * DAY),
  });
}
const contacts = await sql`insert into contacts ${sql(rows)} returning id, name`;

// Conversations. [type, status, handler, unread, lines]; a line is [who, text, media?]
const C = "💬 Komentar: ";
const CHATS = [
  ["wa_unofficial", "open", "bot", 2, [["contact", "Halo kak, tas kanvas cokelat masih ada?"], ["bot", "Halo Kak Rina! Tas Kanvas Cokelat masih ada, stok 14. Harganya Rp189.000."], ["contact", "Muat laptop 14 inci?"], ["bot", "Muat, Kak. Bagian dalamnya pas untuk laptop sampai 14 inci."], ["contact", "Oke, saya mau 1 ya"], ["contact", "Bisa dikirim hari ini?"]]],
  ["facebook", "open", "bot", 1, [["contact", "Harganya berapa kak?", { comment: { comment_id: "c-1", post_id: "p-1" } }], ["bot", "Rp189.000, Kak. Detailnya kami kirim lewat Messenger ya.", { comment_reply: { comment_id: "c-1", mode: "public" } }], ["bot", "Halo Kak Hendra! Ini Tas Kanvas Cokelat, Rp189.000 dan stoknya masih 14. Mau dikirim ke kota mana?", { comment_reply: { comment_id: "c-1", mode: "private" } }], ["contact", "Ke Bandung kak"]]],
  ["facebook", "open", "agent", 0, [["contact", "Hari ini buka sampai jam berapa?"], ["bot", "Buka sampai jam 21.00, Kak."], ["contact", "Kalau ambil 20 pcs bisa harga khusus?"], ["bot", "Untuk harga grosir saya sambungkan ke tim kami ya, Kak."], ["agent", "Halo Kak Maya, saya Dina. Untuk 20 pcs ada harga reseller, saya kirim daftarnya ya."]]],
  ["telegram", "open", "bot", 0, [["contact", "Bisa bayar pakai QRIS?"], ["bot", "Bisa, Kak. Kami terima QRIS dan transfer bank."]]],
  ["wa_unofficial", "pending", "agent", 0, [["contact", "Mau daftar reseller, syaratnya apa?"], ["agent", "Minimal ambil 10 pcs, Kak. Saya kirim formulirnya ya."]]],
  ["instagram", "open", "bot", 0, [["contact", "Ada warna hijau?", { comment: { comment_id: "c-2", post_id: "p-2" } }], ["bot", "Ada, Kak. Tas Kanvas Hijau Rp199.000, stok 9.", { comment_reply: { comment_id: "c-2", mode: "public" } }]]],
  ["wa_unofficial", "resolved", "agent", 0, [["contact", "Paketnya sudah sampai, makasih kak!"], ["agent", "Sama-sama, Kak Nadia. Semoga suka tasnya!"]]],
  ["facebook", "resolved", "bot", 0, [["contact", "Lokasi tokonya di mana?"], ["bot", "Di Jalan Melati No. 12, Kak. Buka setiap hari jam 09.00 sampai 21.00."]]],
];
const msgs = [];
const addMsg = (conv, channel, who, body, at, media) => msgs.push({
  tenant_id: T, conversation_id: conv, channel_id: channel, direction: who === "contact" ? "inbound" : "outbound", sender: who,
  agent_id: who === "agent" ? dina.id : null, type: "text", body, media: media ? sql.json(media) : null, status: who === "contact" ? "delivered" : "read",
  provider_message_id: `demo-${msgs.length}`, created_at: at,
});
for (const [i, [type, status, handler, unread, lines]] of CHATS.entries()) {
  const last = [1, 4, 9, 17, 34, 62, 190, 260][i];
  const text = lines.at(-1)[1];
  const [conv] = await sql`insert into conversations ${sql({ tenant_id: T, channel_id: ch[type], contact_id: contacts[i].id, status, handler, assigned_agent_id: handler === "agent" ? dina.id : null, last_message_at: ago(last), last_message_preview: text, unread_count: unread, service_window_expires_at: ago(last - DAY), created_at: ago(last + lines.length * 2) })} returning id`;
  // Bot answers in seconds, a person in about a minute.
  const gap = { contact: 70, bot: 4, agent: 55 };
  let at = Date.now() - last * 60_000;
  for (const [who, body, media] of lines.toReversed()) {
    addMsg(conv.id, ch[type], who, media?.comment ? C + body : body, new Date(at), media);
    at -= gap[who] * 1000;
  }
}
// Older chats give the dashboard and report something to count.
const ASK = ["Masih ada stok?", "Ongkir ke Bandung berapa?", "Bisa COD?", "Ada garansi?", "Harganya berapa kak?"];
for (let i = 8; i < 148; i++) {
  const type = pick(["wa_unofficial", "wa_unofficial", "wa_unofficial", "instagram", "instagram", "facebook", "telegram"]);
  const day = Math.floor(rnd() * 29) + 1;
  const hourWib = Math.min(22, Math.max(7, Math.round(9 + rnd() * 5 + rnd() * 7)));
  const at = new Date(Date.now() - day * DAY * 60_000); at.setUTCHours(hourWib - 7, Math.floor(rnd() * 60), 0, 0);
  const n = 2 + Math.floor(rnd() * 4);
  const human = rnd() < 0.22;
  const end = new Date(+at + n * 3 * 60_000);
  const [conv] = await sql`insert into conversations ${sql({ tenant_id: T, channel_id: ch[type], contact_id: contacts[i].id, status: "resolved", handler: human ? "agent" : "bot", assigned_agent_id: human ? dina.id : null, last_message_at: end, last_message_preview: "Terima kasih, Kak!", unread_count: 0, created_at: at })} returning id`;
  for (let k = 0; k < n; k++) {
    addMsg(conv.id, ch[type], "contact", pick(ASK), new Date(+at + k * 180_000));
    addMsg(conv.id, ch[type], human && k ? "agent" : "bot", k === n - 1 ? "Terima kasih, Kak!" : "Siap, Kak. Kami bantu cek ya.", new Date(+at + k * 180_000 + (human && k ? 95_000 : 4_000)));
  }
}
for (let i = 0; i < msgs.length; i += 400) await sql`insert into messages ${sql(msgs.slice(i, i + 400))}`;

await sql`insert into knowledge_faqs ${sql([
  ["Berapa ongkir ke Bandung?", "Ongkir ke Bandung Rp12.000 per kg, sampai 1 sampai 2 hari."],
  ["Apakah ada garansi?", "Ada garansi 7 hari untuk cacat produksi."],
  ["Jam buka toko?", "Setiap hari jam 09.00 sampai 21.00."],
  ["Bisa bayar pakai apa?", "QRIS dan transfer bank."],
].map(([question, answer], i) => ({ tenant_id: T, question, answer, created_at: ago(100 + i) })))}`;
await sql`insert into knowledge_documents ${sql([
  { tenant_id: T, source_type: "manual", title: "Panduan ukuran dan bahan", status: "ready", created_at: ago(3 * DAY) },
  { tenant_id: T, source_type: "file", title: "Kebijakan retur.pdf", status: "ready", created_at: ago(5 * DAY) },
])}`;
await sql`insert into promos ${sql({ tenant_id: T, title: "Gratis ongkir akhir tahun", description: "Gratis ongkir untuk pembelian minimal 2 tas.", code: "RONA2", is_active: true, starts_at: ago(5 * DAY), ends_at: ago(-6 * DAY) })}`;
await sql`insert into templates ${sql([
  ["Salam pembuka", "Halo Kak {{nama}}! Ada yang bisa kami bantu?"],
  ["Info pengiriman", "Pesanan Kakak sudah kami kirim. Estimasi sampai 1 sampai 2 hari."],
  ["Terima kasih", "Terima kasih sudah belanja di Rona Tas, Kak!"],
].map(([name, body]) => ({ tenant_id: T, name, body, kind: "quick_reply", status: "approved" })))}`;

// One finished broadcast, opted-in contacts only.
const opted = rows.map((r, i) => [r, contacts[i].id]).filter(([r]) => r.opt_in_status === "opted_in").map(([, id]) => id);
const [bc] = await sql`insert into broadcasts ${sql({ tenant_id: T, channel_id: ch.wa_unofficial, name: "Promo Akhir Tahun", body_snapshot: "Halo Kak {{nama}}! Gratis ongkir untuk pembelian 2 tas kanvas, sampai 31 Desember. Balas 1 untuk lihat katalog.", status: "done", scheduled_at: ago(26 * HOUR), created_at: ago(30 * HOUR), audience_filter: sql.json({ tags: [] }), stats: sql.json({ total: opted.length, sent: opted.length }) })} returning id`;
await sql`insert into broadcast_recipients ${sql(opted.map((contact_id, i) => ({ tenant_id: T, broadcast_id: bc.id, contact_id, status: i % 41 === 40 ? "failed" : i % 14 === 13 ? "sent" : "delivered", created_at: ago(26 * HOUR), updated_at: ago(25 * HOUR) })))}`;

// Referral
await sql`insert into referral_settings (id) values (1) on conflict do nothing`;
await sql`insert into referral_accounts ${sql({ tenant_id: T, code: "RONATAS", is_active: true })}`;
for (const [i, [name, plan_name, amt]] of [["Dapur Lestari", "Pro", 449000], ["Klinik Senyum", "Enterprise", 749000], ["Kopi Teras", "Basic", 249000]].entries()) {
  const [r] = await sql`insert into tenants ${sql({ name, slug: `demo-ref-${i}`, plan: "basic" })} returning id`;
  const [ref] = await sql`insert into referrals ${sql({ tenant_id: T, referred_tenant_id: r.id, code: "RONATAS", status: "converted", converted_at: ago((20 + i) * DAY), created_at: ago((22 + i) * DAY) })} returning id`;
  await sql`insert into referral_commissions ${sql({ tenant_id: T, referral_id: ref.id, referred_tenant_id: r.id, referred_name: name, plan_name, order_amount_idr: amt, commission_percent: 20, commission_idr: amt / 5, status: "earned", available_at: ago((6 - i) * DAY) })}`;
}
console.log(`contacts ${contacts.length}, messages ${msgs.length}, opted-in ${opted.length}`);
await sql.end();
