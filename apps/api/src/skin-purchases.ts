/**
 * Full-body skin purchases paid by Pix through AbacatePay (IMPL-0038).
 *
 *   POST /me/skins/:slug/purchase {accountId, idempotencyKey} → {purchase}
 *   GET  /me/skins/purchases/:id?refresh=1                    → {purchase}
 *   POST /me/skins/purchases/:id/simulate                     → {purchase} (sandbox only)
 *
 * The `skin_purchases` row is written BEFORE the provider is called ('creating', keyed by the client's
 * idempotency key), the provider's answer is written back guarded by `status = 'creating'`, and an early
 * webhook (matched by `externalId = purchase.id`) can therefore mark it paid without being overwritten.
 * A same-key retry and a live `creating`/`pending` purchase are answered without a second charge; an
 * `unknown` purchase blocks a new one until its `expires_at` so a double charge cannot be produced by
 * retrying, and a late provider event can still resolve it.
 *
 * `syncEntitlement` is the only writer of `user_skin_entitlements` for purchases: paid and under_dispute
 * grant the skin, refund/expiry/cancellation remove it unless another paid purchase for the same pair exists.
 */
import { FULL_SKIN_SLUG } from "@vila/shared/game/full-skins";
import type { DonationStatus } from "@vila/shared/donations/contract";

import { assertSaleConfig, ChargeCreationError, checkPixCharge, createPixSale, simulatePixPayment, type PixCharge } from "./abacatepay";
import { isoIn, newId, sha256Hex } from "./crypto";
import { HttpError, json, NO_STORE, readJson } from "./http";
import { chargeStatus } from "./pix-status";
import { assertAccount, readSessionToken, requireUser } from "./session";
import type { Env } from "./api";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type PurchaseStatus = "creating" | "pending" | "unknown" | "failed" | "paid" | "refunded" | "under_dispute" | "expired" | "cancelled";

interface SkinBrief {
  id: string;
  slug: string;
  name: string;
  price_cents: number;
  is_paid: number;
}

export interface PurchaseRow {
  id: string;
  user_id: string;
  skin_id: string;
  idempotency_key: string;
  request_hash: string;
  amount_cents: number;
  status: PurchaseStatus;
  provider_charge_id: string | null;
  br_code: string | null;
  br_code_base64: string | null;
  dev_mode: number;
  expires_at: string | null;
  paid_at: string | null;
  refunded_at: string | null;
  created_at: string;
  updated_at: string;
}

interface PurchaseJoin extends PurchaseRow {
  slug: string;
  skin_name: string;
}

const JOIN = `SELECT p.*, s.slug, s.name AS skin_name FROM skin_purchases p JOIN skins s ON s.id = p.skin_id`;

const readPurchase = (env: Env, id: string): Promise<PurchaseJoin | null> =>
  env.DB!.prepare(`${JOIN} WHERE p.id = ?`).bind(id).first<PurchaseJoin>();
const readByKey = (env: Env, key: string): Promise<PurchaseJoin | null> =>
  env.DB!.prepare(`${JOIN} WHERE p.idempotency_key = ?`).bind(key).first<PurchaseJoin>();
const readLive = (env: Env, userId: string, skinId: string): Promise<PurchaseJoin | null> =>
  env.DB!.prepare(
    `${JOIN} WHERE p.user_id = ? AND p.skin_id = ? AND p.status IN ('creating','pending')
       AND (p.expires_at IS NULL OR p.expires_at > ?) ORDER BY p.created_at DESC LIMIT 1`
  )
    .bind(userId, skinId, new Date().toISOString())
    .first<PurchaseJoin>();
const readUnknown = (env: Env, userId: string, skinId: string): Promise<PurchaseJoin | null> =>
  env.DB!.prepare(
    `${JOIN} WHERE p.user_id = ? AND p.skin_id = ? AND p.status = 'unknown'
       AND (p.expires_at IS NULL OR p.expires_at > ?) ORDER BY p.created_at DESC LIMIT 1`
  )
    .bind(userId, skinId, new Date().toISOString())
    .first<PurchaseJoin>();

export function requireSkinPurchases(env: Env): void {
  if (env.SKINS_ENABLED !== "true" || env.SKIN_PURCHASES_ENABLED !== "true") throw new HttpError(404, "skin_purchase_disabled");
}

