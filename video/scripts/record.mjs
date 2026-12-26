// Walks through the demo shop and saves every screen plus where the cursor goes.
// Remotion replays src/recording/*.json, so this file is also the storyboard.
//   node scripts/seed.mjs && node scripts/record.mjs [scene,scene]   (scenes are independent: run several at once)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { BASE, VIEW, open } from "./lib.mjs";

const ROOT = new URL("..", import.meta.url);
const TELEGRAM = new URL("telegram.html", import.meta.url).href;
const only = process.argv[2]?.split(",");
const { browser, page } = await open();
let id, events, n;

// The page runs on localhost; viewers should read the public address.
const publicUrls = () => page.evaluate(() => {
  const fix = (s) => s.replace(/https?:\/\/localhost:\d+/g, "https://chatcepat.id");
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) if (walk.currentNode.nodeValue.includes("localhost")) walk.currentNode.nodeValue = fix(walk.currentNode.nodeValue);
  document.querySelectorAll("input").forEach((i) => { if (i.value.includes("localhost")) i.value = fix(i.value); });
});
const shot = async () => {
  await publicUrls();
  const file = `shots/${id}/${String(n++).padStart(3, "0")}.jpg`;
  await page.screenshot({ path: new URL(`public/${file}`, ROOT).pathname, type: "jpeg", quality: 88 });
  return file;
};
const box = async (l) => {
  const b = await l.boundingBox();
  if (!b) throw new Error(`not visible: ${l}`);
  return b;
};
const push = (e) => events.push(e);
const r = {
  step: (text) => push({ t: "step", text }),
  hold: (s) => push({ t: "hold", s }),
  /** Address shown in the window bar from the next screen on. */
  site: (text) => push({ t: "site", text }),
  async go(path, ms = 1300) { await page.goto(BASE + path); await page.waitForTimeout(ms); push({ t: "show", file: await shot() }); },
  async show(ms = 500) { await page.waitForTimeout(ms); push({ t: "show", file: await shot() }); },
  /** Zoom to an element (or x, y, w, h); null = whole window. */
  async zoom(target, pad = 60) {
    if (!target) return push({ t: "zoom", rect: null });
    const b = Array.isArray(target) ? { x: target[0], y: target[1], width: target[2], height: target[3] } : await box(target);
    push({ t: "zoom", rect: [b.x - pad, b.y - pad, b.width + pad * 2, b.height + pad * 2] });
  },
  async click(l, ms = 900) {
    const before = await box(l);
    await l.scrollIntoViewIfNeeded();
    const b = await box(l);
    if (b.y !== before.y) await r.show(300); // it was off screen: show the scrolled page first
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.click(x, y);
    await page.waitForTimeout(ms);
    push({ t: "click", x, y, file: await shot() });
  },
  async type(l, text) {
    if (await l.inputValue()) await l.fill("");
    await r.click(l, 200);
    const size = Math.max(1, Math.ceil(text.length / 14));
    const files = [];
    for (let i = 0; i < text.length; i += size) { await page.keyboard.type(text.slice(i, i + size)); await page.waitForTimeout(40); files.push(await shot()); }
    push({ t: "frames", kind: "type", files });
  },
  async scroll(dy, at = [840, 500], steps = 28) {
    await page.mouse.move(...at);
    const files = [];
    const ease = (p) => p * p * (3 - 2 * p);
    for (let i = 1; i <= steps; i++) { await page.mouse.wheel(0, dy * (ease(i / steps) - ease((i - 1) / steps))); await page.waitForTimeout(30); files.push(await shot()); }
    push({ t: "frames", kind: "scroll", files });
  },
  /** Remotion moves a cut-out of `from`; the drop itself happens in one go. */
  async drag(from, to) {
    const b = await box(from);
    const pane = page.locator(".react-flow__pane");
    const p = await box(pane);
    await from.dragTo(pane, { targetPosition: { x: to[0] - p.x, y: to[1] - p.y } });
    await page.waitForTimeout(700);
    push({ t: "drag", rect: [b.x, b.y, b.width, b.height], to, file: await shot() });
  },
};
const btn = (name, o = {}) => page.getByRole("button", { name, ...o }).first();
const link = (name) => page.getByRole("link", { name }).first();
const menu = (path) => page.locator(`aside nav a[href="${path}"]`).first();
const useTemplate = (title) => page.getByText(title, { exact: true }).first().locator("xpath=ancestor::*[.//button[contains(.,'Pakai template')]][1]").getByRole("button", { name: "Pakai template" });
const node = (text) => page.locator(".react-flow__node").filter({ hasText: text }).first();

