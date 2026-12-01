/**
 * Administrative withdrawal of a published NGO (IMPL-0020; DEC-037). PROPOSTA: on only when
 * NGO_WITHDRAWAL_ENABLED = "true".
 *
 *   POST /admin/ngos/:id/withdraw {accountId, revision, reason} → {application}
 *   POST /admin/ngos/:id/publication {accountId, revision, action, lotId?} → {application}
 *
 * `reason` is the message to the organisation: the applicant reads it word for word in `GET /ngo/application`
 * (`withdrawal.reason`). It is not an internal note; there is none.
 *
 * Withdrawal releases the lot; unpublishing reserves it for the same approved NGO.
 *   - the row in `ngos` keeps `status = 'published'`; the ledger `ngo_withdrawals` (migration 0009) marks it, and
 *     signed-in and admin reads show the effective status `withdrawn`;
 *   - every lot the NGO actually holds goes back to `available`, which removes it from every public projection
 *     (they all require the published lot; none reads the ledger);
 *   - because the stored status stays `published`, the owner's account cannot apply again (0005 unique index) and
 *     the CNPJ stays taken;
 *   - files and photos stay stored; the applicant may still remove their own, never add or change any.
 *
 * One batch, guarded by this operation's token: only the winning request releases lots and writes the audit row.
 * The audit detail carries ids and the revision, never the message.
 */
import { stripUnseen } from "@vila/shared/accounts/moderation";
import type { ApplicationEmailStatus } from "@vila/shared/accounts/contract";

import { newId } from "./crypto";
import { HttpError, json, NO_STORE, readJson } from "./http";
import { notifyNgoApplicant } from "./mail";
import { APPLICATION_QUERY, applicationView, PUBLICATION_PAUSED, type NgoRow } from "./ngo";
import { assertAccount, assertStillAdmin, requireAdmin, STILL_ADMIN } from "./session";
import type { Env } from "./api";

type PublicationRow = NgoRow & { files_deleting: number };
const READ = `SELECT n.*, w.withdrawn_at, (${PUBLICATION_PAUSED}) AS publication_paused,
    COALESCE(u.files_deleting,0) AS files_deleting
    FROM ngos n LEFT JOIN ngo_withdrawals w ON w.ngo_id = n.id LEFT JOIN users u ON u.id = n.applicant_id WHERE n.id = ?`;
const OWNER_NOT_DELETING = "NOT EXISTS (SELECT 1 FROM users u WHERE u.id = n.applicant_id AND u.files_deleting = 1)";

async function publicationRequest(request: Request, env: Env, id: string) {
  if (env.NGO_WITHDRAWAL_ENABLED !== "true") throw new HttpError(404, "not_found");
  const admin = await requireAdmin(request, env);
  const body = await readJson(request); assertAccount(body, admin);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new HttpError(404, "not_found");
  if (!Number.isSafeInteger(body.revision) || (body.revision as number) < 1) throw new HttpError(400, "revision_required");
  return { admin, body, db: env.DB! };
}

async function approvedNgo(db: D1Database, id: string, actor: string, revision: unknown, operation: "withdrawal" | "publication") {
  const row = await db.prepare(READ).bind(id).first<PublicationRow>();
  if (!row) throw new HttpError(404, "not_found");
  if (row.applicant_id === actor) throw new HttpError(403, "self_review");
  if (operation === "withdrawal" && row.withdrawn_at) throw new HttpError(409, "application_withdrawn");
  if (row.files_deleting) throw new HttpError(409, "account_deleting");
  if (row.revision !== revision) throw new HttpError(409, "stale_revision");
  if (row.status !== "published") throw new HttpError(409, "bad_transition");
  return row;
}

async function publicationResult(db: D1Database, id: string, email?: ApplicationEmailStatus) {
  const after = await db.prepare(`${APPLICATION_QUERY} WHERE n.id = ?`).bind(id).first<NgoRow>();
  return json({ application: applicationView(after!), ...(email ? { email } : {}) }, { headers: NO_STORE });
}