const purchaseView = (row: PurchaseJoin) => ({
  id: row.id,
  skinId: row.skin_id,
  slug: row.slug,
  name: row.skin_name,
  amountCents: row.amount_cents,
  status: row.status,
  brCode: row.br_code,
  brCodeBase64: row.br_code_base64,
  expiresAt: row.expires_at,
  paidAt: row.paid_at,
  devMode: row.dev_mode === 1,
  createdAt: row.created_at,
});

export async function createSkinPurchase(request: Request, env: Env, slug: string): Promise<Response> {
  requireSkinPurchases(env);
  if (!env.DB) throw new HttpError(503, "db_unavailable");
  const db = env.DB;
  const body = await readJson(request, 4_000);
  const key = typeof body.idempotencyKey === "string" ? body.idempotencyKey.toLowerCase() : "";
  if (!UUID.test(key)) throw new HttpError(400, "invalid_idempotency_key");
  const user = await requireUser(request, env);
  assertAccount(body, user);
  if (!FULL_SKIN_SLUG.test(slug)) throw new HttpError(404, "skin_not_found");
  const skin = await db
    .prepare("SELECT id, slug, name, price_cents, is_paid FROM skins WHERE slug = ? AND is_active = 1")
    .bind(slug)
    .first<SkinBrief>();
  if (!skin) throw new HttpError(404, "skin_not_found");
  if (skin.is_paid !== 1) throw new HttpError(409, "skin_free");
  const amountCents = skin.price_cents;
  const requestHash = await sha256Hex(JSON.stringify([user.id, skin.id, amountCents]));

  const replay = async (existing: PurchaseJoin): Promise<Response> => {
    if (existing.request_hash !== requestHash) throw new HttpError(409, "idempotency_conflict");
    return json({ purchase: purchaseView(existing) }, { headers: NO_STORE });
  };
  const byKey = await readByKey(env, key);
  if (byKey) return replay(byKey);
  // A live purchase for this user+skin is the same charge: closing the panel never creates a second one.
  const live = await readLive(env, user.id, skin.id);
  if (live) return json({ purchase: purchaseView(live) }, { headers: NO_STORE });
  if (await readUnknown(env, user.id, skin.id)) throw new HttpError(409, "purchase_unknown");
  if (env.DONATION_LIMITER && !(await env.DONATION_LIMITER.limit({ key: `skin:${user.id}` })).success)
    throw new HttpError(429, "too_many_requests");

  const id = newId();
  const expiresAt = isoIn(30 * 60 * 1000);
  const sessionHash = await sha256Hex(readSessionToken(request)!);
  const inserted = await db
    .prepare(
      `INSERT INTO skin_purchases (id, user_id, skin_id, idempotency_key, request_hash, amount_cents, status, expires_at)
       SELECT ?, s.user_id, ?, ?, ?, ?, 'creating', ? FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.user_id = ? AND s.token_hash = ? AND s.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now') AND u.blocked = 0
       ON CONFLICT(idempotency_key) DO NOTHING
       RETURNING *`
    )
    .bind(id, skin.id, key, requestHash, amountCents, expiresAt, user.id, sessionHash)
    .first<PurchaseRow>();
  if (!inserted) {
    const winner = await readByKey(env, key);
    if (winner) return replay(winner);
    const raced = await readLive(env, user.id, skin.id);
    if (raced) return json({ purchase: purchaseView(raced) }, { headers: NO_STORE });
    await requireUser(request, env);
    throw new HttpError(409, "idempotency_conflict");
  }

  let charge: PixCharge;
  try {
    assertSaleConfig(env);
    charge = await createPixSale(env, {
      amountCents,
      description: `Skin ${skin.name} - Vila Noel do Bem`,
      externalId: id,
      metadata: { kind: "skin", skinId: skin.id, slug: skin.slug, userId: user.id },
    });
  } catch (error) {
    // A refusal for sure is 'failed'; anything that may have created a charge is 'unknown' and blocks a retry.
    const status: PurchaseStatus =
      error instanceof ChargeCreationError ? (error.ambiguous ? "unknown" : "failed") : error instanceof HttpError ? "failed" : "unknown";
    await db
      .prepare("UPDATE skin_purchases SET status = ?, updated_at = ? WHERE id = ? AND status = 'creating'")
      .bind(status, new Date().toISOString(), id)
      .run()
      .catch(() => undefined);
    if (error instanceof HttpError) throw error;
    throw new HttpError(503, "payment_provider_unavailable");
  }

  const next: PurchaseStatus = chargeStatus(charge.status) === "paid" ? "paid" : "pending";
  const now = new Date().toISOString();
  // Guarded by 'creating': an early webhook already turning the row paid wins over this answer.
  await db
    .prepare(
      `UPDATE skin_purchases SET provider_charge_id = ?, br_code = ?, br_code_base64 = ?, dev_mode = ?, expires_at = ?,
         status = ?, updated_at = ? WHERE id = ? AND status = 'creating'`
    )
    .bind(charge.id, charge.brCode, charge.brCodeBase64, charge.devMode ? 1 : 0, charge.expiresAt ?? expiresAt, next, now, id)
    .run();
  await syncEntitlement(db, user.id, skin.id);
  return json({ purchase: purchaseView((await readPurchase(env, id))!) }, { status: 201, headers: NO_STORE });
}

