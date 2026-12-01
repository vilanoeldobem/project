/**
 * Premium full-body skins (IMPL-0038): the public catalogue and asset route, the account entitlements, and the
 * admin CRUD behind the private FILES bucket.
 *
 *   GET    /skins                           → active catalogue (never `asset_key`)
 *   GET    /skins/:slug/asset?v=<hash>      → the custom JSON from R2 (immutable only with the matching hash)
 *   GET    /me/skins                        → {owned: slugs}
 *   GET    /admin/skins                     → all rows + purchase/entitlement counts
 *   POST   /admin/skins                     → multipart upload (.vox or .json); always created inactive
 *   GET    /admin/skins/:id/preview         → {skin, definition}
 *   PATCH  /admin/skins/:id                 → metadata (name, description, price, paid, active, VFX)
 *   DELETE /admin/skins/:id                 → custom only, and only with no purchase/entitlement
 *   GET    /admin/skins/purchases           → latest 50 purchases (no e-mail)
 *
 * The five native kits are seeded by migration 0017 and are `builtin`: their rows may change price and
 * visibility but never their slug, asset or existence. A custom upload is validated by `parseFullSkin`
 * (or `parseVox` + `autoRigVox`) and stored as normalized JSON under `skins/<id>/<hash>.json`; the bucket is
 * private and this Worker is the only reader. The public catalogue and the asset route require the active row.
 *
 * Every admin write audits `skin.create`, `skin.update` or `skin.delete` in the same batch, guarded by
 * `STILL_ADMIN`; details carry ids, prices and the asset hash, never the uploaded bytes.
 */
import { FULL_SKIN_SLUG, nativeFullSkin, parseFullSkin, type FullSkinDefinition } from "@vila/shared/game/full-skins";
import { autoRigVox, parseVox, VoxError } from "@vila/shared/game/vox";

import { newId, sha256Hex } from "./crypto";
import { HttpError, json, NO_STORE, readJson } from "./http";
import { putReserved } from "./media-storage";
import { assertStillAdmin, requireAdmin, requireUser, STILL_ADMIN } from "./session";
import type { Env } from "./api";

export const SKIN_UPLOAD_MAX_BYTES = 2 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VFX_PRESETS = ["none", "sparks", "gold_sparks", "snow", "frost", "stardust"] as const;

export interface SkinRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  price_cents: number;
  is_paid: number;
  is_active: number;
  tier: string;
  vfx_preset: string;
  asset_key: string | null;
  asset_hash: string | null;
  builtin: number;
  created_at: string;
  updated_at: string;
}

interface SkinRowWithCounts extends SkinRow {
  purchases: number;
  entitlements: number;
}

/** The flag that keeps the catalogue and its admin routes dark until the owner turns them on. */
export function requireSkins(env: Env): void {
  if (env.SKINS_ENABLED !== "true") throw new HttpError(404, "skins_disabled");
}

/**
 * The private bucket that holds uploaded skin JSON. Deliberately not `filesBucket`, which is gated by
 * `NGO_FILES_ENABLED`: skins and NGO files share the binding but not the flag.
 */
export const skinBucket = (env: Env): R2Bucket | null => (env.SKINS_ENABLED === "true" && env.FILES ? env.FILES : null);

const publicView = (row: SkinRow) => ({
  id: row.id,
  slug: row.slug,
  name: row.name,
  description: row.description,
  priceCents: row.price_cents,
  isPaid: row.is_paid === 1,
  tier: row.tier,
  vfxPreset: row.vfx_preset,
  assetHash: row.asset_hash,
  builtin: row.builtin === 1,
});

