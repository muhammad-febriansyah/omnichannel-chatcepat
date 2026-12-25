import { chromium } from "playwright-core";

export const BASE = "http://localhost:3100";
export const VIEW = { width: 1440, height: 810 };

/** Signed-in page on the demo shop, at twice the pixel density so zooms stay sharp. */
export async function open(scale = 2, extra = {}) {
  const browser = await chromium.launch({ channel: "chrome" });
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: scale, locale: "id-ID", timezoneId: "Asia/Jakarta", reducedMotion: "reduce", ...extra });
  ctx.setDefaultTimeout(8000);
  // Toasts sit over the chat's send button, and the flow minimap covers steps.
  await ctx.addInitScript(() => addEventListener("DOMContentLoaded", () => {
    const style = document.createElement("style");
    style.textContent = "[data-sonner-toaster], .react-flow__minimap { display: none !important }";
    document.head.append(style);
  }));
  const page = await ctx.newPage();
  page.on("crash", () => console.log("page crashed"));
  await page.goto(`${BASE}/login`);
  await page.fill("#email", "sari@ronatas.test");
  await page.fill("#password", "rona-demo-2026");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard", { timeout: 15000 });
  return { browser, ctx, page };
}
