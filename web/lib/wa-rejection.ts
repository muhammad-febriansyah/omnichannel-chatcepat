// Why Meta rejected a WhatsApp template (Graph `rejected_reason`) → plain explanation + fixes.
// Text is the Indonesian i18n key; render it through t().
export type WaRejection = { title: string; explanation: string; fixes: string[] };

const CATEGORY: WaRejection = {
  title: "Kategori tidak sesuai isi",
  explanation: "Isi template tidak cocok dengan kategori yang dipilih saat dibuat.",
  fixes: [
    "Pilih MARKETING kalau isinya promo, diskon, penawaran, atau undangan.",
    "Pilih UTILITY hanya untuk info transaksi, mis. status pesanan atau tagihan.",
    "Pilih AUTHENTICATION hanya untuk kode OTP.",
  ],
};

const FORMAT: WaRejection = {
  title: "Format template salah",
  explanation: "Penulisan variabel atau susunan isi pesan tidak sesuai aturan Meta.",
  fixes: [
    "Jangan awali atau akhiri isi pesan dengan variabel.",
    "Beri teks di antara dua variabel, jangan ditulis berdempetan seperti {{1}}{{2}}.",
    "Urutkan nomor variabel tanpa loncat: {{1}}, {{2}}, {{3}}.",
    "Kurangi variabel atau tambah teks kalau isi pesan terlalu pendek.",
  ],
};

const POLICY: WaRejection = {
  title: "Isi melanggar kebijakan WhatsApp",
  explanation: "Meta menilai isi template melanggar kebijakan, misalnya mirip penipuan, mengancam, atau menawarkan produk terlarang.",
  fixes: [
    "Hapus kalimat yang mengancam atau menekan pelanggan.",
    "Jangan minta data sensitif seperti nomor kartu, nomor KTP, atau password.",
    "Hapus janji berlebihan dan klaim yang tidak bisa dibuktikan.",
    "Pastikan produk atau jasanya boleh dijual menurut Kebijakan Perdagangan WhatsApp.",
  ],
};

const UNKNOWN: WaRejection = {
  title: "Meta tidak menyebut alasan khusus",
  explanation: "Template ditolak, tapi Meta tidak mengirim alasan yang spesifik. Periksa hal-hal yang paling sering jadi penyebab.",
  fixes: [
    "Cek email admin Meta Business. Alasan penolakan juga dikirim ke sana.",
    "Pastikan isi dan footer tidak sama persis dengan template lain.",
    "Jangan awali atau akhiri isi pesan dengan variabel.",
    "Pastikan kategori sesuai isi: promo pakai MARKETING, info transaksi pakai UTILITY.",
  ],
};

const REASONS = new Map<string, WaRejection>([
  ["INCORRECT_CATEGORY", CATEGORY],
  ["TAG_CONTENT_MISMATCH", CATEGORY],
  ["INVALID_FORMAT", FORMAT],
  ["ABUSIVE_CONTENT", POLICY],
  ["PROMOTIONAL", POLICY],
  ["SCAM", POLICY],
]);

export function waRejection(reason: string): WaRejection {
  return REASONS.get(reason) ?? UNKNOWN;
}