const scenes = {
  async channel() {
    r.step("Buka menu Channel, klik Hubungkan Channel");
    await r.go("/channels");
    await r.click(link("Hubungkan Channel"), 1500);
    r.step("Pilih channel yang dipakai toko Anda");
    await r.zoom([240, 200, 760, 480], 20);
    await r.click(page.locator("main button").filter({ hasText: "Telegram" }).first());
    await r.click(page.locator("main button").filter({ hasText: "Facebook" }).first());
    await r.zoom([990, 170, 440, 480], 10);
    r.hold(0.8);
    r.step("Selesai, semua channel terhubung");
    await r.zoom(null);
    await r.click(menu("/channels"), 1500);
    await r.zoom([250, 90, 1180, 400], 10);
    push({ t: "ding" }); r.hold(1.4);
  },
  async botfather() {
    r.site("Telegram (ilustrasi)");
    r.step("Buka Telegram, cari @BotFather");
    await page.goto(TELEGRAM); await r.show(500);
    await r.zoom([0, 0, 800, 450], 0);
    await r.type(page.locator("#search"), "@BotFather");
    r.hold(0.4);
    await r.click(page.locator("[data-chat=botfather]"), 500);
    const say = async (text) => { await r.type(page.locator("#text"), text); await r.click(btn("Kirim"), 700); push({ t: "pop" }); r.hold(1); };
    r.step("Tekan START, lalu kirim /newbot");
    await r.zoom([440, 250, 1000, 560], 0);
    await r.click(btn("START"), 500); r.hold(0.5);
    await say("/newbot");
    r.step("Tulis nama bot, misalnya nama toko");
    await say("Rona Tas");
    r.step("Tulis username, akhirnya harus bot");
    await say("ronatas_bot");
    r.step("Ketuk token untuk menyalin");
    await r.zoom(page.locator("code"), 150);
    r.hold(0.8);
    await r.click(page.locator("code"), 300);
    push({ t: "ding" }); r.hold(1.2);
    r.step("Jangan bagikan token ke siapa pun");
    r.hold(1.6);
  },
  async telegram() {
    // The demo shop already has a Telegram bot; this scene connects it from scratch.
    const sql = createRequire(new URL("../../web/package.json", import.meta.url))("postgres")("postgresql://demo:demo@127.0.0.1:5434/chatcepat_video", { idle_timeout: 1 });
    await sql`delete from channels where type = 'telegram'`;
    r.step("Di ChatCepat, buka Hubungkan Channel");
    await r.go("/channels");
    await r.click(link("Hubungkan Channel"), 1500);
    r.step("Pilih Telegram, lalu isi nama channel");
    await r.zoom([240, 200, 760, 480], 20);
    await r.click(page.locator("main button").filter({ hasText: "Telegram" }).first());
    await r.zoom([990, 170, 440, 480], 10);
    await r.type(page.locator("main input").nth(0), "Telegram Toko");
    r.step("Tempel token dari BotFather");
    await r.click(page.locator("main input").nth(1), 200);
    await page.keyboard.insertText("7012345678:CONTOH-token-dari-BotFather");
    await r.show(300); r.hold(0.9);
    r.step("Klik Hubungkan, bot langsung aktif");
    await r.click(btn("Hubungkan", { exact: true }), 300);
    await page.waitForURL("**/channels", { timeout: 15000 });
    await page.waitForTimeout(1200);
    push({ t: "zoom", rect: null });
    await r.show(300);
    await r.zoom([250, 90, 1180, 660], 0);
    push({ t: "pop" }); r.hold(1.6);
    r.step("Tes: kirim pesan dari akun Telegram lain");
    push({ t: "zoom", rect: null });
    r.site("Telegram (ilustrasi)");
    await page.goto(`${TELEGRAM}?chat=bot`); await r.show(500);
    await r.zoom([0, 0, 800, 450], 0);
    await r.type(page.locator("#search"), "@ronatas_bot");
    await r.click(page.locator("[data-chat=bot]"), 400);
    await r.zoom([440, 250, 1000, 560], 0);
    await r.click(btn("START"), 400);
    await r.type(page.locator("#text"), "Halo, tas hitam masih ada?");
    await r.click(btn("Kirim"), 500);
    r.hold(0.8);
    r.step("Pesannya masuk ke Inbox ChatCepat");
    const [ch] = await sql`select id, tenant_id from channels where type = 'telegram'`;
    const own = { tenant_id: ch.tenant_id };
    const text = "Halo, tas hitam masih ada?";
    const [who] = await sql`insert into contacts ${sql({ ...own, name: "Galih Ramadhan", external_id: "tg-demo", opt_in_status: "unknown", last_contacted_at: new Date() })} returning id`;
    const [conv] = await sql`insert into conversations ${sql({ ...own, channel_id: ch.id, contact_id: who.id, status: "open", handler: "bot", last_message_at: new Date(), last_message_preview: text, unread_count: 2 })} returning id`;
    await sql`insert into messages ${sql(["/start", text].map((body, i) => ({ ...own, conversation_id: conv.id, channel_id: ch.id, direction: "inbound", sender: "contact", type: "text", body, status: "delivered", provider_message_id: `tg-demo-${i}`, created_at: new Date(Date.now() - 9000 + i * 6000) })))}`;
    push({ t: "zoom", rect: null });
    r.site("chatcepat.id");
    await r.go("/inbox");
    await r.click(page.getByText("Galih Ramadhan").first(), 1500);
    await r.zoom([250, 64, 880, 495], 0);
    push({ t: "ding" }); r.hold(2);
  },
  async inbox() {
    r.step("Semua chat masuk ke satu inbox");
    await r.go("/inbox");
    await r.zoom([0, 50, 847, 476], 0);
    r.hold(1.2);
    r.step("Pakai tab untuk melihat satu channel saja");
    await r.click(btn("Instagram"), 500); r.hold(0.5);
    await r.click(btn("WhatsApp"), 500); r.hold(0.5);
    r.step("Buka chat, lihat jawaban AI");
    await r.click(page.getByText("Rina Wulandari").first(), 1400);
    await r.zoom([560, 64, 880, 500], 0);
    r.hold(1.6);
    r.step("Ambil alih kapan saja");
    await r.zoom([720, 64, 720, 405], 0);
    await r.click(btn("Ambil alih"), 1600);
    r.hold(0.4);
    r.step("Balas langsung dari sini");
    await r.zoom([560, 315, 880, 495], 0);
    await r.type(page.locator("textarea").last(), "Bisa, Kak. Kami kirim sore ini ya!");
    await r.click(btn("Kirim", { exact: true }), 1800);
    push({ t: "ding" }); r.hold(1.1);
    r.step("Atau tugaskan ke anggota tim");
    await r.zoom([720, 64, 720, 405], 0);
    await r.click(btn("Assign"), 500);
    await r.click(page.getByText("Dina CS").last(), 1500);
    r.hold(0.8);
  },
  async komentar() {
    r.step("Pelanggan bertanya di komentar Facebook");
    await page.goto(BASE + "/inbox"); await page.waitForTimeout(800);
    await page.getByText("Hendra Wijaya").first().click();
    await r.show(1400);
    await r.zoom([560, 120, 560, 200], 20);
    r.hold(1.3);
    r.step("Dijawab di postingan, lanjut ke Messenger");
    await r.zoom([800, 210, 640, 260], 10);
    push({ t: "pop" }); r.hold(1.8);
    r.step("Obrolan berlanjut di Messenger");
    await r.zoom([560, 64, 880, 495], 0);
    r.hold(1.2);
  },
  async produk() {
    r.step("Tambah produk beserta fotonya");
    await r.go("/products");
    await r.click(link("Produk Baru"), 1400);
    await r.zoom([250, 150, 900, 506], 0);
    const photo = readFileSync(new URL("public/shop/tas-merah.webp", ROOT));
    // Keep the demo picture out of the app's upload folder.
    await page.route("**/api/products/upload", (x) => x.fulfill({ json: { url: `data:image/webp;base64,${photo.toString("base64")}` } }));
    const add = page.locator("input[type=file]").first();
    const b = await box(add.locator("xpath=.."));
    await add.setInputFiles({ name: "tas.webp", mimeType: "image/webp", buffer: photo });
    await page.waitForTimeout(700);
    push({ t: "click", x: b.x + 48, y: Math.max(b.y, 330), file: await shot() });
    await r.type(page.locator("#name"), "Tas Kanvas Merah");
    await r.type(page.locator("#price"), "199000");
    await r.type(page.locator("#stock"), "12");
    r.step("Simpan, katalog siap dikirim di chat");
    await r.zoom(null);
    await r.scroll(700, [840, 500]);
    await r.click(btn("Simpan Produk"), 2200);
    push({ t: "ding" });
    await r.zoom([250, 90, 1180, 660], 0); r.hold(1.4);
  },
  async pengetahuan() {
    r.step("Isi tanya jawab yang sering muncul");
    await r.go("/flows?tab=pengetahuan");
    await r.scroll(330, [840, 600]);
    await r.click(link("Tambah"), 1400);
    await r.zoom([250, 100, 900, 506], 0);
    await r.type(page.locator("main input").first(), "Bisa kirim hari ini?");
    await r.type(page.locator("main textarea").first(), "Bisa, kalau pesan sebelum jam 15.00.");
    r.step("Simpan, AI langsung memakainya");
    await r.zoom(null);
    await r.click(btn("Simpan", { exact: true }), 2200);
    push({ t: "ding" });
    await r.scroll(330, [840, 600]);
    await r.zoom(page.getByText("Bisa kirim hari ini?").first().locator("xpath=ancestor::*[3]"), 40); r.hold(1.6);
  },
  async flow() {
    r.step("Pilih template alur yang sudah jadi");
    await r.go("/flows?tab=template");
    await r.scroll(420, [840, 600]);
    await r.zoom([830, 100, 610, 480], 10);
    await r.click(useTemplate("Sapa Natural + AI"), 3000);
    r.step("Seret langkah tambahan ke kanvas");
    await r.zoom(null);
    await r.show(300);
    await r.drag(page.locator("[draggable=true]").filter({ hasText: "Kirim Katalog" }).first(), [740, 420]);
    r.hold(0.6);
    r.step("Atur gaya bicara AI");
    await r.click(node("AI Agent"), 1200);
    await r.zoom([1040, 330, 400, 405], 0);
    await r.click(page.getByText("Santai", { exact: true }).first(), 500);
    await r.click(page.getByText("Ramah", { exact: true }).first(), 500);
    r.step("Uji jawabannya sebelum dipakai");
    await r.zoom([1040, 170, 400, 405], 0);
    await r.click(page.getByRole("tab", { name: "Uji AI" }), 700);
    await r.type(page.getByPlaceholder("Tulis pertanyaan pelanggan…"), "Tas hijau masih ada? Ongkir ke Bandung?");
    await r.click(btn("Kirim pertanyaan"), 350);
    await page.locator(".animate-bounce").first().waitFor({ state: "detached", timeout: 40000 });
    r.hold(0.7);
    await r.show(600);
    push({ t: "pop" }); await r.zoom([1040, 330, 400, 405], 0); r.hold(2.6);
    console.log("AI:", (await page.locator("[role=tabpanel]").last().innerText()).slice(0, 500));
  },
  async aktif() {
    r.step("Simpan, lalu aktifkan");
    await page.goto(BASE + "/flows?tab=template"); await page.waitForTimeout(900);
    await useTemplate("Sambutan + Menu Utama").click();
    await page.waitForURL(/flows\/[0-9a-f-]{36}/); await page.waitForTimeout(1500);
    await r.show(800);
    await r.zoom([560, 180, 860, 484], 0); r.hold(1.2);
    await r.zoom(null);
    await r.click(btn("Simpan", { exact: true }), 1200);
    await r.zoom([480, 150, 480, 520], 10);
    await r.click(page.getByRole("radio", { name: /Aktifkan/ }), 1200);
    await r.click(btn("Simpan & aktifkan"), 2600);
    await r.zoom([720, 64, 720, 405], 0);
    push({ t: "ding" }); r.hold(1.3);
  },
  async kontak() {
    r.step("Semua pelanggan tersimpan rapi dengan tag");
    await r.go("/contacts");
    await r.zoom([250, 90, 1180, 660], 0); r.hold(0.9);
    await r.type(page.getByPlaceholder("Cari nama atau telepon"), "Rina");
    r.hold(0.5);
    r.step("Bagikan form opt-in untuk kontak baru");
    await r.zoom(null);
    await r.click(link("Akuisisi"), 1500);
    await r.zoom([250, 260, 1180, 260], 10); r.hold(0.8);
    r.step("Pelanggan mendaftar atas persetujuannya");
    await page.goto(BASE + "/opt-in/rona-tas"); await page.waitForTimeout(900);
    push({ t: "zoom", rect: null });
    await r.show(300);
    await r.zoom([440, 130, 560, 560], 0);
    await r.type(page.locator("form input").nth(0), "Salsa Amalia");
    await r.type(page.locator("form input").nth(1), "081200020001");
    await r.click(page.getByRole("checkbox").first(), 400);
    await r.click(btn("Berlangganan"), 1800);
    push({ t: "ding" }); r.hold(1.2);
  },
  async broadcast() {
    r.step("Mulai dari template broadcast");
    await r.go("/flows?tab=broadcast");
    await r.click(link("Broadcast Baru"), 1600);
    await r.scroll(260, [840, 600]);
    await r.click(useTemplate("Broadcast Promo + Follow-up"), 3000);
    r.step("Pilih nomor pengirim dan tag penerima");
    await r.click(page.locator(".react-flow__node").first(), 1200);
    await r.zoom([1080, 350, 360, 405], 0);
    await r.click(page.locator("[data-slot=select-trigger]").last(), 500);
    await r.click(page.getByRole("option").first(), 700);
    await r.click(btn("#Minat tas kanvas"), 1200);
    r.hold(1);
    r.step("Atur jadwal kirim");
    await r.scroll(420, [1220, 600]);
    await r.click(btn(/^Jadwalkan/), 500);
    await r.click(btn(/^Tanggal kirim/), 500);
    await r.click(page.locator("[data-slot=calendar] td:not([data-outside]) button").filter({ hasText: /^28$/ }), 500);
    r.hold(0.6);
    r.step("Periksa ringkasan, lalu jadwalkan");
    await r.zoom(null);
    await r.click(btn("Simpan", { exact: true }), 1500);
    await r.zoom([480, 120, 480, 560], 10);
    await r.click(page.getByRole("radio", { name: /Jadwalkan/ }), 600);
    r.hold(0.8);
    await r.click(btn("Simpan & jadwalkan"), 2600);
    await r.zoom([720, 64, 720, 405], 0);
    push({ t: "ding" }); r.hold(1);
    r.step("Lihat hasil setiap broadcast");
    push({ t: "zoom", rect: null });
    await page.goto(BASE + "/flows?tab=broadcast"); await page.waitForTimeout(900);
    await r.show(300);
    await r.click(link("Promo Akhir Tahun"), 1600);
    r.hold(1.8);
  },
  async laporan() {
    r.step("Pantau toko dari dashboard");
    await r.go("/dashboard", 2200);
    await r.zoom([250, 60, 1180, 664], 0); r.hold(1.4);
    r.step("Lihat tren pesan dan jam tersibuk");
    await r.zoom(null);
    await r.scroll(620, [840, 500]); await r.show(700); r.hold(1.4);
    await r.scroll(900, [840, 500]); await r.show(700); r.hold(1.4);
    r.step("Laporan percakapan dan kontak");
    await r.click(menu("/reports"), 1800);
    await r.zoom([250, 146, 1180, 664], 0); r.hold(2.2);
  },
  async paket() {
    r.step("Pilih paket sesuai ukuran toko");
    await r.go("/billing");
    await r.scroll(480, [840, 500]); await r.show(300); r.hold(1.6);
    r.step("Ajak bisnis lain, dapat komisi 20%");
    await r.click(menu("/referral"), 1600);
    await r.zoom([250, 90, 1180, 480], 0); r.hold(1.8);
  },
};

for (const [name, run] of Object.entries(scenes)) {
  if (only && !only.includes(name)) continue;
  id = name; events = []; n = 0;
  mkdirSync(new URL("src/recording", ROOT), { recursive: true });
  mkdirSync(new URL(`public/shots/${id}`, ROOT), { recursive: true });
  try { await run(); writeFileSync(new URL(`src/recording/${id}.json`, ROOT), JSON.stringify(events)); console.log("ok", name, n); }
  catch (e) { console.log("FAIL", name, e.message.split("\n").slice(0, 4).join(" | ")); await page.screenshot({ path: new URL(`public/shots/${id}/fail.png`, ROOT).pathname }); }
}
await browser.close();
