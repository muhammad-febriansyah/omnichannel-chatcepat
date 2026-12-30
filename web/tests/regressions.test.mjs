import assert from "node:assert/strict";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import ts from "typescript";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { pgTable, text, integer, timestamp, uuid, jsonb } from "drizzle-orm/pg-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);

// Execute actual TypeScript modules with narrow service boundaries injected.
function loadTS(file, mocks = {}) {
  const filename = path.resolve(root, file);
  const source = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const loadedModule = { exports: {} };
  const localRequire = (name) => {
    if (name in mocks) return mocks[name];
    if (name === "server-only") return {};
    if (name.startsWith("./") || name.startsWith("../") || name.startsWith("@/")) {
      const child = name.startsWith("@/") ? path.join(root, name.slice(2)) : path.resolve(path.dirname(filename), name);
      return loadTS(path.relative(root, child + ".ts"), mocks);
    }
    return require(name);
  };
  new Function("require", "module", "exports", source)(localRequire, loadedModule, loadedModule.exports);
  return loadedModule.exports;
}

test("contact normalization retains explicit international country codes", () => {
  const { normalizePhone } = loadTS("lib/phone.ts");
  assert.equal(normalizePhone("0812-3456-789"), "628123456789");
  assert.equal(normalizePhone("+81 9012345678"), "819012345678");
  assert.equal(normalizePhone("0081 9012345678"), "819012345678");
});

test("WA templates are read from each WABA via Graph and tagged per channel", async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), auth: init?.headers?.Authorization });
    return new Response(JSON.stringify({
      data: [
        { id: "1", name: "hello", language: "id", status: "APPROVED", rejected_reason: "NONE", category: "UTILITY",
          components: [{ type: "BODY", text: "Halo {{1}}, pesanan {{2}} {{1}}" }] },
        { id: "2", name: "promo", language: "id", status: "PENDING", category: "MARKETING",
          components: [{ type: "BODY", text: "Promo" }] },
        { id: "3", name: "ditolak", language: "id", status: "REJECTED", rejected_reason: "INVALID_FORMAT", category: "MARKETING",
          components: [{ type: "BODY", text: "{{1}}{{2}}" }] },
      ],
    }), { status: 200 });
  };
  try {
    const wa = loadTS("lib/wa-templates.ts", {
      "./db": { db: { query: { channels: { findMany: async () => [
        { id: "ch1", name: "Toko", credentials: { waba_id: "W1", access_token: "T1" } },
        { id: "ch2", name: "Tanpa WABA", credentials: { phone_number_id: "P2" } },
      ] } } } },
      "./db/schema": { channels: {} },
      "drizzle-orm": { and: () => null, eq: () => null },
      "./channel-crypto": { decryptCreds: (c) => c },
    });
    const res = await wa.listWaTemplates("tenant", { status: "approved" });
    assert.deepEqual(res.errors, []);
    assert.equal(res.templates.length, 1);
    assert.equal(res.templates[0].name, "hello");
    assert.equal(res.templates[0].channelId, "ch1");
    assert.equal(res.templates[0].variableCount, 2);
    assert.equal(res.templates[0].rejectedReason, "");
    assert.equal(calls.length, 1, "channel without WABA credentials must be skipped");
    assert.match(calls[0].url, /\/W1\/message_templates/);
    assert.equal(calls[0].auth, "Bearer T1");
    const rejected = await wa.listWaTemplates("tenant", { status: "REJECTED" });
    assert.equal(rejected.templates[0].rejectedReason, "INVALID_FORMAT");
  } finally { globalThis.fetch = original; }
});

test("a rejected WA template explains Meta's reason, in both languages", () => {
  const { waRejection } = loadTS("lib/wa-rejection.ts");
  const { EN } = loadTS("lib/i18n/en.ts");
  assert.equal(waRejection("TAG_CONTENT_MISMATCH"), waRejection("INCORRECT_CATEGORY"));
  assert.notEqual(waRejection("INVALID_FORMAT"), waRejection("SCAM"));
  // No code, or one Meta adds later, still gets general advice.
  assert.equal(waRejection(""), waRejection("SOMETHING_NEW"));
  for (const code of ["INCORRECT_CATEGORY", "INVALID_FORMAT", "SCAM", ""]) {
    const { title, explanation, fixes } = waRejection(code);
    for (const text of [title, explanation, ...fixes]) assert.ok(EN[text], `missing English: ${text}`);
  }
});

test("session honors current user role, disabled users, and suspended tenants", async () => {
  const pv = createHash("sha256").update("hash-1").digest("hex").slice(0, 16);
  let user = { id: "user", tenantId: "tenant", role: "client", status: "active", name: "Current", email: "current@example.test", passwordHash: "hash-1" };
  let tenant = { id: "tenant", status: "active", name: "Tenant", plan: "basic" };
  const mocks = {
    react: { cache: (fn) => fn },
    "next/headers": { cookies: async () => ({ get: () => ({ value: "old-cookie" }) }) },
    "next/navigation": { redirect: () => { throw new Error("redirect"); } },
    "./auth": { verifySession: async () => ({ sub: "user", role: "admin", tenantId: null, name: "Stale", pv }) },
    "./db": { db: { query: { users: { findFirst: async () => user }, tenants: { findFirst: async () => tenant } } } },
    "./db/schema": { users: { id: "id" }, tenants: { id: "id", createdAt: "createdAt" } },
  };
  const { getSession } = loadTS("lib/session.ts", mocks);
  const active = await getSession();
  assert.equal(active.role, "client");
  assert.equal(active.isPlatformAdmin, false);
  assert.equal(active.name, "Current");
  user = { ...user, status: "disabled" };
  assert.equal(await getSession(), null);
  user = { ...user, status: "active", passwordHash: "hash-2" };
  assert.equal(await getSession(), null, "a changed password ends older sessions");
  user = { ...user, passwordHash: "hash-1" };
  assert.ok(await getSession());
  tenant = { ...tenant, status: "suspended" };
  assert.equal(await getSession(), null);
  user = null;
  assert.equal(await getSession(), null);
});

test("subscription duration preserves annual purchase and existing expiry", () => {
  const { subscriptionExpiry } = loadTS("lib/subscription.ts");
  const now = Date.parse("2026-01-01T00:00:00Z");
  assert.equal(subscriptionExpiry(null, "year", now), "2027-01-01T00:00:00.000Z");
  assert.equal(subscriptionExpiry("2026-02-01T00:00:00Z", "month", now), "2026-03-03T00:00:00.000Z");
});

test("payment callback accepts both Duitku signature kinds and nothing else", async () => {
  const saved = { code: process.env.DUITKU_MERCHANT_CODE, key: process.env.DUITKU_API_KEY, fetch: globalThis.fetch };
  process.env.DUITKU_MERCHANT_CODE = "TEST";
  process.env.DUITKU_API_KEY = "k";
  try {
    const { verifyCallbackSignature, checkTransaction } = loadTS("lib/duitku.ts");
    const verify = (signature, amount = "100") => verifyCallbackSignature({ merchantCode: "TEST", amount, merchantOrderId: "ORDER", signature });
    const md5 = createHash("md5").update("TEST100ORDERk").digest("hex");
    const hmac = createHmac("sha256", "k").update("TEST100ORDER").digest("hex");
    assert.ok(verify(md5) && verify(hmac));
    assert.ok(!verify(md5, "1") && !verify(hmac, "1") && !verify("") && !verify("0".repeat(64)));

    // An account still on MD5 rejects the first request; the answer must be for this order.
    const old = createHash("md5").update("TESTORDERk").digest("hex");
    globalThis.fetch = async (_url, init) => {
      const b = JSON.parse(init.body);
      return b.signature === old ? Response.json({ merchantOrderId: "ORDER", statusCode: "00", amount: "100", reference: "R" }) : new Response("{}", { status: 401 });
    };
    assert.deepEqual(await checkTransaction("ORDER"), { code: "00", amount: 100, reference: "R" });
    assert.equal(await checkTransaction("OTHER"), null);
  } finally {
    globalThis.fetch = saved.fetch;
    if (saved.code === undefined) delete process.env.DUITKU_MERCHANT_CODE; else process.env.DUITKU_MERCHANT_CODE = saved.code;
    if (saved.key === undefined) delete process.env.DUITKU_API_KEY; else process.env.DUITKU_API_KEY = saved.key;
  }
});

test("AI token warning: low at 20% of the allowance, empty at zero, silent without AI", () => {
  const { aiTokenLevel } = loadTS("lib/ai-balance.ts", { "./db": { db: {} }, "./db/schema": {} });
  assert.equal(aiTokenLevel(60_001, 300_000), null);
  assert.equal(aiTokenLevel(60_000, 300_000), "low");
  assert.equal(aiTokenLevel(0, 300_000), "empty");
  assert.equal(aiTokenLevel(0, 0), null);
  assert.equal(aiTokenLevel(10_000, 0, 100_000), "low"); // top-up only
});

test("payment signature fails closed without configured key", () => {
  const prevCode = process.env.DUITKU_MERCHANT_CODE;
  const prevKey = process.env.DUITKU_API_KEY;
  process.env.DUITKU_MERCHANT_CODE = "TEST";
  process.env.DUITKU_API_KEY = "";
  try {
    const { verifyCallbackSignature } = loadTS("lib/duitku.ts");
    const signature = createHash("md5").update("TEST100ORDER").digest("hex");
    assert.equal(verifyCallbackSignature({ merchantCode: "TEST", amount: "100", merchantOrderId: "ORDER", signature }), false);
  } finally {
    if (prevCode === undefined) delete process.env.DUITKU_MERCHANT_CODE; else process.env.DUITKU_MERCHANT_CODE = prevCode;
    if (prevKey === undefined) delete process.env.DUITKU_API_KEY; else process.env.DUITKU_API_KEY = prevKey;
  }
});

