import "server-only";
import { cookies } from "next/headers";
import { LANG_COOKIE, makeT, parseLang, type Lang, type TFn } from "./core";

export async function getLang(): Promise<Lang> {
  return parseLang((await cookies()).get(LANG_COOKIE)?.value);
}

// Server components: const t = await getT();
export async function getT(): Promise<TFn> {
  return makeT(await getLang());
}
