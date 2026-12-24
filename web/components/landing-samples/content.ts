import type { ChannelType } from "@/lib/format";
import type { TenantPlan } from "@/lib/plan";
import { fmtLimit, fmtTokens, resolveEntitlements, type PlanEntitlements } from "@/lib/plan-config";
import type { WebSettings } from "@/lib/web-settings";

/** Same fields the real plans table returns (lib/billing-actions listActivePlans). */
export type SamplePlan = {
  id: string;
  name: string;
  description: string | null;
  priceIdr: number;
  period: string;
  highlight: boolean;
  features: string[];
  tier: TenantPlan;
  limits?: unknown;
  featureFlags?: unknown;
  aiTokensMonthly?: number;
};

export type SampleProps = { ws: WebSettings; plans: SamplePlan[] };

// Shown in development when the database is unreachable. Copied from the live pricing section on 2026-12-23.
export const FALLBACK_PLANS: SamplePlan[] = [
  { id: "basic", tier: "basic", name: "Basic", description: "Untuk UMKM yang baru mulai omnichannel.", priceIdr: 249_000, period: "month", highlight: false, features: [] },
  { id: "pro", tier: "pro", name: "Pro", description: "Untuk bisnis berkembang dengan tim.", priceIdr: 449_000, period: "month", highlight: true, features: [] },
  { id: "enterprise", tier: "enterprise", name: "Enterprise", description: "Untuk skala besar & multi-brand.", priceIdr: 749_000, period: "month", highlight: false, features: [] },
];

const count = (n: number | null, unit = "") => (n === 0 ? false : n === null ? fmtLimit(n) : `${fmtLimit(n)}${unit}`);

/** Price list rows, read from the same plan data the app enforces. */
export const PLAN_ROWS: { label: string; value: (e: PlanEntitlements, tier: TenantPlan) => string | boolean }[] = [
  { label: "Channel terhubung", value: (e) => count(e.limits.maxChannels) },
  { label: "Anggota tim", value: (e) => count(e.limits.maxAgents) },
  { label: "Broadcast WhatsApp per bulan", value: (e) => e.features.broadcast && count(e.limits.broadcastPerMonth, " pesan") },
  { label: "Dokumen untuk AI Agent", value: (e) => count(e.limits.maxKbDocs) },
  { label: "Kuota AI per bulan", value: (e) => e.aiTokensMonthly > 0 && `${fmtTokens(e.aiTokensMonthly)} token` },
  { label: "Inbox, kontak, dan tag", value: () => "Tanpa batas" },
  { label: "Template pesan", value: () => true },
  { label: "Alur otomatis (flow builder)", value: (e) => e.features.automation },
  { label: "Katalog produk", value: (e) => e.features.catalog },
  { label: "Analitik lanjutan", value: (e) => e.features.reports },
  { label: "Support prioritas dan onboarding", value: (_, tier) => tier === "enterprise" },
];
export const planValues = (p: SamplePlan) => {
  const e = resolveEntitlements(p.tier, p);
  return PLAN_ROWS.map((r) => ({ label: r.label, value: r.value(e, p.tier) }));
};

// Used by the earlier samples only.
export const PLAN_LIMITS: { label: string; values: [string | boolean, string | boolean, string | boolean] }[] = [
  { label: "Channel terhubung", values: ["2", "5", "Tanpa batas"] },
  { label: "Anggota tim", values: ["3", "10", "Tanpa batas"] },
  { label: "Broadcast WhatsApp per bulan", values: ["2.000 pesan", "10.000 pesan", "50.000 pesan"] },
  { label: "Dokumen untuk AI Agent", values: ["10", "100", "Tanpa batas"] },
  // Defaults in lib/plan-config.ts. The console can change them per plan.
  { label: "Kuota AI per bulan", values: ["100 rb token", "300 rb token", "1 jt token"] },
  { label: "Inbox, kontak, dan tag", values: ["Tanpa batas", "Tanpa batas", "Tanpa batas"] },
  { label: "Template pesan", values: [true, true, true] },
  { label: "Alur otomatis (flow builder)", values: [false, true, true] },
  { label: "Katalog produk", values: [false, true, true] },
  { label: "Analitik lanjutan", values: [false, true, true] },
  { label: "Support prioritas dan onboarding", values: [false, false, true] },
];

export type Msg = {
  from: "customer" | "ai" | "agent";
  text: string;
  time: string;
  /** Marks a public comment or its reply instead of a direct message. */
  note?: string;
  product?: boolean;
};
export type Chat = {
  name: string;
  time: string;
  type: ChannelType;
  account: string;
  phone?: string;
  tags: string[];
  unread?: number;
  status: "Aktif" | "Menunggu" | "Selesai";
  handler: "ai" | "agent";
  messages: Msg[];
};

/** Example shop used in every product view. Names, chats and numbers are made up. */
export const SHOP = "Senja Tas";