test("parallel callbacks activate annual plan once and preserve both renewals", { skip: !process.env.SOCIAL_TEST_DATABASE_URL }, async () => {
  const schema = "payment_test_" + randomUUID().replaceAll("-", "");
  const admin = postgres(process.env.SOCIAL_TEST_DATABASE_URL, { max: 1, onnotice: () => {} });
  await admin.unsafe(`CREATE SCHEMA ${schema}`);
  const client = postgres(process.env.SOCIAL_TEST_DATABASE_URL, { connection: { search_path: schema }, max: 6 });
  const plans = pgTable("plans", { id: uuid().primaryKey(), priceIdr: integer("price_idr"), period: text() });
  const tenants = pgTable("tenants", { id: uuid().primaryKey(), plan: text(), planId: uuid("plan_id"), settings: jsonb(), planExpiresAt: timestamp("plan_expires_at", { withTimezone: true, mode: "string" }), updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }) });
  const orders = pgTable("orders", {
    id: uuid().primaryKey(), tenantId: uuid("tenant_id"), status: text(), amountIdr: integer("amount_idr"), merchantOrderId: text("merchant_order_id"),
    duitkuReference: text("duitku_reference"), tier: text(), period: text(), planName: text("plan_name"), planId: uuid("plan_id"), kind: text(), aiTokens: integer("ai_tokens"), aiValidDays: integer("ai_valid_days"), paymentMethod: text("payment_method"), paidAt: timestamp("paid_at", { withTimezone: true, mode: "string" }), raw: jsonb(), updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }),
  });
  try {
    await client.unsafe("CREATE TABLE tenants (id uuid PRIMARY KEY, plan text, plan_id uuid, settings jsonb, plan_expires_at timestamptz, updated_at timestamptz)");
    await client.unsafe("CREATE TABLE plans (id uuid PRIMARY KEY, price_idr int, period text)");
    await client.unsafe("CREATE TABLE orders (id uuid PRIMARY KEY, tenant_id uuid REFERENCES tenants(id), status text, amount_idr integer, merchant_order_id text UNIQUE, duitku_reference text, tier text, period text, plan_name text, plan_id uuid, kind text, ai_tokens int, ai_valid_days int, payment_method text, paid_at timestamptz, raw jsonb, updated_at timestamptz)");
    const tenantID = randomUUID();
    const startingExpiry = "2030-01-01T00:00:00.000Z";
    await client`INSERT INTO tenants (id, plan, plan_expires_at) VALUES (${tenantID}, 'pro', ${startingExpiry})`;
    for (const id of ["annual", "renewal", "unpaid", "cheap", "down"]) {
      await client`INSERT INTO orders (id, tenant_id, status, amount_idr, merchant_order_id, tier, period) VALUES (${randomUUID()}, ${tenantID}, 'pending', 100, ${id}, 'pro', ${id === "annual" ? "year" : "month"})`;
    }
    const commissions = [];
    const paidAtDuitku = new Set(["annual", "renewal", "cheap"]);
    const { POST } = loadTS("app/api/duitku/callback/route.ts", {
      "next/server": { NextResponse: Response }, "@/lib/db": { db: drizzle(client) },
      "@/lib/db/schema": { orders, tenants, plans }, "@/lib/duitku": {
        verifyCallbackSignature: () => true,
        checkTransaction: async (id) => (id === "down" ? null : { code: paidAtDuitku.has(id) ? "00" : "01", amount: id === "cheap" ? 1 : 100, reference: "" }),
      },
      "@/lib/referral": { recordReferralCommission: async (_tx, order) => { commissions.push(order.id); } },
    });
    const request = (id) => new Request("http://localhost/callback", { method: "POST", body: new URLSearchParams({ merchantOrderId: id, amount: "100", resultCode: "00" }) });
    const responses = await Promise.all([POST(request("annual")), POST(request("annual")), POST(request("renewal"))]);
    assert.deepEqual(responses.map((response) => response.status), [200, 200, 200]);
    const [tenant] = await client`SELECT plan_expires_at FROM tenants WHERE id=${tenantID}`;
    assert.equal(new Date(tenant.plan_expires_at).getTime(), Date.parse(startingExpiry) + 395 * 86400000);
    assert.equal(commissions.length, 2, "one commission call per paid order");
    // A correctly signed "paid" callback is not enough: Duitku itself must confirm it.
    assert.equal((await POST(request("unpaid"))).status, 503);
    assert.equal((await POST(request("down"))).status, 503);
    assert.equal((await POST(request("cheap"))).status, 400);
    const rows = await client`SELECT merchant_order_id AS id, status FROM orders WHERE status <> 'paid' ORDER BY 1`;
    assert.deepEqual(rows.map((r) => [r.id, r.status]), [["cheap", "pending"], ["down", "pending"], ["unpaid", "pending"]]);
    // Changing plans converts the remaining days by price; the pricier plan gets fewer.
    const daysAfter = async (from, to) => {
      const [tenant, planA, planB, id] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
      await client`INSERT INTO plans VALUES (${planA}, ${from.price}, ${from.period})`;
      await client`INSERT INTO tenants (id, plan, plan_id, plan_expires_at) VALUES (${tenant}, ${from.tier}, ${planA}, now() + interval '300 days')`;
      if (from.paid) await client`INSERT INTO orders (id, tenant_id, status, kind, amount_idr, merchant_order_id, tier, period, paid_at) VALUES (${randomUUID()}, ${tenant}, 'paid', 'plan', ${from.paid}, ${randomUUID()}, ${from.tier}, ${from.period}, now())`;
      await client`INSERT INTO orders (id, tenant_id, status, kind, amount_idr, merchant_order_id, tier, period, plan_id) VALUES (${id}, ${tenant}, 'pending', 'plan', 100, ${id}, ${to.tier}, ${to.period}, ${to.same ? planA : planB})`;
      paidAtDuitku.add(id);
      assert.equal((await POST(request(id))).status, 200);
      const [t] = await client`SELECT plan_expires_at FROM tenants WHERE id=${tenant}`;
      return Math.round((new Date(t.plan_expires_at).getTime() - Date.now()) / 86400000);
    };
    const month = (tier, price, extra) => ({ tier, price, period: "month", ...extra });
    assert.equal(await daysAfter(month("basic", 50), month("pro")), 150 + 30, "upgrade at double the price");
    assert.equal(await daysAfter(month("business", 200), month("pro")), 600 + 30, "downgrade at half the price");
    assert.equal(await daysAfter(month("basic", 50, { paid: 25 }), month("pro")), 75 + 30, "the price paid, not the list price");
    assert.equal(await daysAfter(month("pro", 50), month("pro", 0, { same: true })), 300 + 30, "renewal");
    assert.equal(await daysAfter({ tier: "pro", price: 600, period: "year" }, month("pro")), 300 + 30, "yearly to monthly, same tier");
    assert.equal(await daysAfter(month("pro", 25), month("pro")), 75 + 30, "another plan in the same tier");
    assert.equal(await daysAfter(month("enterprise", 0), month("pro")), 300 + 30, "no known price keeps the days");

    paidAtDuitku.add("unpaid"); // the customer pays later: the same order still activates
    assert.equal((await POST(request("unpaid"))).status, 200);
  } finally {
    await client.end();
    await admin.unsafe(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  }
});

test("flow graph compiles menu/condition to engine nodes and validates wiring", () => {
  const fg = loadTS("lib/flow-graph.ts");
  const graph = {
    nodes: [
      { id: "t", type: "trigger", position: { x: 0, y: 0 }, data: { kind: "keyword", keywords: ["halo"] } },
      { id: "m", type: "menu", position: { x: 0, y: 0 }, data: {
        prompt: "Pilih", saveAs: "pilihan", invalidText: "Ulangi",
        options: [{ id: "a", code: "A", label: "Info" }, { id: "b", code: "B", label: "Agen" }] } },
      { id: "c", type: "condition", position: { x: 0, y: 0 }, data: { variable: "pesan", rules: [{ id: "r1", op: "contains", value: "it's" }] } },
      { id: "s", type: "send_text", position: { x: 0, y: 0 }, data: { text: "Info" } },
      { id: "h", type: "handoff", position: { x: 0, y: 0 }, data: {} },
    ],
    edges: [
      { id: "1", source: "t", sourceHandle: "out", target: "m" },
      { id: "2", source: "m", sourceHandle: "opt:a", target: "c" },
      { id: "3", source: "m", sourceHandle: "opt:b", target: "h" },
      { id: "4", source: "c", sourceHandle: "rule:r1", target: "s" },
    ],
  };
  assert.deepEqual(fg.validateGraph(graph), []);
  const { nodes, trigger } = fg.compileGraph(graph);
  assert.equal(trigger, "keyword");
  assert.equal(fg.validateRuntimeNodes(nodes), null);
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  assert.deepEqual(byId.t.trigger, { kind: "keyword", match: ["halo"] });
  assert.equal(byId.m.next, "m__wait");
  assert.equal(byId["m__wait"].normalize, "choice");
  assert.deepEqual(byId["m__branch"].branches.map((b) => [b.if, b.next]), [
    ["pilihan == 'a'", "c"], ["pilihan == 'info'", "c"], ["pilihan == 'b'", "h"], ["pilihan == 'agen'", "h"],
  ]);
  assert.equal(byId["m__invalid"].next, "m", "unconnected 'invalid' loops back to the menu");
  assert.equal(byId.c.branches[0].if, "pesan contains 'its'", "quotes are stripped from literals");
  assert.equal(byId.c.else, null);

  // Unconnected option + orphan node are reported on the right nodes.
  const broken = { ...graph, edges: graph.edges.filter((e) => e.id !== "3" && e.id !== "4") };
  const issues = fg.validateGraph(broken);
  assert.ok(issues.some((i) => i.nodeId === "m" && /disambungkan/.test(i.message)));
  assert.ok(issues.some((i) => i.nodeId === "h" && /tidak tersambung/.test(i.message)));

  // Round trip: runtime → graph → runtime keeps behaviour for legacy flows.
  const legacy = fg.loadGraph({ nodes: [
    { id: "start", type: "trigger", trigger: { kind: "welcome", match: [] }, next: "x" },
    { id: "x", type: "condition", branches: [{ if: "pesan == 'harga'", next: "y" }], else: null },
    { id: "y", type: "send_text", text: "Harga mulai 10rb" },
  ] });
  const again = fg.compileGraph(legacy).nodes;
  assert.equal(fg.validateRuntimeNodes(again), null);
  assert.equal(again.find((n) => n.id === "x").branches[0].next, "y");
  assert.equal(fg.validateRuntimeNodes([{ id: "a", type: "trigger", next: "missing" }]), "Sambungan ke langkah yang tidak ada (a)");
});

test("flow graph: button trigger, tag step and menu buttons compile for the engine", () => {
  const fg = loadTS("lib/flow-graph.ts");
  const graph = {
    nodes: [
      { id: "t", type: "trigger", position: { x: 0, y: 0 }, data: { kind: "button", keywords: ["Mau Daftar Offline"] } },
      { id: "g", type: "add_tag", position: { x: 0, y: 0 }, data: { tags: ["daftar-offline"] } },
      { id: "m", type: "menu", position: { x: 0, y: 0 }, data: {
        prompt: "Pilih sesi", saveAs: "sesi", invalidText: "Ulangi",
        options: [{ id: "a", code: "A", label: "Pagi" }, { id: "b", code: "B", label: "Siang" }] } },
      { id: "h", type: "handoff", position: { x: 0, y: 0 }, data: {} },
    ],
    edges: [
      { id: "1", source: "t", sourceHandle: "out", target: "g" },
      { id: "2", source: "g", sourceHandle: "out", target: "m" },
      { id: "3", source: "m", sourceHandle: "opt:a", target: "h" },
      { id: "4", source: "m", sourceHandle: "opt:b", target: "h" },
    ],
  };
  assert.deepEqual(fg.validateGraph(graph), []);
  const { nodes, trigger } = fg.compileGraph(graph);
  assert.equal(trigger, "button");
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  assert.deepEqual(byId.t.trigger, { kind: "button", match: ["Mau Daftar Offline"] });
  assert.deepEqual(byId.g, { id: "g", type: "add_tag", tags: ["daftar-offline"], next: "m" });
  assert.deepEqual(byId.m.buttons, [{ id: "A", title: "Pagi" }, { id: "B", title: "Siang" }]);
  assert.equal(fg.validateRuntimeNodes(nodes), null);
  const empty = { ...graph, nodes: graph.nodes.map((n) => (n.id === "g" ? { ...n, data: { tags: [] } } : n)) };
  assert.ok(fg.validateGraph(empty).some((i) => i.nodeId === "g"));
});

