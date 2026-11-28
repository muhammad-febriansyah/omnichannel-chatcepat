"use server";

import { cookies } from "next/headers";
import { LANG_COOKIE, parseLang } from "./core";

// Setting the cookie in a Server Action re-renders the current page with it.
export async function setLang(lang: string) {
  (await cookies()).set(LANG_COOKIE, parseLang(lang), {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
}