const adminView = (row: SkinRowWithCounts) => ({
  ...publicView(row),
  isActive: row.is_active === 1,
  assetKey: row.asset_key,
  purchases: row.purchases,
  entitlements: row.entitlements,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const SKIN_QUERY = "SELECT * FROM skins WHERE id = ?";
const readSkin = (env: Env, id: string): Promise<SkinRow | null> => env.DB!.prepare(SKIN_QUERY).bind(id).first<SkinRow>();

const ADMIN_QUERY = `SELECT s.*,
    (SELECT COUNT(*) FROM skin_purchases p WHERE p.skin_id = s.id) AS purchases,
    (SELECT COUNT(*) FROM user_skin_entitlements e WHERE e.skin_id = s.id) AS entitlements
  FROM skins s ORDER BY s.created_at, s.rowid`;

/* ------------------------------------------------------------------ public */

export async function listPublicSkins(env: Env): Promise<Response> {
  requireSkins(env);
  if (!env.DB) throw new HttpError(503, "db_unavailable");
  const { results } = await env.DB.prepare("SELECT * FROM skins WHERE is_active = 1 ORDER BY created_at, rowid").all<SkinRow>();
  return json({ skins: results.map(publicView) }, { headers: NO_STORE });
}

export async function skinAsset(env: Env, slug: string, url: URL): Promise<Response> {
  requireSkins(env);
  if (!env.DB) throw new HttpError(503, "db_unavailable");
  const row = await env.DB.prepare("SELECT asset_key, asset_hash FROM skins WHERE slug = ? AND is_active = 1")
    .bind(slug)
    .first<Pick<SkinRow, "asset_key" | "asset_hash">>();
  if (!row?.asset_key) throw new HttpError(404, "skin_not_found");
  const bucket = skinBucket(env);
  if (!bucket) throw new HttpError(503, "skin_bucket_unavailable");
  const object = await bucket.get(row.asset_key);
  if (!object) throw new HttpError(404, "skin_asset_unavailable");
  const immutable = url.searchParams.get("v") === row.asset_hash;
  return new Response(object.body, {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": immutable ? "public, max-age=31536000, immutable" : "no-store",
    },
  });
}

/* ----------------------------------------------------------------- account */

export async function mySkins(request: Request, env: Env): Promise<Response> {
  requireSkins(env);
  const user = await requireUser(request, env);
  const { results } = await env.DB!.prepare(
    `SELECT s.slug FROM user_skin_entitlements e JOIN skins s ON s.id = e.skin_id
      WHERE e.user_id = ? AND s.is_active = 1 ORDER BY s.slug`
  )
    .bind(user.id)
    .all<{ slug: string }>();
  return json({ owned: results.map((row) => row.slug) }, { headers: NO_STORE });
}

/* ------------------------------------------------------------------- admin */

export async function listAdminSkins(request: Request, env: Env): Promise<Response> {
  requireSkins(env);
  await requireAdmin(request, env);
  const { results } = await env.DB!.prepare(ADMIN_QUERY).all<SkinRowWithCounts>();
  return json({ skins: results.map(adminView) }, { headers: NO_STORE });
}

/** The extension decides the parser; anything else is refused as a file type. */
function fileKind(filename: string): "vox" | "json" | null {
  const name = filename.toLowerCase();
  if (name.endsWith(".vox")) return "vox";
  if (name.endsWith(".json")) return "json";
  return null;
}

interface CreateFields {
  slug: string;
  name: string;
  description: string;
  priceCents: number;
  isPaid: boolean;
  vfxPreset: string;
}

function createFields(form: FormData): CreateFields {
  const text = (key: string) => (typeof form.get(key) === "string" ? (form.get(key) as string) : "");
  const slug = text("slug").trim();
  const name = text("name").trim();
  const description = text("description").trim();
  const rawPrice = text("priceCents").trim();
  const priceCents = rawPrice ? Number(rawPrice) : 0;
  const isPaid = text("isPaid") === "true" || text("isPaid") === "1";
  const vfxPreset = text("vfxPreset").trim() || "none";
  if (!FULL_SKIN_SLUG.test(slug)) throw new HttpError(400, "invalid_slug", { slug: "Use de 3 a 40 letras minúsculas, números ou _." });
  const errors: Record<string, string> = {};
  if (name.length < 1 || name.length > 60) errors.name = "Informe o nome da skin (1 a 60 caracteres).";
  if (description.length > 280) errors.description = "A descrição pode ter até 280 caracteres.";
  if (!Number.isSafeInteger(priceCents) || priceCents < 0 || priceCents > 50000)
    errors.priceCents = "Informe o preço em centavos, de 0 a 50000.";
  if (isPaid && priceCents < 200) errors.priceCents = "Uma skin paga precisa custar pelo menos R$ 2,00.";
  if (!(VFX_PRESETS as readonly string[]).includes(vfxPreset)) errors.vfxPreset = "Escolha um efeito válido.";
  if (Object.keys(errors).length) throw new HttpError(400, "invalid", errors);
  return { slug, name, description, priceCents, isPaid, vfxPreset };
}

/** Reads the uploaded file as a normalized definition, with the submitted slug/name/VFX as the authority. */
function definitionFromUpload(bytes: Uint8Array, kind: "vox" | "json", fields: CreateFields): FullSkinDefinition {
  const fail = (detail: string): never => {
    throw new HttpError(400, "invalid_skin", { file: detail });
  };
  if (kind === "vox") {
    let rigged: FullSkinDefinition;
    try {
      rigged = autoRigVox(parseVox(bytes), fields.slug, fields.name);
    } catch (error) {
      if (error instanceof VoxError) return fail(error.code);
      throw error;
    }
    return (
      parseFullSkin({ ...rigged, slug: fields.slug, name: fields.name, vfx: fields.vfxPreset }) ??
      fail("O modelo .vox não cabe no orçamento de faces ou não tem as seis partes.")
    );
  }
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return fail("O arquivo não é um JSON válido.");
  }
  const parsed = parseFullSkin(raw);
  if (!parsed) return fail("A definição da skin é inválida.");
  return parseFullSkin({ ...parsed, slug: fields.slug, name: fields.name, vfx: fields.vfxPreset }) ?? fail("A definição da skin é inválida.");
}

