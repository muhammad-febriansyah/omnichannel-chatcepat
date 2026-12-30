import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, authCookieOptions, verifySession } from "@/lib/auth";
import { can, type Ability, type Role } from "@/lib/rbac";

// Path → ability. Urut dari prefix terpanjang (spesifik dulu).
const GUARDS: { prefix: string; ability: Ability }[] = [
  { prefix: "/channels/connect", ability: "channel.connect" },
  { prefix: "/channels", ability: "channel.view" },
  { prefix: "/settings/users", ability: "user.manage" },
  { prefix: "/settings/business-hours", ability: "flow.manage" },
  { prefix: "/settings/web", ability: "billing.tenant" },
  { prefix: "/billing", ability: "billing.tenant" },
  { prefix: "/referral", ability: "billing.tenant" },
  { prefix: "/contacts", ability: "contact.view" },
  { prefix: "/tags", ability: "contact.manage" },
  { prefix: "/templates", ability: "broadcast.manage" },
  { prefix: "/broadcasts", ability: "broadcast.manage" },
  { prefix: "/flows", ability: "flow.manage" },
  { prefix: "/ai-agent", ability: "knowledge.manage" },
  { prefix: "/dashboard", ability: "report.view" },
  { prefix: "/reports", ability: "report.view" },
  { prefix: "/inbox", ability: "conversation.view_assigned" },
];

// Landing aman per-role (pasti punya ability halaman tujuan → tidak loop).
function landingFor(role: Role): string {
  if (role === "admin") return "/admin"; // admin platform → konsol platform
  return "/dashboard"; // client → dashboard tenant
}

// Referral link (?ref=CODE on any page) is remembered for 30 days so the register
// form can prefill it even if the visitor signs up later. Same rules as lib/referral.ts.
const REF_COOKIE = "cc_ref";
function rememberRef(req: NextRequest, res: NextResponse): NextResponse {
  const code = (req.nextUrl.searchParams.get("ref") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length >= 4 && code.length <= 20) {
    res.cookies.set(REF_COOKIE, code, {
      maxAge: 30 * 86_400,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    });
  }
  return res;
}

// chatcepat.id and www.chatcepat.id both reach this app, but the session cookie belongs to one
// host. Facebook login and payments always return to APP_BASE_URL, so someone signed in on the
// other host would land on /login. Only page loads move; webhooks and form posts stay put.
function canonicalUrl(req: NextRequest): URL | null {
  const base = process.env.APP_BASE_URL;
  const host = req.headers.get("host");
  if (!base || !host || (req.method !== "GET" && req.method !== "HEAD")) return null;
  const url = new URL(base);
  if (host === url.host || host.replace(/^www\./, "") !== url.host.replace(/^www\./, "")) return null;
  // Set the parts one by one: parsed as a whole, a path like //evil.com would become the host.
  url.pathname = req.nextUrl.pathname;
  url.search = req.nextUrl.search;
  return url;
}

// Gate admin panel: wajib login + cek ability per halaman.
export async function middleware(req: NextRequest) {
  const home = canonicalUrl(req);
  if (home) return NextResponse.redirect(home);
  return rememberRef(req, await gate(req));
}

async function gate(req: NextRequest): Promise<NextResponse> {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const valid = await verifySession(token);
  const path = req.nextUrl.pathname;
  const isAuthPage = path === "/login" || path === "/register";
  // Publik tanpa login: landing (/), kontak, lupa/reset password, form opt-in, aset upload, callback Duitku (server-to-server),
  // dan endpoint internal gateway → web (tiap route wajib cek X-Service-Token sendiri).
  const isPublic =
    path === "/" ||
    path.startsWith("/opt-in/") ||
    path === "/privacy" ||
    path === "/terms" ||
    path === "/data-deletion" ||
    path === "/contact" ||
    path === "/forgot-password" ||
    path === "/reset-password" ||
    path.startsWith("/uploads/") ||
    (process.env.NODE_ENV !== "production" && path.startsWith("/preview/")) ||
    path.startsWith("/api/duitku/") ||
    path.startsWith("/api/meta/") ||
    path.startsWith("/api/internal/");

  if (isPublic) return NextResponse.next();

  if (!valid && !isAuthPage) {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  if (valid && isAuthPage && req.nextUrl.searchParams.has("expired")) {
    const res = NextResponse.next();
    res.cookies.set(SESSION_COOKIE, "", authCookieOptions(0));
    return res;
  }
  if (valid && isAuthPage) {
    return NextResponse.redirect(new URL(landingFor(valid.role), req.url));
  }

  // Pisah bidang platform vs tenant.
  if (valid) {
    const isPlatform = path === "/admin" || path.startsWith("/admin/");
    // admin platform god-mode: boleh ke semua halaman (platform + operasional tenant).
    // client tidak boleh masuk /admin.
    if (valid.role !== "admin" && isPlatform) {
      return NextResponse.redirect(new URL(landingFor(valid.role), req.url));
    }

    // Sub-halaman kontak (new/edit/delete/import) = mutasi → butuh contact.manage.
    if (path.startsWith("/contacts/") && !can({ role: valid.role }, "contact.manage")) {
      return NextResponse.redirect(new URL(landingFor(valid.role), req.url));
    }

    // RBAC per halaman (sinkron dgn filter sidebar). Enforcement mutasi tetap di Server Action.
    const guard = GUARDS.find((g) => path === g.prefix || path.startsWith(g.prefix + "/"));
    if (guard && !can({ role: valid.role }, guard.ability)) {
      return NextResponse.redirect(new URL(landingFor(valid.role), req.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.svg|.*\\.png).*)"],
};