test("flow AI Agent node carries its own AI settings to the engine and back", () => {
  const fg = loadTS("lib/flow-graph.ts");
  const ai = {
    role: "promosi", tone: "promosi", emoji: "banyak", length: "pendek", greeting: "kak", language: "auto",
    goal: "closing", instructions: "Selalu tawarkan bundling", examples: [{ q: "promo?", a: "Ada kak!" }, { q: "", a: "x" }],
    handoffRules: "", fallbackMessage: "", knowledgeAll: false, documentIds: ["d1"], useCatalog: true, usePromos: true,
  };
  const graph = {
    nodes: [
      { id: "t", type: "trigger", position: { x: 0, y: 0 }, data: { kind: "welcome", keywords: [] } },
      { id: "a", type: "ai_agent", position: { x: 0, y: 0 }, data: { ai } },
    ],
    edges: [{ id: "1", source: "t", sourceHandle: "out", target: "a" }],
  };
  const node = fg.compileGraph(graph).nodes.find((n) => n.id === "a");
  assert.equal(node.ai.tone, "promosi");
  assert.equal(node.ai.knowledge_all, false);
  assert.deepEqual(node.ai.document_ids, ["d1"]);
  assert.equal(node.ai.examples.length, 1, "empty example pairs are dropped");
  const back = fg.loadGraph({ nodes: fg.compileGraph(graph).nodes }).nodes.find((n) => n.id === "a");
  assert.equal(back.data.ai.instructions, "Selalu tawarkan bundling");
  assert.equal(back.data.ai.tone, "promosi");
  // Older AI nodes without settings open with defaults.
  const legacy = fg.loadGraph({ nodes: [{ id: "t", type: "trigger", trigger: { kind: "welcome" }, next: "a" }, { id: "a", type: "ai_agent" }] });
  assert.equal(legacy.nodes.find((n) => n.id === "a").data.ai.tone, "ramah");
});

test("flow AI node modes: channel assistant, chosen assistant, or own settings", () => {
  const fg = loadTS("lib/flow-graph.ts");
  const mk = (data) => ({
    nodes: [
      { id: "t", type: "trigger", position: { x: 0, y: 0 }, data: { kind: "welcome", keywords: [], idleHours: 12 } },
      { id: "a", type: "ai_agent", position: { x: 0, y: 0 }, data },
    ],
    edges: [{ id: "1", source: "t", sourceHandle: "out", target: "a" }],
  });
  const ai = fg.defaultData("ai_agent").ai;
  assert.equal(fg.defaultData("ai_agent").mode, "custom", "new AI steps are configured on the step itself");

  // channel: no ai, no agent_id → engine uses channel.ai_agent_id / tenant default
  const ch = fg.compileGraph(mk({ ai, mode: "channel" })).nodes;
  const chNode = ch.find((n) => n.id === "a");
  assert.equal(chNode.ai, undefined);
  assert.equal(chNode.agent_id, undefined);
  assert.equal(fg.loadGraph({ nodes: ch }).nodes.find((n) => n.id === "a").data.mode, "channel");

  // agent: only agent_id goes to the engine; the display name never does
  const ag = fg.compileGraph(mk({ ai, mode: "agent", agentId: "11111111-1111-4111-8111-111111111111", agentName: "CS" })).nodes;
  const agNode = ag.find((n) => n.id === "a");
  assert.equal(agNode.agent_id, "11111111-1111-4111-8111-111111111111");
  assert.equal(agNode.ai, undefined);
  assert.equal(agNode.agentName, undefined);
  const agBack = fg.loadGraph({ nodes: ag }).nodes.find((n) => n.id === "a").data;
  assert.equal(agBack.mode, "agent");
  assert.equal(agBack.agentId, "11111111-1111-4111-8111-111111111111");
  assert.ok(fg.validateGraph(mk({ ai, mode: "agent" })).some((i) => i.nodeId === "a" && /asisten/i.test(i.message)));

  // custom: own settings incl. business info
  const custom = { ...ai, businessInfo: { ...ai.businessInfo, assistantName: "Rina", businessName: "Toko Mulia" } };
  const cu = fg.compileGraph(mk({ ai: custom, mode: "custom" })).nodes;
  const cuNode = cu.find((n) => n.id === "a");
  assert.deepEqual(cuNode.ai.business_info, { assistant_name: "Rina", business_name: "Toko Mulia" });
  const cuBack = fg.loadGraph({ nodes: cu }).nodes.find((n) => n.id === "a").data;
  assert.equal(cuBack.mode, "custom");
  assert.equal(cuBack.ai.businessInfo.assistantName, "Rina");

  // "Awal percakapan" idle hours survive the round trip
  const trig = cu.find((n) => n.type === "trigger");
  assert.equal(trig.trigger.idle_hours, 12);
  assert.equal(fg.loadGraph({ nodes: cu }).nodes.find((n) => n.type === "trigger").data.idleHours, 12);
  const noIdle = fg.compileGraph({ ...mk({ ai, mode: "channel" }), nodes: [{ id: "t", type: "trigger", position: { x: 0, y: 0 }, data: { kind: "keyword", keywords: ["x"], idleHours: 12 } }, mk({ ai, mode: "channel" }).nodes[1]] });
  assert.equal(noIdle.nodes.find((n) => n.type === "trigger").trigger.idle_hours, undefined, "idle only for welcome");
});

test("assistant presets and business info map cleanly to the engine", () => {
  const o = loadTS("lib/ai-agent-options.ts");
  const cs = o.presetInput("cs");
  assert.equal(cs.role, "cs");
  assert.match(cs.instructions, /\{\{nama_asisten\}\}/);
  assert.equal(cs.isActive, true);
  assert.equal(o.presetInput("kosong").instructions, "", "blank start has no sample prompt");
  for (const p of o.ASSISTANT_PRESETS) assert.ok(o.presetInput(p.id).instructions.length > 20, `${p.id} has a prompt`);
  const info = { ...o.EMPTY_BUSINESS_INFO, assistantName: " Rina ", hours: "08-21" };
  assert.deepEqual(o.businessToEngine(info), { assistant_name: "Rina", hours: "08-21" });
  assert.equal(o.businessFromEngine({ assistant_name: "Rina", hours: 5 }).hours, "");
});

test("flow AI node 'Perlu CS' branch compiles, validates and reloads", () => {
  const fg = loadTS("lib/flow-graph.ts");
  const graph = {
    nodes: [
      { id: "t", type: "trigger", position: { x: 0, y: 0 }, data: { kind: "welcome", keywords: [] } },
      { id: "a", type: "ai_agent", position: { x: 0, y: 0 }, data: { ai: {} } },
      { id: "h", type: "handoff", position: { x: 0, y: 0 }, data: {} },
    ],
    edges: [
      { id: "1", source: "t", sourceHandle: "out", target: "a" },
      { id: "2", source: "a", sourceHandle: "handoff", target: "h" },
    ],
  };
  const handles = fg.outputHandles(graph.nodes[1]).map((h) => h.id);
  assert.deepEqual(handles, ["out", "handoff"]);
  const compiled = fg.compileGraph(graph).nodes;
  const ai = compiled.find((n) => n.id === "a");
  assert.equal(ai.handoff_next, "h");
  assert.equal(ai.next, null);
  assert.equal(fg.validateRuntimeNodes(compiled), null);
  assert.match(fg.validateRuntimeNodes(compiled.map((n) => (n.id === "a" ? { ...n, handoff_next: "zzz" } : n))), /Perlu CS/);
  const back = fg.loadGraph({ nodes: compiled });
  assert.ok(back.edges.some((e) => e.source === "a" && e.sourceHandle === "handoff" && e.target === "h"));
});

test("every flow template builds a valid, compilable graph", () => {
  const tpl = loadTS("lib/flow-templates.ts");
  const fg = loadTS("lib/flow-graph.ts");
  assert.ok(tpl.FLOW_TEMPLATES.length >= 8);
  const ids = new Set();
  for (const t of tpl.FLOW_TEMPLATES) {
    assert.ok(!ids.has(t.id), `duplicate template id ${t.id}`);
    ids.add(t.id);
    const graph = t.build();
    // Broadcast templates need the user's own account/template before they validate.
    const pending = /akun WhatsApp pengirim|Isi pesan broadcast/;
    const issues = fg.validateGraph(graph).filter((i) => !(t.category === "broadcast" && pending.test(i.message)));
    assert.deepEqual(issues, [], `${t.id} has editor issues`);
    const compiled = fg.compileGraph(graph);
    assert.equal(fg.validateRuntimeNodes(compiled.nodes), null, `${t.id} runtime invalid`);
    // Reload keeps every node (templates stay editable).
    assert.equal(fg.loadGraph({ nodes: compiled.nodes, ui: graph }).nodes.length, graph.nodes.length);
  }
  // Welcome templates greet returning customers too; general AI steps follow the channel's assistant.
  for (const id of ["welcome-menu", "natural-greeting-ai", "menu-ai-hybrid"]) {
    const trig = fg.compileGraph(tpl.findTemplate(id).build()).nodes.find((n) => n.type === "trigger");
    assert.equal(trig.trigger.idle_hours, 12, `${id} idle hours`);
  }
  // AI steps carry their own friendly-CS settings (no separate assistant menu needed).
  for (const id of ["ai-faq", "natural-greeting-ai", "menu-ai-hybrid"]) {
    const bot = fg.compileGraph(tpl.findTemplate(id).build()).nodes.find((n) => n.type === "ai_agent");
    assert.ok(bot?.ai, `${id} has its own AI settings`);
    assert.equal(bot.ai.role, "cs");
    assert.equal(bot.ai.tone, "ramah");
    assert.match(bot.ai.instructions, /Customer Service/);
  }
  assert.ok(fg.compileGraph(tpl.findTemplate("ai-complaint").build()).nodes.find((n) => n.type === "ai_agent").ai, "complaint keeps its own style");
  const c2d = tpl.findTemplate("comment-to-dm").build();
  const trig = fg.compileGraph(c2d).nodes.find((n) => n.type === "trigger");
  assert.equal(trig.trigger.kind, "comment");
  assert.ok(trig.trigger.match.includes("info"));
});