export async function createSkin(request: Request, env: Env): Promise<Response> {
  requireSkins(env);
  const admin = await requireAdmin(request, env);
  const db = env.DB!;
  if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("multipart/form-data"))
    throw new HttpError(415, "skin_file_type");
  // Multipart overhead sits around the file; refuse an obviously oversized body before parsing it.
  if (Number(request.headers.get("Content-Length") ?? 0) > SKIN_UPLOAD_MAX_BYTES + 64 * 1024) throw new HttpError(413, "skin_file_too_large");
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new HttpError(400, "skin_file_required");
  }
  const file = form.get("file");
  if (!file || typeof file === "string") throw new HttpError(400, "skin_file_required");
  if (file.size > SKIN_UPLOAD_MAX_BYTES) throw new HttpError(413, "skin_file_too_large");
  const kind = fileKind(file.name ?? "");
  if (!kind) throw new HttpError(415, "skin_file_type");
  const fields = createFields(form);
  const bucket = skinBucket(env);
  if (!bucket) throw new HttpError(503, "skin_bucket_unavailable");

  if (await db.prepare("SELECT 1 AS x FROM skins WHERE slug = ?").bind(fields.slug).first())
    throw new HttpError(409, "skin_exists");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const definition = definitionFromUpload(bytes, kind, fields);
  const stored = new TextEncoder().encode(JSON.stringify(definition));
  const assetHash = (await sha256Hex(JSON.stringify(definition))).slice(0, 16);
  const id = newId();
  const now = new Date().toISOString();
  let inserted: D1Result;
  try {
    inserted = await db
      .prepare(
        `INSERT INTO skins (id, slug, name, description, price_cents, is_paid, is_active, tier, vfx_preset, builtin)
         SELECT ?, ?, ?, ?, ?, ?, 0, 'mythic', ?, 0 WHERE ${STILL_ADMIN}`
      )
      .bind(id, fields.slug, fields.name, fields.description, fields.priceCents, fields.isPaid ? 1 : 0, fields.vfxPreset, admin.id)
      .run();
  } catch (error) {
    if (error instanceof Error && /UNIQUE/i.test(error.message)) throw new HttpError(409, "skin_exists");
    throw error;
  }
  if (!inserted.meta.changes) {
    await assertStillAdmin(db, admin.id);
    throw new HttpError(403, "admin_only");
  }

  const key = `skins/${id}/${assetHash}.json`;
  try {
    await putReserved(bucket, key, stored, "application/json", async () =>
      Boolean(await db.prepare("SELECT 1 AS x FROM skins WHERE id = ?").bind(id).first())
    );
    const [updated] = await db.batch([
      db.prepare(`UPDATE skins SET asset_key = ?, asset_hash = ?, updated_at = ? WHERE id = ? AND ${STILL_ADMIN}`).bind(key, assetHash, now, id, admin.id),
      db
        .prepare(`INSERT INTO audit_events (id, actor, action, subject, detail) SELECT ?, ?, 'skin.create', ?, ? WHERE EXISTS (SELECT 1 FROM skins WHERE id = ? AND asset_key = ?)`)
        .bind(
          newId(),
          admin.id,
          `skin:${id}`,
          JSON.stringify({ slug: fields.slug, kind, assetHash, priceCents: fields.priceCents, isPaid: fields.isPaid, vfxPreset: fields.vfxPreset }),
          id,
          key
        ),
    ]);
    if (!updated.meta.changes) {
      await assertStillAdmin(db, admin.id);
      throw new HttpError(404, "skin_not_found");
    }
  } catch (error) {
    await db.prepare("DELETE FROM skins WHERE id = ?").bind(id).run().catch(() => undefined);
    await bucket.delete(key).catch(() => undefined);
    throw error;
  }
  return json({ skin: adminView((await db.prepare(ADMIN_QUERY.replace(" ORDER BY s.created_at, s.rowid", " WHERE s.id = ?")).bind(id).first<SkinRowWithCounts>())!), definition }, {
    status: 201,
    headers: NO_STORE,
  });
}