export const CHATS: Chat[] = [
  {
    name: "Rina Wulandari", time: "09.25", type: "instagram", account: "@senjatas", tags: ["Tas kanvas"], unread: 1, status: "Aktif", handler: "ai",
    messages: [
      { from: "customer", text: "Kak, tas kanvas yang cokelat masih ada?", time: "09.22" },
      { from: "ai", text: "Masih ada, Kak Rina. Harganya Rp 189.000, stok 14.", time: "09.22" },
      { from: "customer", text: "Mau dua. Kalau jahitannya lepas bisa ditukar?", time: "09.24" },
      { from: "ai", text: "Bisa, Kak. Ada garansi 7 hari untuk cacat produksi. Boleh kirim nama penerima dan alamatnya?", time: "09.25" },
    ],
  },
  {
    name: "Toko Sinar Jaya", time: "09.14", type: "wa_official", account: "WhatsApp Senja Tas", phone: "0812-0000-4417", tags: ["Grosir"], unread: 2, status: "Menunggu", handler: "agent",
    messages: [
      { from: "customer", text: "Kalau ambil 200 pcs bisa harga khusus?", time: "09.10" },
      { from: "ai", text: "Untuk harga grosir, saya teruskan ke tim penjualan ya.", time: "09.10" },
      { from: "customer", text: "Oke, saya tunggu.", time: "09.12" },
      { from: "agent", text: "Halo, saya Dina. Untuk 200 pcs, penawarannya saya siapkan sekarang.", time: "09.14" },
    ],
  },
  {
    name: "Agus Pratama", time: "08.40", type: "telegram", account: "Bot Senja Tas", tags: [], status: "Aktif", handler: "ai",
    messages: [
      { from: "customer", text: "Bisa bayar pakai QRIS?", time: "08.38" },
      { from: "ai", text: "Bisa, Kak. Kami terima QRIS dan transfer bank.", time: "08.38" },
      { from: "customer", text: "Sip, saya transfer sekarang.", time: "08.40" },
    ],
  },
  {
    name: "Maya Putri", time: "08.12", type: "facebook", account: "Senja Tas Official", tags: ["Pembeli"], status: "Selesai", handler: "ai",
    messages: [
      { from: "customer", text: "Hari ini buka sampai jam berapa?", time: "08.11" },
      { from: "ai", text: "Hari ini kami buka sampai jam 21.00, Kak.", time: "08.11" },
      { from: "customer", text: "Oke, terima kasih.", time: "08.12" },
    ],
  },
  {
    name: "Hendra Wijaya", time: "07.55", type: "wa_official", account: "WhatsApp Senja Tas", phone: "0857-0000-2093", tags: ["Pembeli", "Bandung"], status: "Selesai", handler: "ai",
    messages: [
      { from: "customer", text: "Pesanan saya sudah sampai. Bagus.", time: "07.52" },
      { from: "ai", text: "Terima kasih kabarnya, Kak Hendra. Senang tasnya cocok.", time: "07.55" },
    ],
  },
];

export const CHANNEL_ROWS: { type: ChannelType; name: string; connect: string; chat: string; comment: string; broadcast: string }[] = [
  { type: "wa_official", name: "WhatsApp resmi", connect: "WhatsApp Cloud API dari Meta", chat: "Ya", comment: "", broadcast: "Ya, dengan template yang disetujui Meta" },
  { type: "wa_official", name: "WhatsApp nomor biasa", connect: "Scan QR dari HP Anda", chat: "Ya", comment: "", broadcast: "Terbatas, dikirim perlahan" },
  { type: "instagram", name: "Instagram", connect: "Login Facebook, akun profesional", chat: "Ya", comment: "Balas publik dan kirim DM", broadcast: "" },
  { type: "facebook", name: "Facebook", connect: "Login Facebook, pilih Page", chat: "Ya", comment: "Balas publik dan kirim DM", broadcast: "" },
  { type: "telegram", name: "Telegram", connect: "Tempel token dari @BotFather", chat: "Ya", comment: "", broadcast: "" },
];

/** Sample answers follow the tones in lib/ai-agent-options. */
export const TONES: { label: string; sample: string }[] = [
  { label: "Ramah", sample: "Halo Kak. Tas kanvasnya masih ada, warna cokelat dan hitam. Mau aku bantu pilihkan?" },
  { label: "Profesional", sample: "Selamat siang, Bapak/Ibu. Tas kanvas tersedia dalam warna cokelat dan hitam." },
  { label: "Santai", sample: "Ada dong. Cokelat sama hitam masih ready. Kamu suka yang mana?" },
  { label: "Singkat", sample: "Ada. Warna cokelat dan hitam, Rp 189.000." },
  { label: "Empatik", sample: "Terima kasih sudah menunggu, Kak. Tasnya masih tersedia, dan saya bantu sampai selesai." },
];