test("Excel/CSV import maps columns and rupiah prices", () => {
  const ti = loadTS("lib/table-import.ts");
  for (const [raw, want] of [["Rp150.000", 150000], ["150,000", 150000], ["1.250.000", 1250000], ["150000", 150000], ["150000.0", 150000], ["Rp 99.000", 99000], ["", NaN], ["gratis", NaN]]) {
    assert.ok(Object.is(ti.parseRupiah(raw), want) || ti.parseRupiah(raw) === want, `${raw} → ${ti.parseRupiah(raw)}`);
  }
  const p = ti.rowsToProducts(
    ["Nama Produk", "Harga (Rp)", "Stok", "Kode", "Kategori", "Keterangan"],
    [["Susu Bebelac", "Rp150.000", "12", "SUS-1", "Susu", "0-6 bulan"], ["", "1000", "", "", "", ""], ["Popok", "mahal", "1", "", "", ""], ["Baju", "50.000", "", "", "", ""]],
  );
  assert.deepEqual(p.missing, []);
  assert.deepEqual(p.items[0], { name: "Susu Bebelac", priceIdr: 150000, stock: 12, sku: "SUS-1", category: "Susu", description: "0-6 bulan" });
  assert.equal(p.items[1].stock, 0, "empty stock = 0");
  assert.deepEqual(p.errors.map((e) => e.row), [3, 4], "row numbers match the spreadsheet (header = row 1)");
  assert.deepEqual(ti.rowsToProducts(["Judul", "Nilai"], [["a", "b"]]).missing, ["Nama", "Harga"]);

  const f = ti.rowsToFaqs(["Pertanyaan", "Jawaban"], [["Bisa COD?", "Bisa"], ["ok", "x"], ["Jam buka?", ""]]);
  assert.equal(f.items.length, 1);
  assert.equal(f.errors.length, 2);
  // The downloadable templates import cleanly.
  const csv = (t) => t.trim().split("\n").map((l) => l.match(/("[^"]*"|[^,]+)/g).map((c) => c.replace(/^"|"$/g, "")));
  const [ph, ...pr] = csv(ti.TEMPLATE_CSV.products);
  assert.equal(ti.rowsToProducts(ph, pr).items.length, 2);
  const [fh, ...fr] = csv(ti.TEMPLATE_CSV.faqs);
  assert.equal(ti.rowsToFaqs(fh, fr).items.length, 2);
});

test("disabled flow steps are skipped at runtime and not validated", () => {
  const fg = loadTS("lib/flow-graph.ts");
  const node = (id, type, data, extra = {}) => ({ id, type, position: { x: 0, y: 0 }, data, ...extra });
  const graph = {
    nodes: [
      node("t", "trigger", { kind: "keyword", keywords: ["halo"] }),
      node("a", "send_text", { text: "Pesan A" }),
      node("b", "send_text", { text: "" }, { disabled: true }), // empty text would be an issue if active
      node("c", "send_text", { text: "Pesan C" }),
    ],
    edges: [
      { id: "1", source: "t", sourceHandle: "out", target: "a" },
      { id: "2", source: "a", sourceHandle: "out", target: "b" },
      { id: "3", source: "b", sourceHandle: "out", target: "c" },
    ],
  };
  const compiled = fg.compileGraph(graph).nodes;
  assert.equal(compiled.find((n) => n.id === "b"), undefined, "disabled step is not sent to the engine");
  assert.equal(compiled.find((n) => n.id === "a").next, "c", "flow continues after the disabled step");
  assert.equal(fg.validateRuntimeNodes(compiled), null);
  assert.ok(!fg.validateGraph(graph).some((i) => i.nodeId === "b"), "disabled step is not validated");

  // First step off → the trigger jumps over it; last step off → the path ends there.
  const firstOff = { ...graph, nodes: graph.nodes.map((n) => (n.id === "a" ? { ...n, disabled: true } : n)) };
  assert.equal(fg.compileGraph(firstOff).nodes.find((n) => n.id === "t").next, "c");
  const lastOff = { ...graph, nodes: graph.nodes.map((n) => (n.id === "c" ? { ...n, disabled: true } : n.id === "b" ? { ...n, disabled: false } : n)) };
  assert.equal(fg.compileGraph(lastOff).nodes.find((n) => n.id === "b").next, null);
  // The canvas keeps the flag (saved in definition.ui) so the step can be turned back on.
  assert.equal(fg.loadGraph({ nodes: compiled, ui: graph }).nodes.find((n) => n.id === "b").disabled, true);
});

test("one account, one flow: conflicts and taken accounts", () => {
  const fc = loadTS("lib/flow-conflicts.ts");
  const flow = (id, kind, channels = []) => ({ id, name: id, kind, channels });
  const name = (id) => `"${id}"`;
  const others = [flow("sambutan", "welcome", ["wa1"]), flow("promo", "broadcast", ["wa3"])];

  // Any trigger on a used account clashes; another account is free.
  for (const kind of ["welcome", "keyword", "button", "fallback", "comment"]) {
    assert.equal(fc.findFlowConflicts(flow("new", kind, ["wa1"]), others, name)[0].account, '"wa1"', kind);
    assert.equal(fc.findFlowConflicts(flow("new", kind, ["wa2"]), others, name).length, 0, kind);
  }
  assert.match(fc.conflictMessage(fc.findFlowConflicts(flow("new", "keyword", ["wa1"]), others, name)[0]), /sambutan/);
  // A flow from before this rule without an account still holds every account.
  assert.equal(fc.findFlowConflicts(flow("new", "keyword", ["wa9"]), [flow("lama", "fallback")], name)[0].account, '"wa9"');
  // A flow never conflicts with itself; broadcasts neither take nor need a free account.
  assert.equal(fc.findFlowConflicts(flow("sambutan", "welcome", ["wa1"]), others, name).length, 0);
  assert.equal(fc.findFlowConflicts(flow("new", "welcome", ["wa3"]), others, name).length, 0);
  assert.equal(fc.findFlowConflicts(flow("b", "broadcast", ["wa1"]), others, name).length, 0);

  // Picker: accounts held by another flow.
  assert.deepEqual([...fc.takenAccounts(others)], [["wa1", "sambutan"]]);
  assert.equal(fc.takenAccounts([flow("lama", "fallback")]).get("*"), "lama");

  // Trigger info is read from the saved runtime trigger node.
  const info = fc.triggerInfo({ id: "x", name: "X", trigger: "keyword", definition: { nodes: [{ type: "trigger", trigger: { kind: "fallback", channels: ["wa1"] } }] } });
  assert.deepEqual([info.kind, info.channels], ["fallback", ["wa1"]]);
});

test("broadcast flow: trigger + first message compile with per-button branches", () => {
  const fg = loadTS("lib/flow-graph.ts");
  const msgData = {
    ...fg.defaultData("broadcast_message"),
    template: "promo_nov",
    language: "id",
    headerFormat: "NONE",
    params: [{ id: "p1", source: "contact_name", value: "", fallback: "Kak" }],
    buttons: [
      { id: "b1", index: 0, text: "Mau" },
      { id: "b2", index: 2, text: "Nanti" },
    ],
  };
  const graph = {
    nodes: [
      { id: "t", type: "trigger", position: { x: 0, y: 0 }, data: { kind: "broadcast", keywords: [], channels: ["wa1"], tags: ["vip"], scheduleAt: "2026-12-01T02:00:00.000Z" } },
      { id: "m", type: "broadcast_message", position: { x: 0, y: 0 }, data: msgData },
      { id: "yes", type: "send_text", position: { x: 0, y: 0 }, data: { text: "Siap" } },
      { id: "cs", type: "handoff", position: { x: 0, y: 0 }, data: {} },
    ],
    edges: [
      { id: "1", source: "t", sourceHandle: "out", target: "m" },
      { id: "2", source: "m", sourceHandle: "btn:b1", target: "yes" },
      { id: "3", source: "m", sourceHandle: "out", target: "cs" },
    ],
  };
  assert.deepEqual(fg.validateGraph(graph), []);
  const { nodes, trigger } = fg.compileGraph(graph);
  assert.equal(trigger, "broadcast");
  const t = nodes.find((n) => n.type === "trigger");
  assert.deepEqual(t.trigger.tags, ["vip"]);
  assert.equal(t.trigger.schedule_at, "2026-12-01T02:00:00.000Z");
  const m = nodes.find((n) => n.type === "broadcast_message");
  assert.deepEqual(m.buttons.map((b) => [b.index, b.next]), [[0, "yes"], [2, null]]);
  assert.equal(m.next, "cs");
  assert.equal(m.template.name, "promo_nov");
  assert.equal(fg.validateRuntimeNodes(nodes), null);
  // Reload keeps the button branch wiring.
  const back = fg.loadGraph({ nodes });
  const bm = back.nodes.find((n) => n.type === "broadcast_message");
  assert.equal(bm.data.buttons.length, 2);
  assert.ok(back.edges.some((e) => e.source === "m" && e.sourceHandle.startsWith("btn:") && e.target === "yes"));

  // First step must be the broadcast message, and only one account.
  const bad = { ...graph, nodes: graph.nodes.map((n) => (n.id === "t" ? { ...n, data: { ...n.data, channels: [] } } : n)) };
  assert.ok(fg.validateGraph(bad).some((i) => /akun WhatsApp/.test(i.message)));
  const wrongFirst = { ...graph, edges: [{ id: "1", source: "t", sourceHandle: "out", target: "yes" }] };
  assert.ok(fg.validateGraph(wrongFirst).some((i) => /Pesan Broadcast/.test(i.message)));
});

test("broadcast schedule input is WIB", () => {
  const bf = loadTS("lib/broadcast-flow.ts");
  assert.equal(bf.wibInputToIso("2026-11-08T09:00"), "2026-11-08T02:00:00.000Z");
  assert.equal(bf.isoToWibInput("2026-11-08T02:00:00.000Z"), "2026-11-08T09:00");
  assert.equal(bf.wibInputToIso("bad"), null);
  assert.equal(
    bf.previewTemplateBody("Hai {{1}}, promo {{2}}", [
      { source: "contact_name", value: "", fallback: "" },
      { source: "static", value: "20%", fallback: "" },
    ]),
    "Hai [Nama kontak], promo 20%",
  );
  // Templates with variables we cannot fill are blocked before Meta rejects every message.
  const unfillable = (x) => bf.hasUnfillableVars({ body: "Halo {{1}}", headerText: "", buttons: [], ...x });
  assert.equal(unfillable({}), false);
  assert.equal(unfillable({ headerText: "Promo {{1}}" }), true);
  assert.equal(unfillable({ buttons: [{ url: "https://toko.id/{{1}}" }] }), true);
  assert.equal(unfillable({ body: "Halo {{nama}}" }), true);
  // The broadcast page shows what was sent, not the raw template.
  assert.equal(
    bf.broadcastText("Halo {{1}}, diskon {{2}}", { body: [{ source: "contact_name", value: "", fallback: "Kak" }, { source: "static", value: "20%", fallback: "Kak" }] }),
    "Halo [Nama kontak], diskon 20%",
  );
  assert.equal(bf.broadcastText("Halo {{nama}}", {}), "Halo [Nama kontak]");
  // Each variable is shown inside its own sentence, with the other parts already filled.
  const params = [{ source: "contact_name", value: "", fallback: "" }, { source: "static", value: "", fallback: "" }];
  assert.deepEqual(bf.variableContext("Hai {{1}},\n\nDiskon *{{2}}*. Kode {{3}}", 2, [...params, params[1]]), { before: "Hai [Nama kontak], Diskon ", after: ". Kode ___" });
  assert.deepEqual(bf.variableContext(`${"kata ".repeat(20)}{{2}} ${"akhir ".repeat(20)}`, 2, params).after.at(-1), "…");
  assert.deepEqual(bf.variableContext("Halo", 1, params), { before: "", after: "" });
});

test("comment reply nodes only make sense under a comment trigger", () => {
  const fg = loadTS("lib/flow-graph.ts");
  const graph = {
    nodes: [
      { id: "t", type: "trigger", position: { x: 0, y: 0 }, data: { kind: "keyword", keywords: ["x"], channels: ["ch1"] } },
      { id: "r", type: "reply_comment", position: { x: 0, y: 0 }, data: { texts: ["hai"] } },
    ],
    edges: [{ id: "1", source: "t", sourceHandle: "out", target: "r" }],
  };
  assert.ok(fg.validateGraph(graph).some((i) => i.nodeId === "r" && /Komentar/.test(i.message)));
  const trig = fg.compileGraph(graph).nodes.find((n) => n.type === "trigger");
  assert.deepEqual(trig.trigger.channels, ["ch1"], "account filter is compiled for the engine");
  assert.equal(trig.trigger.posts, undefined, "post filter only for comment triggers");
});

test("stale page after a deploy gets a reload hint instead of the raw Next.js error", () => {
  const { errorMessage, isStaleDeploy, STALE_DEPLOY_MESSAGE } = loadTS("lib/action-error.ts");
  const e = new Error('Server Action "60ba30c41d4c35ae9927a1ac944bc6a13c6b8602c9" was not found on the server. Read more: https://nextjs.org/docs/messages/failed-to-find-server-action');
  assert.equal(isStaleDeploy(e), true);
  assert.equal(errorMessage(e), STALE_DEPLOY_MESSAGE);
  assert.equal(isStaleDeploy(new Error("Nama flow wajib diisi")), false);
});

test("server action errors stay readable in production (digest round trip)", () => {
  const { userError, errorMessage } = loadTS("lib/action-error.ts");
  const err = userError("Email sudah terdaftar");
  // Simulate what the browser receives in production: masked message, digest kept.
  const masked = new Error("The specific message is omitted in production builds to avoid leaking sensitive details.");
  masked.digest = err.digest;
  assert.equal(errorMessage(masked), "Email sudah terdaftar");
  const unknown = new Error("The specific message is omitted in production builds to avoid leaking sensitive details.");
  unknown.digest = "123456";
  assert.match(errorMessage(unknown), /Terjadi kesalahan di server/);
  assert.equal(errorMessage("x"), undefined);
});

test("self-signup creates a 14-day Pro trial that payment clears", () => {
  const src = readFileSync(path.resolve(root, "lib/actions.ts"), "utf8");
  const reg = src.slice(src.indexOf("export async function register("), src.indexOf("export async function logout("));
  assert.match(reg, /plan: "pro"/);
  assert.match(reg, /TRIAL_DAYS \* 86_400_000/);
  assert.match(reg, /settings: \{ trial: true \}/);
  assert.match(src, /const TRIAL_DAYS = 14;/);
  const cb = readFileSync(path.resolve(root, "lib/payments.ts"), "utf8");
  assert.match(cb, /trial: false/, "paying ends the trial");
});

test("chat attachments: only safe file types, WhatsApp-sized limits", () => {
  const a = loadTS("lib/chat-attachments.ts");
  const mimes = Object.keys(a.CHAT_MIME);
  for (const bad of ["text/html", "image/svg+xml", "application/javascript", "application/x-msdownload"]) {
    assert.ok(!mimes.includes(bad), `${bad} must not be uploadable`);
  }
  assert.equal(a.attachmentKind("image/png"), "image");
  assert.equal(a.attachmentKind("application/pdf"), "document");
  assert.equal(a.CHAT_MAX_BYTES.image, 5 * 1024 * 1024);
  assert.equal(a.formatBytes(1536), "2 KB");
});

// Tenant isolation: every domain table referenced in the dashboard SQL must carry a
// `<alias>.tenant_id = ${t}` filter in the same query (joins included), so one
// tenant's dashboard can never count another tenant's rows.
test("tenant dashboard: every table alias is filtered by tenant_id", () => {
  const src = readFileSync(path.join(root, "lib/tenant-dashboard.ts"), "utf8");
  // Drop tiny nested templates (sql`m.created_at`, sql``) so each query block parses whole.
  const flat = src.replace(/sql`[\w.]*`/g, "X");
  const blocks = flat.match(/sql`[\s\S]*?`/g) ?? [];
  const TABLES = "messages|conversations|contacts|channels|broadcasts|broadcast_recipients|ai_usage|users";
  const ref = new RegExp(`\\b(?:from|join)\\s+(${TABLES})\\s+(?:as\\s+)?([a-z_]+)`, "gi");
  let checked = 0;
  for (const block of blocks) {
    for (const [, table, alias] of block.matchAll(ref)) {
      checked++;
      assert.ok(
        new RegExp(`\\b${alias}\\.tenant_id\\s*=\\s*\\$\\{t\\}`).test(block),
        `${table} ${alias} is not filtered by ${alias}.tenant_id = \${t} in:\n${block.slice(0, 200)}`,
      );
    }
    // Tables must always be aliased, otherwise the rule above cannot see them.
    assert.ok(!new RegExp(`\\b(?:from|join)\\s+(${TABLES})\\s*(?:where|on|\\)|$)`, "i").test(block), `unaliased table in:\n${block.slice(0, 200)}`);
  }
  assert.ok(checked >= 20, `expected many table references, found ${checked}`);
  // The tenant id must come from the caller (session), never from URL filters.
  assert.match(src, /export async function loadTenantDashboard\(tenantId: string, f: DashboardFilters\)/);
  const page = readFileSync(path.join(root, "app/(app)/dashboard/page.tsx"), "utf8");
  assert.match(page, /loadTenantDashboard\(session\.tenantId/);
});

test("tenant dashboard: URL filters are whitelisted", () => {
  const mod = loadTS("lib/tenant-dashboard.ts", { "@/lib/db": { db: {} }, "drizzle-orm": { sql: () => ({}) } });
  assert.deepEqual(mod.parseFilters({ range: "30d", ch: "instagram" }), { range: "30d", days: 30, channel: "instagram" });
  assert.deepEqual(mod.parseFilters({ range: "1; drop table", ch: "x' or 1=1" }), { range: "7d", days: 7, channel: null });
  assert.deepEqual(mod.parseFilters({}), { range: "7d", days: 7, channel: null });
});

test("meta signed_request: valid signature parses, tampering is rejected", async () => {
  const { createHmac } = await import("node:crypto");
  const mod = loadTS("lib/meta-signed-request.ts");
  const secret = "app-secret";
  const b64u = (buf) => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const sign = (obj, key = secret) => {
    const payload = b64u(JSON.stringify(obj));
    return `${b64u(createHmac("sha256", key).update(payload).digest())}.${payload}`;
  };
  const good = sign({ algorithm: "HMAC-SHA256", user_id: "123", issued_at: 1700000000 });
  assert.deepEqual(mod.parseSignedRequest(good, secret), { user_id: "123", algorithm: "HMAC-SHA256", issued_at: 1700000000 });
  assert.equal(mod.parseSignedRequest(sign({ algorithm: "HMAC-SHA256", user_id: "123" }, "other"), secret), null, "wrong secret");
  const [sig, payload] = good.split(".");
  const forged = `${sig}.${b64u(JSON.stringify({ algorithm: "HMAC-SHA256", user_id: "999" }))}`;
  assert.equal(mod.parseSignedRequest(forged, secret), null, "payload swapped");
  assert.equal(mod.parseSignedRequest(`${sig}.${payload}.x`, secret), null);
  assert.equal(mod.parseSignedRequest(good, ""), null, "no secret configured");
  assert.equal(mod.parseSignedRequest(sign({ algorithm: "none", user_id: "1" }), secret), null);
  const code = mod.confirmationCode("123", 1700000000, secret);
  assert.match(code, /^DEL-[0-9A-F]{12}$/);
  assert.equal(code, mod.confirmationCode("123", 1700000000, secret));
});

test("signed-out visitors can open forgot/reset password but not the dashboard", async () => {
  const { NextRequest } = require("next/server");
  const { middleware } = loadTS("middleware.ts", {
    "@/lib/auth": { SESSION_COOKIE: "s", verifySession: async () => null },
  });
  const location = async (p) => (await middleware(new NextRequest(`https://app.test${p}`))).headers.get("location");
  assert.equal(await location("/forgot-password"), null);
  assert.equal(await location("/reset-password?token=x"), null);
  assert.equal(await location("/dashboard"), "https://app.test/login");
});

test("public branding falls back to static assets fast when the database hangs", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  let queries = 0;
  let query = () => new Promise(() => {});
  const { getPublicWebSettings } = loadTS("lib/web-settings-server.ts", {
    "next/cache": { unstable_cache: (fn) => fn },
    "./db": { db: { query: { platformSettings: { findFirst: () => (queries++, query()) } } } },
    "./db/schema": { platformSettings: {}, tenants: {} },
    "drizzle-orm": { eq: () => null },
    "./session": {},
  });
  const first = getPublicWebSettings();
  t.mock.timers.tick(3_000);
  assert.equal((await first).logoUrl, "/logo.png");
  assert.equal((await getPublicWebSettings()).faviconUrl, "/icon.png");
  assert.equal(queries, 1, "no new query while the database is known to be down");

  t.mock.timers.tick(30_000);
  query = async () => ({ webSettings: { logoUrl: "/uploads/a.png" } });
  const ws = await getPublicWebSettings();
  assert.equal(ws.logoUrl, "/uploads/a.png");
  assert.equal(ws.faviconUrl, "/uploads/a.png");
});

test("the sidebar help link uses WhatsApp, then phone, then email", () => {
  const { supportLink, DEFAULT_WEB_SETTINGS: d } = loadTS("lib/web-settings.ts");
  const ws = (whatsapp, phone, email) => ({ ...d, siteName: "ChatCepat", social: { ...d.social, whatsapp }, contact: { ...d.contact, phone, email } });
  assert.equal(supportLink(ws("0812-3456-789", "021 555", "a@example.test")), "https://wa.me/628123456789?text=Halo%20ChatCepat%2C%20saya%20butuh%20bantuan");
  assert.equal(supportLink(ws("", "021 555", "a@example.test")), "tel:021555");
  assert.equal(supportLink(ws("", "", "a@example.test")), "mailto:a@example.test");
  assert.equal(supportLink(ws("", "", "")), null);
});

test("deleteUpload only removes files in the owner's folder", async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "uploads-"));
  const before = process.env.UPLOAD_DIR;
  process.env.UPLOAD_DIR = dir;
  t.after(() => {
    if (before === undefined) delete process.env.UPLOAD_DIR;
    else process.env.UPLOAD_DIR = before;
    rmSync(dir, { recursive: true });
  });
  for (const f of ["a/products/own.png", "b/logo.png", "ab/logo.png"]) {
    mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    writeFileSync(path.join(dir, f), "x");
  }
  const { deleteUpload } = loadTS("lib/uploads.ts");
  for (const url of ["/uploads/b/logo.png", "/uploads/ab/logo.png", "/uploads/a/../b/logo.png"]) await deleteUpload(url, "a");
  assert.ok(existsSync(path.join(dir, "b/logo.png")) && existsSync(path.join(dir, "ab/logo.png")));
  await deleteUpload("/uploads/a/products/own.png", "a");
  assert.ok(!existsSync(path.join(dir, "a/products/own.png")));
});