export async function previewSkin(request: Request, env: Env, id: string): Promise<Response> {
  requireSkins(env);
  await requireAdmin(request, env);
  if (!UUID.test(id)) throw new HttpError(404, "skin_not_found");
  const row = await readSkin(env, id);
  if (!row) throw new HttpError(404, "skin_not_found");
  const counts = await env.DB!.prepare(
    "SELECT (SELECT COUNT(*) FROM skin_purchases WHERE skin_id = ?) AS purchases, (SELECT COUNT(*) FROM user_skin_entitlements WHERE skin_id = ?) AS entitlements"
  )
    .bind(id, id)
    .first<{ purchases: number; entitlements: number }>();
  const skin = adminView({ ...row, purchases: counts?.purchases ?? 0, entitlements: counts?.entitlements ?? 0 });
  if (row.builtin === 1) {
    const definition = nativeFullSkin(row.slug);
    if (!definition) throw new HttpError(404, "skin_not_found");
    return json({ skin, definition }, { headers: NO_STORE });
  }
  const bucket = skinBucket(env);
  if (!bucket) throw new HttpError(503, "skin_bucket_unavailable");
  if (!row.asset_key) throw new HttpError(404, "skin_asset_unavailable");
  const object = await bucket.get(row.asset_key);
  if (!object) throw new HttpError(404, "skin_asset_unavailable");
  let raw: unknown;
  try {
    raw = await new Response(object.body).json();
  } catch {
    throw new HttpError(404, "skin_asset_unavailable");
  }
  const definition = parseFullSkin(raw);
  if (!definition) throw new HttpError(404, "skin_asset_unavailable");
  return json({ skin, definition }, { headers: NO_STORE });
}

export async function updateSkin(request: Request, env: Env, id: string): Promise<Response> {
  requireSkins(env);
  const admin = await requireAdmin(request, env);
  if (!UUID.test(id)) throw new HttpError(404, "skin_not_found");
  const db = env.DB!;
  const row = await readSkin(env, id);
  if (!row) throw new HttpError(404, "skin_not_found");
  const body = await readJson(request, 8_000);
  const errors: Record<string, string> = {};
  const name = body.name === undefined ? row.name : typeof body.name === "string" ? body.name.trim() : "";
  const description = body.description === undefined ? row.description : typeof body.description === "string" ? body.description.trim() : "";
  const priceCents = body.priceCents === undefined ? row.price_cents : typeof body.priceCents === "number" ? body.priceCents : -1;
  const isPaid = body.isPaid === undefined ? row.is_paid === 1 : body.isPaid === true;
  const isActive = body.isActive === undefined ? row.is_active === 1 : body.isActive === true;
  const vfxPreset = body.vfxPreset === undefined ? row.vfx_preset : typeof body.vfxPreset === "string" ? body.vfxPreset : "";
  if (name.length < 1 || name.length > 60) errors.name = "Informe o nome da skin (1 a 60 caracteres).";
  if (description.length > 280) errors.description = "A descrição pode ter até 280 caracteres.";
  if (!Number.isSafeInteger(priceCents) || priceCents < 0 || priceCents > 50000) errors.priceCents = "Informe o preço em centavos, de 0 a 50000.";
  if (isPaid && priceCents < 200) errors.priceCents = "Uma skin paga precisa custar pelo menos R$ 2,00.";
  if (typeof body.isPaid !== "undefined" && typeof body.isPaid !== "boolean") errors.isPaid = "Escolha se a skin é paga.";
  if (typeof body.isActive !== "undefined" && typeof body.isActive !== "boolean") errors.isActive = "Escolha se a skin está publicada.";
  if (!(VFX_PRESETS as readonly string[]).includes(vfxPreset)) errors.vfxPreset = "Escolha um efeito válido.";
  if (Object.keys(errors).length) throw new HttpError(400, "invalid", errors);

  const now = new Date().toISOString();
  const [updated] = await db.batch([
    db
      .prepare(
        `UPDATE skins SET name = ?, description = ?, price_cents = ?, is_paid = ?, is_active = ?, vfx_preset = ?, updated_at = ?
          WHERE id = ? AND ${STILL_ADMIN}`
      )
      .bind(name, description, priceCents, isPaid ? 1 : 0, isActive ? 1 : 0, vfxPreset, now, id, admin.id),
    db
      .prepare(`INSERT INTO audit_events (id, actor, action, subject, detail) SELECT ?, ?, 'skin.update', ?, ? WHERE EXISTS (SELECT 1 FROM skins WHERE id = ? AND updated_at = ?) AND ${STILL_ADMIN}`)
      .bind(
        newId(),
        admin.id,
        `skin:${id}`,
        JSON.stringify({ name, priceCents, isPaid, isActive, vfxPreset }),
        id,
        now,
        admin.id
      ),
  ]);
  if (!updated.meta.changes) {
    await assertStillAdmin(db, admin.id);
    throw new HttpError(404, "skin_not_found");
  }
  const fresh = await db.prepare(ADMIN_QUERY.replace(" ORDER BY s.created_at, s.rowid", " WHERE s.id = ?")).bind(id).first<SkinRowWithCounts>();
  return json({ skin: adminView(fresh!) }, { headers: NO_STORE });
}

