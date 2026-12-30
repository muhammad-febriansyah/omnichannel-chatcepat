import { userError } from "@/lib/action-error";
// WhatsApp Cloud API — Embedded Signup helper (server-only).
// Flow: tombol "Hubungkan WhatsApp" → FB JS SDK luncurkan Embedded Signup (user pilih/
// buat WABA + nomor) → SDK balikan `code` + sessionInfo (waba_id, phone_number_id) →
// server tukar code jadi business token → subscribe app ke WABA → register nomor →
// simpan channel. Tanpa copy-paste Phone Number ID / token manual.
//
// ENV (server): FB_APP_ID/META_APP_ID, FB_APP_SECRET/META_APP_SECRET.

// Satu sumber versi Graph API untuk semua helper WA di web. Bisa di-override via env.
export const GRAPH_VERSION = process.env.META_GRAPH_VERSION || "v23.0";
export const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;

function appId(): string {
  const v = process.env.FB_APP_ID || process.env.META_APP_ID;
  if (!v) throw userError("FB_APP_ID belum di-set");
  return v;
}
function appSecret(): string {
  const v = process.env.FB_APP_SECRET || process.env.META_APP_SECRET;
  if (!v) throw userError("FB_APP_SECRET belum di-set");
  return v;
}

export async function graphError(res: Response): Promise<never> {
  let msg = `${res.status}`;
  try {
    const j = await res.json();
    msg = j?.error?.message ?? msg;
  } catch {
    /* non-JSON */
  }
  throw userError(`Graph API: ${msg}`);
}

// Tukar code Embedded Signup → business integration system-user token (non-expiring).
// Beda dari OAuth biasa: TANPA redirect_uri.
export async function exchangeWaCode(code: string): Promise<string> {
  const url = new URL(`${GRAPH}/oauth/access_token`);
  url.searchParams.set("client_id", appId());
  url.searchParams.set("client_secret", appSecret());
  url.searchParams.set("code", code);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) await graphError(res);
  const j = (await res.json()) as { access_token: string };
  return j.access_token;
}

// Subscribe app ke WABA → webhook pesan mulai dikirim ke callback gateway.
export async function subscribeWabaToApp(wabaId: string, token: string): Promise<void> {
  const url = new URL(`${GRAPH}/${wabaId}/subscribed_apps`);
  url.searchParams.set("access_token", token);
  const res = await fetch(url, { method: "POST", cache: "no-store" });
  if (!res.ok) await graphError(res);
}

// Register nomor ke Cloud API (wajib supaya bisa kirim). PIN = two-step verification
// 6 digit: untuk nomor baru, PIN ini yang di-set; untuk nomor yang sudah punya 2FA,
// harus sama dengan PIN lama.
export async function registerWaPhone(phoneNumberId: string, token: string, pin: string): Promise<void> {
  const res = await fetch(`${GRAPH}/${phoneNumberId}/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ messaging_product: "whatsapp", pin }),
    cache: "no-store",
  });
  if (!res.ok) await graphError(res);
}

// Info nomor: nama channel (display number + verified name) + status registrasi Cloud API.
// Sekaligus validasi token: token salah / bukan pemilik nomor → Graph error.
export type WaPhoneInfo = {
  displayPhoneNumber: string;
  verifiedName: string;
  platformType: string; // CLOUD_API bila sudah ter-register ke Cloud API
  onBizApp: boolean; // juga dipakai di aplikasi WhatsApp Business (coexistence)
};

export async function getWaPhoneInfo(phoneNumberId: string, token: string): Promise<WaPhoneInfo> {
  const url = new URL(`${GRAPH}/${phoneNumberId}`);
  url.searchParams.set("fields", "display_phone_number,verified_name,platform_type,is_on_biz_app");
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!res.ok) await graphError(res);
  const j = (await res.json()) as { display_phone_number?: string; verified_name?: string; platform_type?: string; is_on_biz_app?: boolean };
  return {
    displayPhoneNumber: j.display_phone_number ?? "",
    verifiedName: j.verified_name ?? "",
    platformType: j.platform_type ?? "",
    onBizApp: j.is_on_biz_app === true,
  };
}

// The name customers see, and the change waiting for Meta's review (if any).
export async function getWaDisplayName(
  phoneNumberId: string,
  token: string,
): Promise<{ name: string; status: string; newName: string; newStatus: string }> {
  const url = new URL(`${GRAPH}/${phoneNumberId}`);
  url.searchParams.set("fields", "verified_name,name_status,new_display_name,new_name_status");
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) await graphError(res);
  const j = (await res.json()) as Record<string, string | undefined>;
  return {
    name: j.verified_name ?? "",
    status: j.name_status ?? "",
    newName: j.new_display_name ?? "",
    newStatus: j.new_name_status ?? "",
  };
}

// Coexistence: Embedded Signup only returns the WABA id, so look up its number.
export async function findBizAppPhone(wabaId: string, token: string): Promise<string> {
  const url = new URL(`${GRAPH}/${wabaId}/phone_numbers`);
  url.searchParams.set("fields", "id,is_on_biz_app");
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!res.ok) await graphError(res);
  const { data = [] } = (await res.json()) as { data?: { id: string; is_on_biz_app?: boolean }[] };
  const found = data.filter((p) => p.is_on_biz_app);
  if (found.length !== 1) throw userError("Nomor dari aplikasi WhatsApp Business belum terbaca. Tunggu sebentar lalu hubungkan lagi.");
  return found[0].id;
}

// Pastikan nomor siap kirim: kalau belum ter-register ke Cloud API, register pakai PIN.
// Nomor yang sudah CLOUD_API dilewati (register ulang tak perlu dan bisa gagal karena PIN).
// Nomor yang juga aktif di aplikasi WhatsApp Business tidak boleh di-register: Meta sudah melakukannya.
export async function ensureWaPhoneRegistered(
  phoneNumberId: string,
  token: string,
  pin: string | undefined,
): Promise<WaPhoneInfo> {
  const info = await getWaPhoneInfo(phoneNumberId, token);
  if (info.platformType === "CLOUD_API" || info.onBizApp) return info;
  if (!pin || !/^\d{6}$/.test(pin)) {
    throw userError("Nomor belum terdaftar di Cloud API. Isi PIN verifikasi dua langkah (6 digit).");
  }
  await registerWaPhone(phoneNumberId, token, pin);
  return { ...info, platformType: "CLOUD_API" };
}
