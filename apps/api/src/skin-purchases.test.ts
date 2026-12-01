/**
 * Skin purchases end to end (IMPL-0040): the row before the provider call, idempotency and live-purchase reuse,
 * the signed webhook (charged id or externalId) and the entitlement kept in step with paid/refunded/disputed
 * purchases. Donations are OFF in this suite: the webhook gate must work on skins alone. The provider is a stub.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createD1, type TestD1 } from "../test/d1.mjs";
import { ABACATEPAY_PUBLIC_KEY } from "./abacatepay";
import { handleApi, type Env } from "./api";
import { sha256Hex } from "./crypto";

const ORIGIN = "https://play.example";
const SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const API_KEY = "abc_dev_test_key";
const BASE = "https://pay.test/v2";
const ROYAL_ID = "00000000-0000-4000-8000-000000000101";
const NUTCRACKER_ID = "00000000-0000-4000-8000-000000000102";
let db: TestD1;
let env: Env;
let calls: Array<{ path: string; body: Record<string, unknown> | null }>;
let chargeCounter: number;

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function stubProvider() {
  chargeCounter = 0;
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const body = init.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
    calls.push({ path: url.pathname + url.search, body });
    if (url.pathname.endsWith("/transparents/create")) {
      chargeCounter++;
      const data = body?.data as { amount?: number; externalId?: string } | undefined;
      return reply(200, {
        data: {
          id: `pix_skin_${chargeCounter}`,
          status: "PENDING",
          amount: data?.amount,
          externalId: data?.externalId,
          brCode: `000201-skin-${chargeCounter}`,
          brCodeBase64: `data:image/png;base64,SKIN${chargeCounter}`,
          devMode: true,
          expiresAt: "2099-01-01T00:00:00.000Z",
        },
        error: null,
      });
    }
    if (url.pathname.endsWith("/transparents/check") || url.pathname.endsWith("/transparents/simulate-payment")) {
      const id = url.searchParams.get("id");
      return reply(200, { data: { id, status: "PAID", receiptUrl: "https://pay.test/receipt", platformFee: 80, devMode: true }, error: null });
    }
    return reply(404, { data: null, error: "not_found" });
  });
}

const request = (method: string, path: string, init: { body?: BodyInit; headers?: Record<string, string>; cookie?: string | null } = {}) => {
  const headers: Record<string, string> = { Origin: ORIGIN, ...init.headers };
  if (init.cookie !== null) headers.Cookie = `__Host-vila_session=${init.cookie ?? "donor"}`;
  return handleApi(new Request(`https://api.example${path}`, { method, headers, body: init.body }), env);
};

const call = async (method: string, path: string, body?: unknown, cookie: string | null = "donor") => {
  const response = await request(method, path, {
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    cookie,
  });
  const raw = await response.text();
  return { status: response.status, body: raw ? JSON.parse(raw) : null };
};

const count = (table: string) => db.sql(`SELECT COUNT(*) AS n FROM ${table}`)[0].n as number;
const roll = () => crypto.randomUUID();
const purchase = (slug = "full_royal_elf", key = roll(), who = "donor") =>
  call("POST", `/me/skins/${slug}/purchase`, { accountId: who, idempotencyKey: key }, who);
const mySkins = async (who = "donor") => (await call("GET", "/me/skins", undefined, who)).body.owned as string[];

async function sign(raw: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(ABACATEPAY_PUBLIC_KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)));
  return btoa([...mac].map((byte) => String.fromCharCode(byte)).join(""));
}

const event = (id: string, name: string, chargeId: string, status: string, extra: Record<string, unknown> = {}) => ({
  id,
  event: name,
  devMode: true,
  data: { transparent: { id: chargeId, status, amount: 2990, platformFee: 80, receiptUrl: "https://pay.test/receipt", ...extra } },
});

async function webhook(payload: unknown) {
  const raw = JSON.stringify(payload);
  const response = await request("POST", "/webhooks/abacatepay", {
    body: raw,
    headers: { "Content-Type": "application/json", "X-Webhook-Secret": SECRET, "X-Webhook-Signature": await sign(raw) },
    cookie: null,
  });
  const body = await response.json();
  return { status: response.status, body };
}

async function seed() {
  for (const [id, role] of [
    ["donor", "player"],
    ["other", "player"],
  ] as const) {
    await db.prepare("INSERT INTO users(id,name,nickname,nickname_key,city,email,role,verified_at) VALUES(?,?,?,?,?,?,?,?)")
      .bind(id, id, id, id, "Recife", `${id}@example.test`, role, "2026-01-01")
      .run();
    await db.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").bind(await sha256Hex(id), id, "2099-01-01").run();
  }
}

beforeEach(async () => {
  db = createD1();
  env = {
    DB: db,
    ENVIRONMENT: "test",
    ALLOWED_ORIGINS: ORIGIN,
    ACCOUNT_ORIGINS: ORIGIN,
    ACCOUNTS_ENABLED: "true",
    DONATIONS_ENABLED: "false",
    SKINS_ENABLED: "true",
    SKIN_PURCHASES_ENABLED: "true",
    ABACATEPAY_API_KEY: API_KEY,
    ABACATEPAY_WEBHOOK_SECRET: SECRET,
    ABACATEPAY_BASE_URL: BASE,
  };
  calls = [];
  stubProvider();
  await seed();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("creating a Pix sale", () => {
  it("reads the price from D1, writes the row first and stores the provider answer", async () => {
    const created = await purchase();
    expect(created.status).toBe(201);
    expect(created.body.purchase).toMatchObject({
      slug: "full_royal_elf",
      amountCents: 2990,
      status: "pending",
      brCode: "000201-skin-1",
      brCodeBase64: "data:image/png;base64,SKIN1",
      devMode: true,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].path).toBe("/v2/transparents/create");
    const sent = calls[0].body;
    expect(sent).toMatchObject({ method: "PIX" });
    const bodyData = sent?.data;
    if (!bodyData || typeof bodyData !== "object") throw new Error("missing provider data");
    const data: Record<string, unknown> = bodyData as Record<string, unknown>;
    expect(data).toMatchObject({
      amount: 2990,
      expiresIn: 3600,
      externalId: created.body.purchase.id,
      metadata: { kind: "skin", skinId: ROYAL_ID, slug: "full_royal_elf", userId: "donor" },
    });
    expect(data.splits).toBeUndefined();
    expect(db.sql("SELECT status, provider_charge_id, amount_cents FROM skin_purchases")).toEqual([
      { status: "pending", provider_charge_id: "pix_skin_1", amount_cents: 2990 },
    ]);
  });

  it("replays the same key and reuses a live purchase without a second charge", async () => {
    const key = roll();
    const first = await purchase("full_royal_elf", key);
    const replay = await purchase("full_royal_elf", key);
    expect(replay.body.purchase.id).toBe(first.body.purchase.id);
    const another = await purchase("full_royal_elf", roll());
    expect(another.body.purchase.id).toBe(first.body.purchase.id);
    expect(calls).toHaveLength(1);
    expect(count("skin_purchases")).toBe(1);
  });

  it("refuses the same key for a different skin and blocks a new purchase while one is unknown", async () => {
    const key = roll();
    await purchase("full_royal_elf", key);
    const conflict = await purchase("full_imperial_nutcracker", key);
    expect([conflict.status, conflict.body.error]).toEqual([409, "idempotency_conflict"]);

    await db
      .prepare("INSERT INTO skin_purchases(id,user_id,skin_id,idempotency_key,request_hash,amount_cents,status,expires_at) VALUES(?,?,?,?,?,2990,'unknown',?)")
      .bind(roll(), "donor", NUTCRACKER_ID, roll(), "hash", "2099-01-01T00:00:00.000Z")
      .run();
    const blocked = await purchase("full_imperial_nutcracker");
    expect([blocked.status, blocked.body.error]).toEqual([409, "purchase_unknown"]);
    expect(calls).toHaveLength(1);
  });

  it("lets a new purchase after an unknown row expires and still grants it by webhook", async () => {
    const staleId = roll();
    await db
      .prepare("INSERT INTO skin_purchases(id,user_id,skin_id,idempotency_key,request_hash,amount_cents,status,expires_at) VALUES(?,?,?,?,?,2990,'unknown',?)")
      .bind(staleId, "donor", NUTCRACKER_ID, roll(), "hash", "2000-01-01T00:00:00.000Z")
      .run();
    const created = await purchase("full_imperial_nutcracker");
    expect(created.status).toBe(201);
    expect(calls).toHaveLength(1);

    const paid = await webhook(event("log_after_unknown", "transparent.completed", "pix_skin_1", "PAID"));
    expect(paid.body).toEqual({ ok: true, applied: true });
    expect((await mySkins()).includes("full_imperial_nutcracker")).toBe(true);

    // The provider may still resolve the old ambiguous charge; expiry is a legal end state now.
    const expired = await webhook(event("log_unknown_expired", "transparent.expired", "pix_old_unknown", "EXPIRED", { externalId: staleId }));
    expect(expired.body).toEqual({ ok: true, applied: true });
    expect(db.sql("SELECT status FROM skin_purchases WHERE id = ?", staleId)[0].status).toBe("expired");
  });

  it("answers 503 and leaves a failed row when the provider key is missing", async () => {
    env.ABACATEPAY_API_KEY = undefined;
    const refused = await purchase();
    expect([refused.status, refused.body.error]).toEqual([503, "payment_provider_unavailable"]);
    expect(db.sql("SELECT status FROM skin_purchases")).toEqual([{ status: "failed" }]);
    expect(calls).toEqual([]);
  });
});

describe("entitlements and webhooks", () => {
  it("pays by webhook, grants the skin, and a duplicate changes nothing", async () => {
    const created = await purchase();
    const paid = await webhook(event("log_skin_paid", "transparent.completed", "pix_skin_1", "PAID"));
    expect(paid.body).toEqual({ ok: true, applied: true });
    expect((await mySkins()).includes("full_royal_elf")).toBe(true);
    expect(db.sql("SELECT status, paid_at FROM skin_purchases")).toMatchObject([{ status: "paid", paid_at: expect.any(String) }]);
    expect(count("user_skin_entitlements")).toBe(1);
    expect(db.sql("SELECT status FROM skin_purchases WHERE id = ?", created.body.purchase.id)[0].status).toBe("paid");

    const duplicate = await webhook(event("log_skin_paid", "transparent.completed", "pix_skin_1", "PAID"));
    expect(duplicate.body).toEqual({ ok: true, applied: false, duplicate: true });
    expect(count("user_skin_entitlements")).toBe(1);
    expect(count("skin_purchases")).toBe(1);
  });

  it("removes the entitlement on refund, but keeps it while another paid purchase exists", async () => {
    await purchase("full_royal_elf");
    await webhook(event("log_a_paid", "transparent.completed", "pix_skin_1", "PAID"));
    await purchase("full_royal_elf");
    await webhook(event("log_b_paid", "transparent.completed", "pix_skin_2", "PAID"));
    expect(count("user_skin_entitlements")).toBe(1);

    await webhook(event("log_a_refund", "transparent.refunded", "pix_skin_1", "REFUNDED"));
    expect((await mySkins()).includes("full_royal_elf")).toBe(true);
    await webhook(event("log_b_refund", "transparent.refunded", "pix_skin_2", "REFUNDED"));
    expect(await mySkins()).toEqual([]);
    expect(count("user_skin_entitlements")).toBe(0);
    expect(db.sql("SELECT status FROM skin_purchases ORDER BY id")).toMatchObject([{ status: "refunded" }, { status: "refunded" }]);
  });

  it("matches an early webhook by externalId before the charge id is stored", async () => {
    const id = roll();
    await db
      .prepare("INSERT INTO skin_purchases(id,user_id,skin_id,idempotency_key,request_hash,amount_cents,status) VALUES(?,?,?,?,?,2990,'creating')")
      .bind(id, "donor", ROYAL_ID, roll(), "hash")
      .run();
    const paid = await webhook(event("log_early_skin", "transparent.completed", "pix_skin_early", "PAID", { externalId: id }));
    expect(paid.body).toEqual({ ok: true, applied: true });
    expect(db.sql("SELECT status, provider_charge_id FROM skin_purchases WHERE id = ?", id)[0]).toEqual({ status: "paid", provider_charge_id: "pix_skin_early" });
    expect((await mySkins()).includes("full_royal_elf")).toBe(true);
  });

  it("records an unmatched event without touching donations when donations are off", async () => {
    const ignored = await webhook(event("log_unknown_skin", "transparent.completed", "pix_nobody", "PAID"));
    expect(ignored.body).toEqual({ ok: true, applied: false });
    expect(db.sql("SELECT id FROM abacatepay_webhook_events")).toEqual([{ id: "log_unknown_skin" }]);
    expect(count("donations")).toBe(0);
    expect(count("donation_intents")).toBe(0);
  });

  it("keeps donation webhooks working before migration 0017 is applied", async () => {
    env.DONATIONS_ENABLED = "true";
    db = createD1({ upTo: 16 });
    await seed();
    env.DB = db;
    const answer = await webhook(event("log_donation_without_skins", "transparent.completed", "pix_donation", "PAID"));
    expect(answer.status).toBe(200);
    expect(count("donations")).toBe(0);
  });
});

describe("ownership, sandbox and flags", () => {
  it("hides the purchase from another account and simulates only outside production", async () => {
    const created = await purchase();
    expect((await call("GET", `/me/skins/purchases/${created.body.purchase.id}`, undefined, "other")).status).toBe(404);
    const simulated = await call("POST", `/me/skins/purchases/${created.body.purchase.id}/simulate`);
    expect([simulated.status, simulated.body.purchase.status]).toEqual([200, "paid"]);
    expect((await mySkins()).includes("full_royal_elf")).toBe(true);

    const second = await purchase("full_royal_elf");
    env.ENVIRONMENT = "production";
    expect((await call("POST", `/me/skins/purchases/${second.body.purchase.id}/simulate`)).status).toBe(404);
  });

  it("refreshes a pending charge from the provider", async () => {
    const created = await purchase();
    const refreshed = await call("GET", `/me/skins/purchases/${created.body.purchase.id}?refresh=1`);
    expect(refreshed.body.purchase.status).toBe("paid");
    expect(calls.map((call) => call.path)).toContain("/v2/transparents/check?id=pix_skin_1");
  });

  it("is dark with the purchase flag off and answers schema_outdated on an older database", async () => {
    env.SKIN_PURCHASES_ENABLED = "false";
    const off = await purchase();
    expect([off.status, off.body.error]).toEqual([404, "skin_purchase_disabled"]);
    expect(calls).toEqual([]);

    db = createD1({ upTo: 16 });
    await seed();
    env.DB = db;
    env.SKIN_PURCHASES_ENABLED = "true";
    const outdated = await purchase();
    expect([outdated.status, outdated.body.error]).toEqual([503, "schema_outdated"]);
  });
});