export async function deleteSkin(request: Request, env: Env, id: string): Promise<Response> {
  requireSkins(env);
  const admin = await requireAdmin(request, env);
  if (!UUID.test(id)) throw new HttpError(404, "skin_not_found");
  const db = env.DB!;
  const row = await readSkin(env, id);
  if (!row) throw new HttpError(404, "skin_not_found");
  if (row.builtin === 1) throw new HttpError(409, "skin_builtin");
  const used = await db
    .prepare("SELECT (SELECT COUNT(*) FROM skin_purchases WHERE skin_id = ?) + (SELECT COUNT(*) FROM user_skin_entitlements WHERE skin_id = ?) AS n")
    .bind(id, id)
    .first<{ n: number }>();
  if ((used?.n ?? 0) > 0) throw new HttpError(409, "skin_has_purchases");
  const bucket = skinBucket(env);
  if (row.asset_key && !bucket) throw new HttpError(503, "skin_bucket_unavailable");
  // The marker makes the audit conditional on this request's own update: a lost admin role writes nothing.
  const marker = new Date().toISOString();
  const results = await db.batch([
    db.prepare(`UPDATE skins SET updated_at = ? WHERE id = ? AND ${STILL_ADMIN}`).bind(marker, id, admin.id),
    db
      .prepare(`INSERT INTO audit_events (id, actor, action, subject, detail) SELECT ?, ?, 'skin.delete', ?, ? WHERE EXISTS (SELECT 1 FROM skins WHERE id = ? AND updated_at = ?) AND ${STILL_ADMIN}`)
      .bind(newId(), admin.id, `skin:${id}`, JSON.stringify({ slug: row.slug, assetHash: row.asset_hash }), id, marker, admin.id),
    db.prepare(`DELETE FROM skins WHERE id = ? AND updated_at = ? AND ${STILL_ADMIN}`).bind(id, marker, admin.id),
  ]);
  if (!results[2].meta.changes) {
    await assertStillAdmin(db, admin.id);
    throw new HttpError(404, "skin_not_found");
  }
  if (row.asset_key) {
    try {
      await bucket!.delete(row.asset_key);
    } catch {
      throw new HttpError(503, "skin_asset_unavailable");
    }
  }
  return new Response(null, { status: 204, headers: NO_STORE });
}

export async function adminSkinPurchases(request: Request, env: Env): Promise<Response> {
  requireSkins(env);
  await requireAdmin(request, env);
  const { results } = await env.DB!.prepare(
    `SELECT p.id, u.nickname, s.slug AS skin_slug, s.name AS skin_name, p.amount_cents, p.status, p.created_at, p.paid_at
       FROM skin_purchases p JOIN users u ON u.id = p.user_id JOIN skins s ON s.id = p.skin_id
      ORDER BY p.created_at DESC LIMIT 50`
  ).all<{ id: string; nickname: string; skin_slug: string; skin_name: string; amount_cents: number; status: string; created_at: string; paid_at: string | null }>();
  return json(
    {
      purchases: results.map((row) => ({
        id: row.id,
        nickname: row.nickname,
        skinSlug: row.skin_slug,
        skinName: row.skin_name,
        amountCents: row.amount_cents,
        status: row.status,
        createdAt: row.created_at,
        paidAt: row.paid_at,
      })),
    },
    { headers: NO_STORE }
  );
}
