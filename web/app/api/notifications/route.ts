import { NextResponse } from "next/server";
import { getNotifications } from "@/lib/notifications";
import { getSession } from "@/lib/session";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await getNotifications(session), { headers: { "Cache-Control": "no-store" } });
}
