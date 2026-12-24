import { NextResponse } from "next/server";
import { verifyCallbackSignature } from "@/lib/duitku";
import { settleOrder } from "@/lib/payments";

// POST from Duitku after a payment. The signature proves the sender; the order is only
// activated after Duitku's own status API confirms it (lib/payments.ts).
export async function POST(req: Request) {
  let form: FormData;
  try { form = await req.formData(); }
  catch { return new NextResponse("Invalid form", { status: 400 }); }
  const get = (key: string) => (form.get(key) ?? "").toString();
  const merchantOrderId = get("merchantOrderId");
  if (!verifyCallbackSignature({ merchantCode: get("merchantCode"), amount: get("amount"), merchantOrderId, signature: get("signature") })) {
    console.error("duitku callback: invalid signature");
    return new NextResponse("Invalid signature", { status: 401 });
  }

  const result = await settleOrder(merchantOrderId, Object.fromEntries(form.entries()));
  if (result === "not_found") return new NextResponse("Order not found", { status: 404 });
  if (result === "mismatch") return new NextResponse("Amount or reference mismatch", { status: 400 });
  if (result === "unavailable" || (get("resultCode") === "00" && result !== "paid")) {
    // Not confirmed yet: an error status asks for another callback. Opening the return or
    // billing page also checks again, so a payment is not lost.
    console.error(`duitku callback ${merchantOrderId}: not confirmed (${result})`);
    return new NextResponse("Not confirmed yet", { status: 503 });
  }
  return new NextResponse("OK", { status: 200 });
}
