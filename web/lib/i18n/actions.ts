"use server";

import { cookies } from "next/headers";
import { COOKIE_DOMAIN } from "@/lib/auth";
import { LANG_COOKIE, parseLang } from "./core";

// Setting the cookie in a Server Action re-renders the current page with it.
export async function setLang(lang: string) {
  (await cookies()).set(LANG_COOKIE, parseLang(lang), {
    path: "/",
    // Same domain as the session: Facebook login can return to another host (www / apex).
    domain: COOKIE_DOMAIN,
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
}