export async function getSkinPurchase(request: Request, env: Env, id: string): Promise<Response> {
  requireSkinPurchases(env);
  if (!env.DB) throw new HttpError(503, "db_unavailable");
  const db = env.DB;
  const user = await requireUser(request, env);
  if (!UUID.test(id)) throw new HttpError(404, "purchase_not_found");
  let row = await readPurchase(env, id);
  if (!row || row.user_id !== user.id) throw new HttpError(404, "purchase_not_found");
  if (row.status === "creating" && Date.parse(row.created_at) < Date.now() - 60_000) {
    await db.prepare("UPDATE skin_purchases SET status = 'unknown', updated_at = ? WHERE id = ? AND status = 'creating'").bind(new Date().toISOString(), id).run();
    row = (await readPurchase(env, id))!;
  }
  if (row.status === "pending" && row.provider_charge_id && new URL(request.url).searchParams.get("refresh") === "1") {
    const charge = await checkPixCharge(env, row.provider_charge_id);
    const next = chargeStatus(charge.status);
    if (next !== "pending") {
      await applySkinCharge(env, id, next, charge.id);
      row = (await readPurchase(env, id))!;
    }
  }
  return json({ purchase: purchaseView(row) }, { headers: NO_STORE });
}

export async function simulateSkinPurchase(request: Request, env: Env, id: string): Promise<Response> {
  requireSkinPurchases(env);
  // Production can never be told a skin was paid without the provider's own confirmation.
  if (env.ENVIRONMENT === "production") throw new HttpError(404, "not_found");
  if (!env.DB) throw new HttpError(503, "db_unavailable");
  const user = await requireUser(request, env);
  if (!UUID.test(id)) throw new HttpError(404, "purchase_not_found");
  const row = await readPurchase(env, id);
  if (!row || row.user_id !== user.id || row.dev_mode !== 1 || !row.provider_charge_id) throw new HttpError(404, "purchase_not_found");
  const simulated = await simulatePixPayment(env, row.provider_charge_id);
  const charge = simulated.status === "PAID" ? simulated : await checkPixCharge(env, row.provider_charge_id);
  await applySkinCharge(env, id, chargeStatus(charge.status), charge.id);
  return json({ purchase: purchaseView((await readPurchase(env, id))!) }, { headers: NO_STORE });
}

/** From which states each new status may be applied (a stale or out-of-order event changes nothing). */
const TRANSITIONS: Record<Exclude<PurchaseStatus, "creating" | "pending" | "unknown">, PurchaseStatus[]> = {
  paid: ["creating", "pending", "unknown", "expired", "cancelled"],
  refunded: ["creating", "pending", "paid", "under_dispute", "expired", "cancelled"],
  under_dispute: ["paid"],
  expired: ["creating", "pending", "unknown"],
  cancelled: ["creating", "pending", "unknown"],
  failed: ["creating"],
};

/**
 * The only place a row changes status. Guarded by the current status; `provider_charge_id` is filled in when
 * the event was matched by `externalId` before the charge id was stored. Then both entitlement statements run,
 * which is what makes a replay, a refund and a second purchase idempotent.
 */
async function applySkinCharge(env: Env, id: string, next: DonationStatus, chargeId?: string | null): Promise<boolean> {
  if (next === "pending") return false;
  const db = env.DB!;
  const from = TRANSITIONS[next as Exclude<PurchaseStatus, "creating" | "pending" | "unknown">] ?? [];
  const now = new Date().toISOString();
  const paid = next === "paid" ? 1 : 0;
  const refunded = next === "refunded" ? 1 : 0;
  const result = await db
    .prepare(
      `UPDATE skin_purchases SET status = ?, paid_at = CASE WHEN ? = 1 THEN COALESCE(paid_at, ?) ELSE paid_at END,
         refunded_at = CASE WHEN ? = 1 THEN COALESCE(refunded_at, ?) ELSE refunded_at END,
         provider_charge_id = COALESCE(provider_charge_id, ?), updated_at = ?
       WHERE id = ? AND status IN (${from.map(() => "?").join(",")})`
    )
    .bind(next, paid, now, refunded, now, chargeId ?? null, now, id, ...from)
    .run();
  const row = await db.prepare("SELECT user_id, skin_id FROM skin_purchases WHERE id = ?").bind(id).first<{ user_id: string; skin_id: string }>();
  if (row) await syncEntitlement(db, row.user_id, row.skin_id);
  return result.meta.changes > 0;
}

