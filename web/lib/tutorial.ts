// The tutorial video and its chapters. Times come from `starts` in video/src/timeline.ts
// (frame / 30, just after the transition): update them whenever the video is rendered again.
export const TUTORIAL_VIDEO = "/tutorial/chatcepat.mp4";
export const TUTORIAL_POSTER = "/tutorial/poster.jpg";
export const TUTORIAL_SECONDS = 279;
export const TUTORIAL_HIDE_COOKIE = "cc_tutorial_hidden";

export type TutorialChapter = { at: number; title: string; text: string; href: string };

export const TUTORIAL_CHAPTERS: TutorialChapter[] = [
  { at: 6.3, title: "Hubungkan channel", text: "WhatsApp, Instagram, Facebook, dan Telegram", href: "/channels" },
  { at: 20.1, title: "Buat bot Telegram", text: "Buat bot di @BotFather dan salin tokennya", href: "/channels/connect?type=telegram" },
  { at: 51.6, title: "Hubungkan Telegram", text: "Tempel token, lalu tes kirim pesan", href: "/channels/connect?type=telegram" },
  { at: 87.0, title: "Satu inbox untuk semua", text: "Balas chat, ambil alih dari bot, tugaskan ke tim", href: "/inbox" },
  { at: 111.9, title: "Komentar jadi obrolan", text: "Komentar dijawab, lalu lanjut di chat", href: "/inbox" },
  { at: 122.0, title: "Katalog produk", text: "Tambah produk, foto, harga, dan stok", href: "/products" },
  { at: 140.4, title: "Ajari AI toko Anda", text: "Isi tanya jawab yang dipakai AI", href: "/flows?tab=pengetahuan" },
  { at: 157.6, title: "Balasan otomatis", text: "Pilih template, atur gaya AI, lalu aktifkan", href: "/flows?tab=template" },
  { at: 192.5, title: "Kontak dan opt-in", text: "Tag pelanggan dan form pendaftaran", href: "/contacts" },
  { at: 214.2, title: "Broadcast terjadwal", text: "Kirim promo ke kontak yang setuju", href: "/flows?tab=broadcast" },
  { at: 245.6, title: "Dashboard dan laporan", text: "Pantau chat, jam ramai, dan hasil tim", href: "/reports" },
  { at: 261.8, title: "Paket dan referral", text: "Pilih paket dan ajak bisnis lain", href: "/billing" },
];

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