export const USES = [
  { who: "Toko online", ask: "“Warna cokelat masih ada?”", does: "AI menjawab dari katalog, lalu mengirim foto dan harga produk." },
  { who: "Kuliner", ask: "“Bisa pesan meja untuk 6 orang?”", does: "Alur otomatis menanyakan tanggal, jam, dan nama, lalu meneruskan ke tim." },
  { who: "Klinik dan jasa", ask: "“Biaya konsultasinya berapa?”", does: "AI menjelaskan layanan. Kasus khusus dioper ke orang yang tepat." },
  { who: "Agency", ask: "“Brand mana yang chat-nya belum dibalas?”", does: "Setiap brand punya workspace dan data yang terpisah." },
];

export const STEPS = [
  { title: "Hubungkan channel", text: "Masuk dengan Facebook untuk WhatsApp resmi, Instagram, dan Page. Untuk Telegram, tempel token bot." },
  { title: "Isi pengetahuan AI", text: "Unggah PDF, Word, atau Excel, ambil teks dari website Anda, atau ketik tanya jawab sendiri." },
  { title: "Uji, lalu nyalakan", text: "Coba tanya AI sebelum dipakai pelanggan. Balas otomatis bisa dinyalakan per akun." },
];

/** Answers checked against the engine and web code on 2026-12-23. */
export const QUESTIONS = [
  { q: "WhatsApp yang dipakai resmi atau tidak?", a: "Resmi, lewat WhatsApp Business Platform dari Meta. Anda perlu akun WhatsApp Business dan metode pembayaran aktif di Meta." },
  { q: "Apakah ada biaya lain selain paket?", a: "Meta mengenakan biaya untuk pesan template WhatsApp, misalnya promo. Biaya itu di luar harga paket ChatCepat. Kalau kuota AI kurang, Anda bisa membeli tambahan dari halaman tagihan." },
  { q: "Dari mana AI tahu jawabannya?", a: "Dari dokumen, tanya jawab, dan katalog yang Anda isi. Kalau jawabannya tidak ada di sana, AI bilang akan dicek dulu dan pertanyaannya dicatat untuk Anda. Keluhan dan tawar-menawar diteruskan ke tim." },
  { q: "Apa itu kuota AI, dan bagaimana kalau habis?", a: "Kuota dihitung dalam token, yaitu banyaknya teks yang dibaca dan ditulis AI. Kuota terisi lagi setiap awal bulan. Kalau habis lebih cepat, chat diteruskan ke tim dan pelanggan diminta menunggu sebentar." },
  { q: "Setelah masa coba selesai, bagaimana?", a: "Pilih paket yang sesuai untuk melanjutkan. Fitur khusus Pro, seperti alur otomatis dan katalog, terkunci sampai Anda memilih paket Pro atau Enterprise." },
  { q: "Apakah nomor saya bisa diblokir karena broadcast?", a: "Risikonya ada kalau promo dikirim ke orang yang tidak mau. Karena itu broadcast hanya dikirim ke kontak yang sudah setuju, memakai template yang disetujui WhatsApp, dan berhenti begitu pelanggan membalas STOP." },
  { q: "Siapa yang bisa melihat chat pelanggan saya?", a: "Anggota tim yang Anda undang, sesuai perannya. Bisnis lain tidak bisa membuka data Anda, dan token channel disimpan terenkripsi." },
  { q: "Apa yang perlu disiapkan sebelum mulai?", a: "Untuk Instagram, akun Professional yang tertaut ke Page Facebook. Untuk WhatsApp, akun WhatsApp Business. Untuk Telegram, token dari BotFather. Siapkan juga daftar harga atau tanya jawab untuk AI." },
];

export const SECURITY = [
  { title: "Data tiap bisnis terpisah", text: "Setiap workspace hanya bisa membuka kontak dan chat miliknya sendiri." },
  { title: "Akses channel terenkripsi", text: "Token WhatsApp, Instagram, Facebook, dan Telegram disimpan terenkripsi." },
  { title: "Promo hanya untuk yang setuju", text: "Kontak tanpa persetujuan dilewati saat broadcast dikirim." },
  { title: "Berhenti kapan saja", text: "Pelanggan yang membalas STOP atau BERHENTI langsung keluar dari daftar broadcast." },
];

/** Without ChatCepat, with ChatCepat. */
export const CHANGES = [
  ["Pindah-pindah empat aplikasi", "Semua chat masuk ke satu inbox"],
  ["Menjawab harga dan stok berulang kali", "AI menjawab dari katalog toko"],
  ["Chat malam baru dibalas besok", "Balas otomatis tetap jalan saat toko tutup"],
  ["Tidak jelas siapa yang membalas", "Chat ditugaskan ke anggota tim"],
  ["Komentar “harga kak” terlewat", "Komentar dibalas, lalu lanjut ke DM"],
];

export const TRIAL = "Coba gratis semua fitur Pro, tanpa kartu kredit";

/** Props of the earlier samples that are no longer shown. */
export type OldSampleProps = { logoUrl: string; siteName: string; email: string; plans: SamplePlan[] };