test("inbox thread loads the newest 200 messages, oldest first", async () => {
  const all = Array.from({ length: 250 }, (_, i) => ({ createdAt: i }));
  const { getThread } = loadTS("lib/queries.ts", {
    "drizzle-orm": { and: () => null, eq: () => null, asc: () => "asc", desc: () => "desc" },
    "./db/schema": { conversations: {}, messages: {} },
    "./db": { db: { query: {
      conversations: { findFirst: async () => ({ id: "c" }) },
      messages: { findMany: async ({ orderBy, limit }) => (orderBy[0] === "desc" ? all.toReversed() : all).slice(0, limit) },
    } } },
  });
  const thread = await getThread({ tenantId: "t", role: "client" }, "c");
  assert.equal(thread.length, 200);
  assert.equal(thread[0].createdAt, 50);
  assert.equal(thread.at(-1).createdAt, 249);
});

test("menu badges count unread chats and what nobody answered", { skip: !process.env.SOCIAL_TEST_DATABASE_URL }, async () => {
  const schema = "badge_test_" + randomUUID().replaceAll("-", "");
  const admin = postgres(process.env.SOCIAL_TEST_DATABASE_URL, { max: 1, onnotice: () => {} });
  await admin.unsafe(`CREATE SCHEMA ${schema}`);
  const client = postgres(process.env.SOCIAL_TEST_DATABASE_URL, { connection: { search_path: schema }, max: 1 });
  const mocks = { "./db": { db: drizzle(client) }, "./db/schema": {} };
  const { countWaitingChats } = loadTS("lib/queries.ts", mocks);
  const { countPendingComments } = loadTS("lib/comments.ts", mocks);
  const tenantId = randomUUID();
  const agentId = randomUUID();
  const contactId = randomUUID();
  let clock = Date.parse("2026-01-01T00:00:00Z");
  // Each message: [sender, { status, media }]
  const chat = async (msgs, { tenant = tenantId, status = "open", handler = "bot", agent = null, channel = null, unread = 0 } = {}) => {
    const id = randomUUID();
    await client`INSERT INTO conversations VALUES (${id}, ${tenant}, ${contactId}, ${status}, ${handler}, ${agent}, ${channel}, ${unread})`;
    for (const [sender, m = {}] of msgs) {
      await client`INSERT INTO messages VALUES (${randomUUID()}, ${tenant}, ${id}, ${randomUUID()}, ${sender === "contact" ? "inbound" : "outbound"}, ${sender}, 'x', ${m.media ? JSON.stringify(m.media) : null}::text::jsonb, ${m.status ?? "sent"}, ${new Date((clock += 1000)).toISOString()})`;
    }
  };
  const comment = (id) => ({ media: { comment: { comment_id: id, post_id: "p" } } });
  const answer = (id, status) => ({ status, media: { comment_reply: { comment_id: id, mode: "public" } } });
  try {
    await client.unsafe(`
      CREATE TABLE contacts (id uuid, name text);
      CREATE TABLE conversations (id uuid, tenant_id uuid, contact_id uuid, status text, handler text, assigned_agent_id uuid, channel_id uuid, unread_count int);
      CREATE TABLE channels (id uuid, tenant_id uuid, type text);
      CREATE TABLE messages (id uuid, tenant_id uuid, conversation_id uuid, channel_id uuid, direction text, sender text, body text, media jsonb, status text, created_at timestamptz)`);
    await client`INSERT INTO contacts VALUES (${contactId}, 'Rina')`;
    const owner = { tenantId, id: randomUUID(), role: "client" };
    assert.equal(await countWaitingChats(owner), 0);
    assert.equal(await countPendingComments(owner), 0);

    // Waiting: 7 chats
    await chat([["contact"], ["bot"]], { unread: 3 }); // the bot answered, but nobody opened it yet
    await chat([["contact"], ["contact"]], { agent: agentId }); // two messages, one chat
    await chat([["contact"], ["bot"], ["contact"]]);
    await chat([["contact"], ["agent", { status: "failed" }]]);
    await chat([["contact"], ["system"]]); // a broadcast is not an answer
    await chat([["contact"], ["bot"]], { handler: "agent" }); // handed over, nobody replied yet
    await chat([["contact"], ["bot", answer("c0")]]); // answering a comment does not answer the chat
    // Not waiting
    await chat([["contact"], ["bot"]]);
    await chat([["contact"], ["agent"]], { handler: "agent" });
    await chat([["contact"], ["agent"], ["system"]], { handler: "agent" });
    await chat([["system"]]);
    await chat([["contact"]], { status: "resolved", unread: 1 });
    await chat([["contact"], ["contact", comment("other")]], { tenant: randomUUID() });
    // Comments: c1 waiting, c2 answered, c3's answer was refused
    await chat([["contact", comment("c1")], ["contact", comment("c2")], ["bot", answer("c2", "sent")], ["contact", comment("c3")], ["agent", answer("c3", "failed")]]);

    assert.equal(await countWaitingChats(owner), 7);
    assert.equal(await countPendingComments(owner), 2);
    // The dashboard card can be narrowed to one channel type.
    const telegram = randomUUID();
    await client`INSERT INTO channels VALUES (${telegram}, ${tenantId}, 'telegram')`;
    await chat([["contact"]], { channel: telegram });
    assert.equal(await countWaitingChats(owner), 8);
    assert.equal(await countWaitingChats(owner, "telegram"), 1);
    assert.equal(await countWaitingChats(owner, "instagram"), 0);
    // An agent only sees what is assigned to them.
    const agent = { tenantId, id: agentId, role: "agent" };
    assert.equal(await countWaitingChats(agent), 1);
    assert.equal(await countPendingComments(agent), 0);
    for (let i = 0; i < 100; i++) await chat([["contact"]]);
    assert.equal(await countWaitingChats(owner), 100, "enough to show 99+");
  } finally {
    await client.end();
    await admin.unsafe(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  }
});

test("a revoked session reaches the login page instead of looping", async () => {
  const { NextRequest } = require("next/server");
  const { middleware } = loadTS("middleware.ts", {
    "@/lib/auth": { SESSION_COOKIE: "s", authCookieOptions: () => ({ path: "/", maxAge: 0 }), verifySession: async () => ({ role: "client" }) },
  });
  const res = await middleware(new NextRequest("https://app.test/login?expired=1"));
  assert.equal(res.headers.get("location"), null);
  assert.match(res.headers.get("set-cookie"), /^s=;.*Max-Age=0/);
  assert.equal((await middleware(new NextRequest("https://app.test/login"))).headers.get("location"), "https://app.test/dashboard");
});

test("rate limit counts per window and trusts only the proxy's address", async () => {
  let forwarded = "1.1.1.1, 9.9.9.9, 127.0.0.1";
  const { allowAttempt, clearAttempts, clientIp, allowIp } = loadTS("lib/rate-limit.ts", {
    "next/headers": { headers: async () => new Headers(forwarded ? { "x-forwarded-for": forwarded } : {}) },
  });
  assert.deepEqual([1, 2, 3].map(() => allowAttempt("k", 2, 1000, 0)), [true, true, false]);
  assert.ok(allowAttempt("k", 2, 1000, 1001), "new window");
  clearAttempts("k");
  assert.equal(await clientIp(), "9.9.9.9", "the visitor-supplied left part is ignored");
  assert.ok(await allowIp("x", 1, 1000));
  assert.ok(!(await allowIp("x", 1, 1000)));
  forwarded = "";
  for (let i = 0; i < 5; i++) assert.ok(await allowIp("x", 1, 1000), "no proxy header, no shared bucket");
});

test("uploads are judged by content, not by the claimed type", async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "uploads-"));
  const before = process.env.UPLOAD_DIR;
  process.env.UPLOAD_DIR = dir;
  t.after(() => {
    if (before === undefined) delete process.env.UPLOAD_DIR;
    else process.env.UPLOAD_DIR = before;
    rmSync(dir, { recursive: true });
  });
  const { saveImage } = loadTS("lib/uploads.ts");
  const webp = Buffer.from("RIFF\0\0\0\0WEBPVP8 ", "latin1");
  assert.match(await saveImage(new File([webp], "a.jpg", { type: "image/jpeg" }), "t"), /\.webp$/);
  for (const fake of ["<svg onload=alert(1)>", "\0\0\0\x20ftypavif", ""]) {
    await assert.rejects(saveImage(new File([Buffer.from(fake, "latin1")], "a.png", { type: "image/png" }), "t"));
  }
});

