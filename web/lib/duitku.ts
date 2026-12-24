import { userError } from "@/lib/action-error";
import crypto from "crypto";

// Duitku POP — createInvoice (hosted checkout page). Docs: https://docs.duitku.com
const ENV = process.env.DUITKU_ENV ?? "sandbox";
const BASE = ENV === "production" ? "https://api-prod.duitku.com" : "https://api-sandbox.duitku.com";
const MERCHANT = process.env.DUITKU_MERCHANT_CODE ?? "";
const API_KEY = process.env.DUITKU_API_KEY ?? "";

const md5 = (s: string) => crypto.createHash("md5").update(s).digest("hex");
const hmac = (s: string) => crypto.createHmac("sha256", API_KEY).update(s).digest("hex");
const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

export function duitkuConfigured(): boolean {
  return Boolean(MERCHANT && API_KEY);
}

export interface CreateInvoiceInput {
  merchantOrderId: string;
  amount: number; // rupiah penuh
  productDetails: string;
  email: string;
  customerName: string;
  callbackUrl: string;
  returnUrl: string;
  expiryMinutes?: number;
}

export interface CreateInvoiceResult {
  reference: string;
  paymentUrl: string;
}

// Buat invoice → balik paymentUrl (halaman bayar Duitku). Signature header SHA256.
export async function createInvoice(input: CreateInvoiceInput): Promise<CreateInvoiceResult> {
  if (!duitkuConfigured()) throw userError("Pembayaran belum dikonfigurasi di server");
  const timestamp = Date.now().toString();
  const signature = sha256(MERCHANT + timestamp + API_KEY);
  const res = await fetch(`${BASE}/api/merchant/createInvoice`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-duitku-signature": signature,
      "x-duitku-timestamp": timestamp,
      "x-duitku-merchantcode": MERCHANT,
    },
    body: JSON.stringify({
      paymentAmount: input.amount,
      merchantOrderId: input.merchantOrderId,
      productDetails: input.productDetails,
      email: input.email,
      customerVaName: input.customerName,
      callbackUrl: input.callbackUrl,
      returnUrl: input.returnUrl,
      expiryPeriod: input.expiryMinutes ?? 60,
    }),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as {
    statusCode?: string;
    statusMessage?: string;
    reference?: string;
    paymentUrl?: string;
  };
  if (!res.ok || data.statusCode !== "00" || !data.paymentUrl || !data.reference) {
    throw userError(data.statusMessage || `Gagal membuat invoice pembayaran (${res.status})`);
  }
  return { reference: data.reference, paymentUrl: data.paymentUrl };
}

export interface TransactionStatus {
  code: "00" | "01" | "02"; // paid | pending | failed or expired
  amount: number;
  reference: string;
}

// Ask Duitku itself what happened to an order. null = no usable answer (network, unknown order).
export async function checkTransaction(merchantOrderId: string): Promise<TransactionStatus | null> {
  if (!duitkuConfigured()) return null;
  // Duitku is moving from MD5 to HMAC-SHA256 signatures; accounts can be on either.
  for (const signature of [hmac(MERCHANT + merchantOrderId), md5(MERCHANT + merchantOrderId + API_KEY)]) {
    try {
      const res = await fetch(`${BASE}/api/merchant/transactionStatus`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ merchantCode: MERCHANT, merchantOrderId, signature }),
        cache: "no-store",
        signal: AbortSignal.timeout(6000),
      });
      const d = (await res.json()) as { merchantOrderId?: string; statusCode?: string; amount?: string | number; reference?: string };
      if (res.ok && d.merchantOrderId === merchantOrderId && (d.statusCode === "00" || d.statusCode === "01" || d.statusCode === "02")) {
        return { code: d.statusCode, amount: Number(d.amount), reference: d.reference ?? "" };
      }
    } catch {
      /* try the other signature, then give up */
    }
  }
  return null;
}

// Verifikasi signature callback Duitku: HMAC-SHA256 (baru) atau MD5 (lama). Tolak kalau
// merchant/sig tak cocok. The signature does not cover resultCode, so it only proves who
// is calling: whether the order is paid comes from checkTransaction.
export function verifyCallbackSignature(p: {
  merchantCode: string;
  amount: string;
  merchantOrderId: string;
  signature: string;
}): boolean {
  if (!duitkuConfigured()) return false;
  if (!p.merchantCode || p.merchantCode !== MERCHANT) return false;
  if (!/^([a-f0-9]{32}|[a-f0-9]{64})$/i.test(p.signature)) return false;
  const signed = MERCHANT + p.amount + p.merchantOrderId;
  const expected = p.signature.length === 64 ? hmac(signed) : md5(signed + API_KEY);
  return crypto.timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(p.signature, "hex"));
}