/**
 * Keeps the entitlement in step with the purchases of one user+skin: granted while any purchase is paid or
 * under dispute, removed otherwise. Both statements run in one batch, so a replay or a refund cannot race
 * another status change into a wrong final state.
 */
export async function syncEntitlement(db: D1Database, userId: string, skinId: string): Promise<void> {
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO user_skin_entitlements (user_id, skin_id, source)
         SELECT ?, ?, 'purchase' WHERE EXISTS
           (SELECT 1 FROM skin_purchases WHERE user_id = ? AND skin_id = ? AND status IN ('paid','under_dispute'))`
      )
      .bind(userId, skinId, userId, skinId),
    db
      .prepare(
        `DELETE FROM user_skin_entitlements
          WHERE user_id = ? AND skin_id = ? AND NOT EXISTS
            (SELECT 1 FROM skin_purchases WHERE user_id = ? AND skin_id = ? AND status IN ('paid','under_dispute'))`
      )
      .bind(userId, skinId, userId, skinId),
  ]);
}

interface SkinWebhookInput {
  eventId: string;
  eventName: string;
  chargeId: string | null;
  externalId: string | null;
  providerStatus: string;
  receiptUrl: string | null;
  devMode: boolean;
  skinPurchaseId?: string | null;
}

/** The status the event asks for; null when it says nothing about a purchase state tracked here. */
function webhookStatus(eventName: string, providerStatus: string): DonationStatus | null {
  const mapped = chargeStatus(providerStatus);
  if (mapped !== "pending") return mapped;
  if (eventName === "transparent.completed") return "paid";
  if (eventName === "transparent.refunded" || eventName === "transparent.lost") return "refunded";
  if (eventName === "transparent.disputed") {
    const status = providerStatus.toUpperCase();
    if (status === "UNDER_DISPUTE" || status === "DISPUTED") return "under_dispute";
    if (status === "REFUNDED") return "refunded";
    if (status === "PAID") return "paid";
  }
  return null;
}

/**
 * Applies a signed provider event to a skin purchase. Matched by `provider_charge_id` or by `externalId`
 * (the purchase id, present even before the charge id is stored) or by `metadata.skinPurchaseId`. The event
 * id is recorded first, so a replay changes nothing. Returns null when no purchase matches, leaving the
 * event to the donation path (when donations are on).
 */
export async function handleSkinWebhook(env: Env, input: SkinWebhookInput): Promise<Response | null> {
  if (!env.DB) return null;
  const db = env.DB;
  let row: PurchaseJoin | null;
  try {
    row = await db
      .prepare(
        `${JOIN} WHERE (p.provider_charge_id IS NOT NULL AND p.provider_charge_id = ?)
          OR p.id = ? OR p.id = ? LIMIT 1`
      )
      .bind(input.chargeId ?? "", input.externalId ?? "", input.skinPurchaseId ?? "")
      .first<PurchaseJoin>();
  } catch (error) {
    // Donations must keep reconciling on a database where migration 0017 has not been applied yet: the event is
    // simply not about a skin purchase, and the donation path (or the route's schema guard) answers.
    if (env.DONATIONS_ENABLED === "true" && error instanceof Error && /no such table: (?:skins|skin_purchases)\b/i.test(error.message)) return null;
    throw error;
  }
  if (!row) return null;
  const recorded = await db
    .prepare("INSERT OR IGNORE INTO abacatepay_webhook_events (id, event, charge_id) VALUES (?, ?, ?)")
    .bind(input.eventId, input.eventName, input.chargeId ?? row.provider_charge_id)
    .run();
  if (!recorded.meta.changes) return json({ ok: true, applied: false, duplicate: true }, { headers: NO_STORE });
  const next = webhookStatus(input.eventName, input.providerStatus);
  if (!next) return json({ ok: true, applied: false }, { headers: NO_STORE });
  const applied = await applySkinCharge(env, row.id, next, input.chargeId);
  return json({ ok: true, applied }, { headers: NO_STORE });
}