test("a tag broadcast sends its tags to Postgres as one array", async () => {
  const { PgDialect } = require("drizzle-orm/pg-core");
  const { applyFlowBroadcast } = loadTS("lib/flow-broadcast.ts", {
    "./action-error": {}, "./db": {}, "./entitlements": { assertBroadcastQuota: async () => {} }, "./wa-templates": {},
  });
  const filters = [];
  const query = (rows) => ({ from: () => ({ where: (w) => (filters.push(w), Object.assign(Promise.resolve(rows), { orderBy: async () => rows })) }) });
  const tx = { select: (cols) => query(cols.n ? [{ n: 1 }] : []), insert: () => ({ values: async () => {} }) };
  await applyFlowBroadcast(tx, { tenantId: randomUUID() }, randomUUID(), "Promo", "active", { audienceFilter: { tags: ["VIP", "Minat tas kanvas"] } });
  const { sql, params } = new PgDialect().sqlToQuery(filters.at(-1));
  assert.match(sql, /"tags" && \$3\)?$/);
  assert.equal(params.at(-1), '{"VIP","Minat tas kanvas"}');
});

test("tutorial chapters are in order, inside the video, and lead to real pages", () => {
  const { TUTORIAL_CHAPTERS, TUTORIAL_SECONDS, TUTORIAL_VIDEO, TUTORIAL_POSTER } = loadTS("lib/tutorial.ts");
  TUTORIAL_CHAPTERS.forEach((c, i) => {
    assert.ok(c.at > (TUTORIAL_CHAPTERS[i - 1]?.at ?? 0) && c.at < TUTORIAL_SECONDS, c.title);
    assert.ok(existsSync(path.join(root, "app/(app)", c.href.split("?")[0], "page.tsx")), c.href);
  });
  for (const file of [TUTORIAL_VIDEO, TUTORIAL_POSTER]) assert.ok(existsSync(path.join(root, "public", file)), file);
});

test("steps below a condition with many branches do not overlap it", () => {
  const fg = loadTS("lib/flow-graph.ts");
  const branches = Array.from({ length: 12 }, (_, i) => ({ if: `pesan equals 'k${i}'`, next: "b" }));
  const g = fg.loadGraph({
    nodes: [
      { id: "start", type: "trigger", trigger: { kind: "welcome", match: [] }, next: "c" },
      { id: "c", type: "condition", branches, else: "b" },
      { id: "b", type: "send_text", text: "Halo", next: null },
    ],
  });
  const y = Object.fromEntries(g.nodes.map((n) => [n.id, n.position.y]));
  assert.equal(y.c - y.start, 190); // ordinary steps keep the usual spacing
  assert.ok(y.b - y.c >= 404, String(y.b - y.c)); // measured height of a 13-output step
});