export async function withdrawNgo(request: Request, env: Env, id: string): Promise<Response> {
  const { admin, body, db } = await publicationRequest(request, env, id);
  // Same rule as the block message (IMPL-0021): zero-width characters and direction overrides are neither counted
  // nor kept, so the organisation never reads an empty or reordered "reason". An embedded NUL is refused.
  const raw = typeof body.reason === "string" ? body.reason : "";
  const reason = stripUnseen(raw).trim();
  // Match SQLite length(): Unicode code points.
  const reasonLength = Array.from(reason).length;
  if (raw.includes("\0") || reasonLength < 10 || reasonLength > 1000)
    throw new HttpError(400, "reason_required", { reason: "Escreva a mensagem para a organização (10 a 1000 caracteres). Ela lê este texto." });
  const row = await approvedNgo(db, id, admin.id, body.revision, "withdrawal");

  const token = newId(), now = new Date().toISOString();
  const mine = "EXISTS (SELECT 1 FROM ngo_withdrawals WHERE ngo_id = ? AND operation_token = ?)";
  const [inserted] = await db.batch([
    db.prepare(`INSERT INTO ngo_withdrawals(ngo_id,operation_token,reason,actor,withdrawn_at,revision,lot_ids)
      SELECT n.id,?,?,?,?,n.revision + 1,(SELECT json_group_array(id) FROM (SELECT id FROM lots WHERE ngo_id = n.id ORDER BY id))
      FROM ngos n WHERE n.id = ? AND n.status = 'published' AND n.revision = ?
        AND NOT EXISTS (SELECT 1 FROM ngo_withdrawals w WHERE w.ngo_id = n.id)
        AND ${OWNER_NOT_DELETING} AND ${STILL_ADMIN}`)
      .bind(token, reason, admin.id, now, id, body.revision, admin.id),
    db.prepare(`UPDATE ngos SET revision = revision + 1, updated_at = ? WHERE id = ? AND ${mine}`).bind(now, id, id, token),
    // requested_lot_id is historical application data; revoke only the actual current associations.
    db.prepare(`UPDATE lots SET state = 'available', ngo_id = NULL WHERE ngo_id = ? AND ${mine}`).bind(id, id, token),
    db.prepare(`INSERT INTO audit_events(id,actor,action,subject,detail)
      SELECT ?,?,'ngo.withdraw',?,json_object('from',?,'to','withdrawn','revision',revision,'lots',json(lot_ids),'hasReason',json('true'))
      FROM ngo_withdrawals WHERE ngo_id = ? AND operation_token = ?`).bind(newId(), admin.id, `ngo:${id}`, row.publication_paused ? "unpublished" : "published", id, token),
  ]);
  if (!inserted.meta.changes) {
    await assertStillAdmin(db, admin.id);
    // Lost a race: say what won (another withdrawal, an account erasure, or a change of revision).
    const latest = await db.prepare(READ).bind(id).first<PublicationRow>();
    if (latest?.withdrawn_at) throw new HttpError(409, "application_withdrawn");
    if (latest?.files_deleting) throw new HttpError(409, "account_deleting");
    throw new HttpError(409, "stale_revision");
  }
  return publicationResult(db, id, await notifyNgoApplicant(env, id, row.name, "withdraw", token));
}

export async function setNgoPublication(request: Request, env: Env, id: string): Promise<Response> {
  const { admin, body, db } = await publicationRequest(request, env, id);
  const { action, lotId } = body;
  if (action !== "publish" && action !== "unpublish") throw new HttpError(400, "bad_action");
  if (lotId !== undefined && (action !== "publish" || typeof lotId !== "string" || !lotId || lotId.length > 80)) {
    throw new HttpError(400, "invalid_lot", { lotId: "Escolha um terreno válido." });
  }
  const row = await approvedNgo(db, id, admin.id, body.revision, "publication");
  const from = row.withdrawn_at ? "withdrawn" : row.publication_paused ? "unpublished" : "published";
  if ((action === "unpublish") !== (from === "published")) throw new HttpError(409, "bad_transition");

  const publishing = action === "publish";
  const wasWithdrawn = from === "withdrawn";
  if (wasWithdrawn && !lotId) throw new HttpError(400, "lot_required", { lotId: "Escolha um terreno disponível para publicar." });
  const expectedState = wasWithdrawn ? "available" : publishing ? "under_review" : "published";
  const target = await db.prepare(`SELECT id FROM lots WHERE state = ? AND ngo_id IS ?
    AND (? IS NULL OR id = ?) ORDER BY id = ? DESC, id LIMIT 1`)
    .bind(expectedState, wasWithdrawn ? null : id, lotId ?? null, lotId ?? null, row.requested_lot_id).first<{ id: string }>();
  if (!target) throw new HttpError(409, "lot_unavailable");

  const token = newId(), now = new Date().toISOString();
  const mine = "EXISTS (SELECT 1 FROM ngos WHERE id = ? AND file_write_token = ?)";
  const to = publishing ? "published" : "unpublished";
  const [claimed] = await db.batch([
    db.prepare(`UPDATE ngos AS n SET revision = revision + 1, updated_at = ?, file_write_token = ?,
      requested_lot_id = ?
      WHERE n.id = ? AND n.revision = ? AND n.status = 'published'
        AND ${OWNER_NOT_DELETING} AND ${STILL_ADMIN}
        AND EXISTS (SELECT 1 FROM ngo_withdrawals w WHERE w.ngo_id = n.id) = ?
        AND EXISTS (SELECT 1 FROM lots l WHERE l.id = ? AND l.state = ? AND l.ngo_id IS ?)`)
      .bind(now, token, target.id, id, body.revision, admin.id, Number(wasWithdrawn), target.id, expectedState, wasWithdrawn ? null : id),
    ...(publishing ? [
      db.prepare(`UPDATE lots SET state = 'available', ngo_id = NULL WHERE ngo_id = ? AND id != ? AND state = 'under_review' AND ${mine}`)
        .bind(id, target.id, id, token),
      db.prepare(`UPDATE lots SET state = 'published', ngo_id = ? WHERE id = ? AND ${mine}`).bind(id, target.id, id, token),
      db.prepare(`DELETE FROM ngo_withdrawals WHERE ngo_id = ? AND ${mine}`).bind(id, id, token),
    ] : [
      db.prepare(`UPDATE lots SET state = 'under_review' WHERE ngo_id = ? AND state = 'published' AND ${mine}`).bind(id, id, token),
    ]),
    db.prepare(`INSERT INTO audit_events(id,actor,action,subject,detail)
      SELECT ?,?,?,?,json_object('from',?,'to',?,'lotId',?,'previousLotId',?,'revision',revision)
      FROM ngos WHERE id = ? AND file_write_token = ?`)
      .bind(newId(), admin.id, publishing ? "ngo.republish" : "ngo.unpublish", `ngo:${id}`, from, to, target.id, row.requested_lot_id, id, token),
  ]);
  if (!claimed.meta.changes) {
    await assertStillAdmin(db, admin.id);
    await approvedNgo(db, id, admin.id, body.revision, "publication");
    throw new HttpError(409, "lot_unavailable");
  }
  return publicationResult(db, id);
}