test("channel limits lock at the plan total and per type", () => {
  const { channelLimitHit, TIER_DEFAULTS } = loadTS("lib/plan-config.ts");
  const basic = TIER_DEFAULTS.basic.limits; // 2 channels
  assert.equal(channelLimitHit(basic, { telegram: 1 }, "instagram"), null);
  assert.deepEqual(channelLimitHit(basic, { telegram: 1, facebook: 1 }, "instagram"), { scope: "total", max: 2 });
  assert.deepEqual(channelLimitHit(basic, { telegram: 5 }, "telegram"), { scope: "total", max: 2 }); // after a downgrade
  const perType = { ...basic, maxChannels: null, channels: { ...basic.channels, instagram: 1 } };
  assert.deepEqual(channelLimitHit(perType, { instagram: 1 }, "instagram"), { scope: "type", max: 1 });
  assert.equal(channelLimitHit(perType, { instagram: 1, telegram: 9 }, "telegram"), null);
  assert.equal(channelLimitHit(TIER_DEFAULTS.enterprise.limits, { telegram: 99 }, "telegram"), null);
});

test("a WhatsApp-only plan hides the Facebook/Instagram menus, and only what is off", () => {
  const { openFeatures, channelLimitHit, whatsappOnly, resolveEntitlements, TIER_DEFAULTS } = loadTS("lib/plan-config.ts");
  const icon = new Proxy({}, { get: () => () => null });
  const { navFor } = loadTS("lib/nav.ts", { "lucide-react": icon });
  const menus = (features, role = "client") => navFor({ role, features, impersonating: role === "admin" }).flatMap((s) => s.items.map((i) => i.href));
  // Plans saved before Komentar and Postingan existed keep both.
  const old = resolveEntitlements("basic", { limits: { maxChannels: 2 }, featureFlags: { automation: false, broadcast: true }, flowNodes: null, aiTokensMonthly: 1 });
  assert.deepEqual([old.features.comments, old.features.posts], [true, true]);
  const limits = { ...old.limits, channels: { wa_official: null, wa_unofficial: 2, instagram: 0, facebook: 0, telegram: 0 } };
  assert.equal(whatsappOnly(limits), true);
  assert.equal(whatsappOnly(old.limits), false);
  const waOnly = openFeatures({ ...old, limits });
  const shown = menus(waOnly);
  for (const h of ["/comments", "/posts", "/products", "/reports"]) assert.ok(!shown.includes(h), h);
  for (const h of ["/dashboard", "/inbox", "/contacts", "/templates", "/channels", "/billing", "/flows", "/broadcasts"]) assert.ok(shown.includes(h), h);
  assert.ok(!menus({ ...waOnly, automation: true, broadcast: false }).includes("/broadcasts"), "no Broadcast menu without it in the plan");
  assert.ok(!menus({ ...waOnly, broadcast: false }).includes("/flows"));
  // An Instagram account from before the change: its comments stay reachable, new posts do not.
  assert.deepEqual([openFeatures({ ...old, limits }, true).comments, openFeatures({ ...old, limits }, true).posts], [true, false]);
  assert.ok(menus(TIER_DEFAULTS.pro.features).includes("/posts"));
  assert.ok(menus(null, "admin").includes("/posts"));
  assert.deepEqual(channelLimitHit(limits, { telegram: 1, wa_official: 1 }, "instagram"), { scope: "type", max: 0 });
});

test("the catalog step is closed when the plan has no catalog", () => {
  const { openFlowNodes, nodeAllowed, TIER_DEFAULTS } = loadTS("lib/plan-config.ts");
  const all = ["send_text", "send_catalog", "ai_agent"];
  const pro = TIER_DEFAULTS.pro;
  assert.equal(openFlowNodes(pro, all), null);
  const off = { ...pro, features: { ...pro.features, catalog: false } };
  assert.deepEqual(openFlowNodes(off, all), ["send_text", "ai_agent"]);
  assert.deepEqual(openFlowNodes({ ...off, flowNodes: ["send_catalog", "send_text"] }, all), ["send_text"]);
  assert.equal(nodeAllowed(openFlowNodes(off, all), "send_catalog"), false);
});

test("linking an account updates the runtime trigger and the canvas, nothing else", () => {
  const { withTriggerAccount, accountFits } = loadTS("lib/flow-conflicts.ts");
  const def = {
    nodes: [{ id: "start", type: "trigger", trigger: { kind: "keyword", match: ["info"], channels: ["old"] }, next: "a" }, { id: "a", type: "send_text", text: "Halo" }],
    ui: { nodes: [{ id: "start", type: "trigger", data: { kind: "keyword", keywords: ["info"] } }, { id: "a", type: "send_text", data: { text: "Halo" } }], edges: [1] },
  };
  const out = withTriggerAccount(def, "wa1");
  assert.deepEqual(out.nodes[0], { id: "start", type: "trigger", trigger: { kind: "keyword", match: ["info"], channels: ["wa1"] }, next: "a" });
  assert.deepEqual(out.ui.nodes[0].data, { kind: "keyword", keywords: ["info"], channels: ["wa1"] });
  assert.deepEqual([out.nodes[1], out.ui.nodes[1], out.ui.edges], [def.nodes[1], def.ui.nodes[1], [1]]);
  assert.equal(withTriggerAccount({ nodes: [] }, "wa1"), null);
  assert.equal(accountFits("comment", "telegram"), false);
  assert.equal(accountFits("comment", "instagram"), true);
  assert.equal(accountFits("broadcast", "facebook"), false);
  assert.equal(accountFits("broadcast", "wa_official"), true);
  assert.equal(accountFits("keyword", "telegram"), true);
});

test("a number from the WhatsApp Business app is found and never registered again", async () => {
  const wa = loadTS("lib/whatsapp.ts", { "@/lib/action-error": { userError: (m) => new Error(m) } });
  const realFetch = globalThis.fetch;
  const calls = [];
  let reply;
  globalThis.fetch = async (url, init) => {
    calls.push(`${init?.method ?? "GET"} ${new URL(url).pathname.split("/").slice(2).join("/")}`);
    return Response.json(reply);
  };
  try {
    reply = { data: [{ id: "1" }, { id: "2", is_on_biz_app: true }] };
    assert.equal(await wa.findBizAppPhone("9", "t"), "2");
    reply = { data: [{ id: "1" }] };
    await assert.rejects(() => wa.findBizAppPhone("9", "t"), /belum terbaca/);
    calls.length = 0;
    reply = { display_phone_number: "+62", platform_type: "NOT_APPLICABLE", is_on_biz_app: true };
    assert.equal((await wa.ensureWaPhoneRegistered("2", "t", "123456")).onBizApp, true);
    assert.deepEqual(calls, ["GET 2"]);
    reply = { platform_type: "NOT_APPLICABLE" };
    await assert.rejects(() => wa.ensureWaPhoneRegistered("3", "t", undefined), /PIN/);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("the Komentar page finds the active flow that answers a post", () => {
  const fc = loadTS("lib/flow-conflicts.ts");
  const flow = (id, kind, channels, posts) => ({ id, name: id, trigger: kind, definition: { nodes: [{ type: "trigger", trigger: { kind, channels, posts } }] } });
  const find = (list, ch, post) => fc.commentFlowFor(list, ch, post)?.id;
  assert.equal(find([flow("dm", "keyword", ["fb1"])], "fb1", "9_1"), undefined, "a chat flow doesn't answer comments");
  assert.equal(find([flow("a", "comment", ["fb2"])], "fb1", "9_1"), undefined, "other account");
  assert.equal(find([flow("a", "comment", ["fb1"], ["9_2"])], "fb1", "9_1"), undefined, "other post");
  assert.equal(find([flow("a", "comment", ["fb1"], ["9_1"])], "fb1", "9_1"), "a");
  assert.equal(find([flow("a", "comment", ["fb1"], ["1"])], "fb1", "9_1"), "a", "short Facebook id");
  assert.equal(find([flow("a", "comment", ["fb1"], [])], "fb1", "9_1"), "a", "no post picked = every post");
});

test("post details: token stays out of the URL, one request per post, failures give null", async () => {
  const calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), auth: init.headers.Authorization });
    return String(url).includes("/111?") ? Response.json({ id: "111", media_type: "VIDEO", media_url: "v.mp4", thumbnail_url: "t.jpg", caption: "Halo" }) : Response.json({}, { status: 400 });
  };
  try {
    const { getPost } = loadTS("lib/meta-posts.ts", {
      react: { cache: (fn) => fn },
      "./db": { db: { select: () => ({ from: () => ({ where: async () => [{ type: "instagram", externalId: "ig", credentials: {} }] }) }) } },
      "./db/schema": { channels: {} },
      "./channel-crypto": { decryptCreds: () => ({ access_token: "secret" }) },
      "./facebook": { GRAPH_VERSION: "v1" },
      "drizzle-orm": { and: () => null, eq: () => null },
    });
    const [a, b] = await Promise.all([getPost("t", "c", "111"), getPost("t", "c", "111")]);
    assert.equal(a.image, "t.jpg", "a Reel shows its thumbnail, not the video file");
    assert.equal(b, a);
    assert.equal(calls.length, 1);
    assert.ok(!calls[0].url.includes("secret"));
    assert.equal(calls[0].auth, "Bearer secret");
    assert.equal(await getPost("t", "c", "222"), null);
    assert.equal(await getPost("t", "c", "../me"), null);
    assert.equal(calls.length, 2, "an id that isn't an id is never requested");
  } finally {
    globalThis.fetch = real;
  }
});

test("a post's status shows what needs attention first", () => {
  const { postState } = loadTS("lib/posting.ts");
  const s = (...x) => postState("scheduled", x.map((status) => ({ status })));
  assert.equal(postState("draft", [{ status: "pending" }]), "draft");
  assert.equal(s("published", "publishing"), "publishing");
  assert.equal(s("published", "failed", "unknown"), "unknown", "a possibly live post comes before a failed one");
  assert.equal(s("published", "failed"), "failed");
  assert.equal(s("published", "pending"), "scheduled");
  assert.equal(s("published", "published"), "published");
  assert.equal(s(), "draft", "its accounts were deleted: not published");
});

test("a suggested hour is always in the future, in WIB", () => {
  const { nextSlot, parseHashtags, posterText } = loadTS("lib/posting.ts");
  const noon = Date.parse("2026-12-26T05:00:00Z"); // 12:00 WIB
  assert.equal(nextSlot("19:00", noon), "2026-12-26T12:00:00.000Z");
  assert.equal(nextSlot("12:20", noon), "2026-12-27T05:20:00.000Z", "too close: tomorrow");
  assert.equal(nextSlot("", Date.parse("2026-12-31T18:00:00Z")), "2027-01-01T12:00:00.000Z", "already 1 January in WIB");
  assert.deepEqual(parseHashtags("#Loker, bandung #loker-kerja #Loker a b c"), ["#Loker", "#bandung", "#lokerkerja", "#a", "#b"]);
  assert.equal(posterText("Halo 🎉 dunia"), "Halo dunia");
});

test("the longest texts allowed still fit on the poster", () => {
  const { fitPoster, lightColor } = loadTS("lib/poster-fit.ts");
  const text = (n) => "M".repeat(n);
  const full = { badge: text(30), headline: text(60), subtitle: text(90), points: Array(5).fill(text(70)), footer: text(90) };
  for (const photo of [false, true]) {
    const s = fitPoster(full, photo);
    assert.ok(s.height <= s.room, `photo=${photo}: ${s.height} > ${s.room}`);
    assert.ok(!photo || s.photo >= 440);
    assert.ok(s.point >= 14, `readable: ${s.point}`);
  }
  assert.ok(fitPoster({ badge: "PROMO", headline: "Diskon 20%", subtitle: "", points: [], footer: "" }, false).headline > 110);
  assert.equal(lightColor("#facc15"), true);
  assert.equal(lightColor("#0f52ba"), false);
});

test("a slug comes from the name and is never taken twice", async () => {
  const { slugify, uniqueSlug } = loadTS("lib/slug.ts");
  assert.equal(slugify("  Paket Basic+ 2026! "), "paket-basic-2026");
  assert.equal(slugify("a".repeat(39) + " b"), "a".repeat(39), "no dash left at the cut");
  const used = new Set(["basic", "basic-2", "paket"]);
  assert.equal(await uniqueSlug("Basic", "paket", (s) => used.has(s)), "basic-3");
  assert.equal(await uniqueSlug("基本", "paket", async (s) => used.has(s)), "paket-2", "no usable letter: the fallback");
});

test("posting can be on for the review tenant only, without touching the shared login", () => {
  const { metaPostingEnabled, authDialogUrl } = loadTS("lib/facebook.ts");
  const keep = { ...process.env };
  Object.assign(process.env, { FB_APP_ID: "app", FB_LOGIN_CONFIG_ID: "cfg" });
  const login = (tenant) => new URL(authDialogUrl("s", "facebook", tenant)).searchParams;
  try {
    process.env.META_POSTING = "";
    assert.equal(metaPostingEnabled("t1"), false);
    assert.equal(metaPostingEnabled(null), false);
    process.env.META_POSTING = "t0, t1";
    assert.equal(metaPostingEnabled("t1"), true);
    assert.equal(metaPostingEnabled("t2"), false);
    assert.match(login("t1").get("scope"), /pages_manage_posts/);
    assert.equal(login("t2").get("config_id"), "cfg");
    process.env.META_POSTING = "1";
    assert.equal(metaPostingEnabled("t2"), true);
    assert.equal(login("t1").get("config_id"), "cfg");
  } finally {
    process.env = keep;
  }
});

test("a live Facebook post is edited and deleted on Facebook; Instagram and refusals are not", async () => {
  const calls = [];
  const real = globalThis.fetch;
  let type = "facebook";
  let answer = () => Response.json({ success: true });
  globalThis.fetch = async (url, init) => {
    calls.push([init.method, String(url), init.body]);
    return answer();
  };
  try {
    const { changeFacebookPost } = loadTS("lib/meta-posts.ts", {
      react: { cache: (fn) => fn },
      "./db": { db: { select: () => ({ from: () => ({ where: async () => [{ type, externalId: "p", credentials: {} }] }) }) } },
      "./db/schema": { channels: {} },
      "./channel-crypto": { decryptCreds: () => ({ access_token: "secret" }) },
      "./facebook": { GRAPH_VERSION: "v1" },
      "drizzle-orm": { and: () => null, eq: () => null },
    });
    await changeFacebookPost("t", "c", "p_1", "baru");
    await changeFacebookPost("t", "c", "p_1", null);
    assert.deepEqual(calls, [
      ["POST", "https://graph.facebook.com/v1/p_1", '{"message":"baru"}'],
      ["DELETE", "https://graph.facebook.com/v1/p_1", undefined],
    ]);
    answer = () => Response.json({ error: { code: 200, message: "no" } }, { status: 403 });
    await assert.rejects(changeFacebookPost("t", "c", "p_1", null), /izin posting/);
    answer = () => { throw new Error("offline"); };
    await assert.rejects(changeFacebookPost("t", "c", "p_1", null), /Facebook tidak menjawab/);
    await assert.rejects(changeFacebookPost("t", "c", "../me", null), /belum terhubung/);
    type = "instagram";
    await assert.rejects(changeFacebookPost("t", "c", "p_1", null), /belum terhubung/);
    assert.equal(calls.length, 4, "a bad id or an Instagram account never reaches Meta");
  } finally {
    globalThis.fetch = real;
  }
});

test("the WhatsApp display name is read live from Meta, with any change under review", async () => {
  const real = globalThis.fetch;
  let answer = { verified_name: "legalpartner_id", name_status: "APPROVED", new_display_name: "ChatCepat", new_name_status: "PENDING_REVIEW" };
  let asked;
  globalThis.fetch = async (url, init) => {
    asked = { fields: new URL(url).searchParams.get("fields"), auth: init.headers.Authorization, cache: init.cache };
    return Response.json(answer);
  };
  try {
    const { getWaDisplayName } = loadTS("lib/whatsapp.ts");
    assert.deepEqual(await getWaDisplayName("123", "tok"), {
      name: "legalpartner_id", status: "APPROVED", newName: "ChatCepat", newStatus: "PENDING_REVIEW",
    });
    assert.deepEqual(asked, { fields: "verified_name,name_status,new_display_name,new_name_status", auth: "Bearer tok", cache: "no-store" });
    answer = { verified_name: "ChatCepat" };
    assert.deepEqual(await getWaDisplayName("123", "tok"), { name: "ChatCepat", status: "", newName: "", newStatus: "" });
  } finally {
    globalThis.fetch = real;
  }
});

test("the apex and www hosts share one address, so Facebook login returns to a signed-in page", async () => {
  const { NextRequest } = require("next/server");
  const { middleware } = loadTS("middleware.ts", {
    "@/lib/auth": { SESSION_COOKIE: "cc_session", authCookieOptions: () => ({}), verifySession: async () => ({ role: "client" }) },
  });
  const go = async (host, p, method = "GET") =>
    (await middleware(new NextRequest(`http://internal:3000${p}`, { method, headers: { host } }))).headers.get("location");
  const keep = process.env.APP_BASE_URL;
  try {
    process.env.APP_BASE_URL = "https://www.chatcepat.test";
    assert.equal(await go("chatcepat.test", "/channels/connect?ref=ABCD"), "https://www.chatcepat.test/channels/connect?ref=ABCD");
    assert.equal(await go("chatcepat.test", "//evil.test/x"), "https://www.chatcepat.test//evil.test/x", "never leaves our host");
    assert.equal(await go("www.chatcepat.test", "/channels"), null, "already there: no loop");
    assert.equal(await go("chatcepat.test", "/api/duitku/callback", "POST"), null, "a payment callback is not redirected");
    assert.equal(await go("127.0.0.1:3000", "/channels"), null, "health checks and service calls stay on their host");
    process.env.APP_BASE_URL = "https://chatcepat.test";
    assert.equal(await go("www.chatcepat.test", "/login"), "https://chatcepat.test/login");
    delete process.env.APP_BASE_URL;
    assert.equal(await go("chatcepat.test", "/channels"), null);
  } finally {
    if (keep === undefined) delete process.env.APP_BASE_URL;
    else process.env.APP_BASE_URL = keep;
  }
});

test("broadcast form: typed numbers need consent, a STOP always wins, and only chosen people are addressed", async () => {
  const { parsePhones } = loadTS("lib/phone.ts");
  assert.deepEqual(parsePhones("0812-3456-7890\n+62 812 3456 7890, 08129\nabc"), { phones: ["6281234567890"], invalid: ["08129", "abc"] });

  const channelId = randomUUID();
  const contactId = randomUUID();
  let rows; // answers to the contact lookups, in order
  let writes;
  const tx = {
    select: () => ({ from: () => ({ where: async () => rows.shift() }) }),
    update: () => ({ set: (v) => ({ where: async () => writes.push(["update", v]) }) }),
    insert: () => ({
      values: (v) => {
        writes.push(["insert", v]);
        return { onConflictDoNothing: async () => {}, returning: async () => [{ id: "b1" }] };
      },
    }),
  };
  const { createBroadcast } = loadTS("lib/broadcast-actions.ts", {
    "next/cache": { revalidatePath: () => {} },
    "./audit": { writeAudit: async (_s, e) => writes.push(["audit", e.metadata.numbers]) },
    "./db": { db: { transaction: (fn) => fn(tx) } },
    "./entitlements": { assertBroadcastQuota: async (_s, n) => writes.push(["quota", n]), requireFeature: async () => {} },
    "./flow-broadcast": { audienceSize: async () => 0, buildBroadcast: async (_t, channel, _m, at, audienceFilter) => ({ channelId: channel, templateId: "promo", scheduledAt: at, audienceFilter }) },
    "./session": { requireSession: async () => ({ id: "u", role: "client", tenantId: "t1" }) },
  });
  const send = (audience, answers) => {
    rows = answers;
    writes = [];
    return createBroadcast({ name: "Promo", channelId, text: "", mediaUrl: "", template: null, scheduleAt: null, audience });
  };
  const pick = (over) => ({ mode: "pick", contactIds: [], numbers: "", consent: false, ...over });
  const number = "6281234567890";

  await assert.rejects(send(pick({ numbers: number }), [[]]), /sudah setuju/);
  assert.deepEqual(writes, []);
  const stopped = [{ id: "c1", phone: `+${number}`, status: "opted_out" }];
  await assert.rejects(send(pick({ numbers: number, consent: true }), [stopped]), /minta berhenti/);
  assert.deepEqual(writes, []);

  const { id } = await send(pick({ contactIds: [contactId], numbers: number, consent: true }), [[{ id: contactId }], [], [{ id: "new", phone: `+${number}`, status: "opted_in" }]]);
  assert.equal(id, "b1");
  assert.equal(writes[0][1][0].phone, `+${number}`, "saved the way WhatsApp Official reports it");
  assert.deepEqual(writes[1], ["quota", 2]);
  assert.deepEqual([writes[2][1].status, writes[2][1].audienceFilter], ["scheduled", { contact_ids: [contactId, "new"] }]);
  assert.deepEqual(writes[3], ["audit", [number]]);

  // Nobody left (contact deleted or opted out since): never falls back to everyone.
  await assert.rejects(send(pick({ contactIds: [contactId] }), [[]]), /Pilih kontak/);
  await assert.rejects(send({ mode: "tags", tags: [] }, []), /minimal satu tag/);
});

test("a finished broadcast shows whether its messages really arrived", () => {
  const { broadcastBadge } = loadTS("lib/broadcast-flow.ts");
  const c = { sent: 0, failed: 0, skipped: 0, pending: 0 };
  const label = (over, status = "done") => broadcastBadge(status, { ...c, ...over }).label;
  assert.equal(label({ sent: 3 }), "Terkirim");
  assert.equal(label({ sent: 2, failed: 1 }), "Sebagian gagal");
  assert.equal(label({ failed: 3 }), "Gagal");
  assert.equal(label({ skipped: 2 }), "Tidak ada penerima");
  assert.equal(label({ sent: 1, pending: 2 }, "running"), "Mengirim");
});

test("select all picks only people who opted in, keeps earlier picks, and can be undone", () => {
  const { toggleAll, MAX_PICKED } = loadTS("lib/broadcast-flow.ts");
  const c = (id, optedIn = true) => ({ id, optedIn });
  const ids = (list) => list.map((x) => x.id);
  const listed = [c("a"), c("b"), c("no", false)];
  assert.deepEqual(ids(toggleAll([c("z"), c("a")], listed)), ["z", "a", "b"]);
  assert.deepEqual(ids(toggleAll([c("z"), c("a"), c("b")], listed)), ["z"]);
  assert.equal(toggleAll([c("z")], Array.from({ length: MAX_PICKED }, (_, i) => c(`n${i}`))).length, MAX_PICKED);
});
