/**
 * NGO application (P12; DEC-015, DEC-037; IMPL-0011). A signed-in, verified account applies for one lot.
 *
 *   GET  /ngo/application  → {application | null, files}   (the caller's own; `files` is empty unless IMPL-0017 is on)
 *   POST /ngo/application {accountId, …} → 201/200 {application, files}   (submit, or resubmit after "changes requested" / rejection)
 *
 * States (PROPOSTA names from the plan): submitted → under_review → published | changes_requested | rejected.
 * The lot is reserved on submission (`application_sent`), follows the review (`under_review`), is published
 * only by an admin approval, and is released on rejection. Nothing is public before approval.
 *
 * An NGO withdrawn by the administration (IMPL-0020, PROPOSTA; ngo-withdrawal.ts) keeps `status = 'published'` in
 * the table. Every answer here goes through the withdrawal ledger and shows the effective status `withdrawn`, with
 * `withdrawal: {reason, at}`: `reason` is the message the administration wrote to the organisation.
 */
import { validateApplication, type NgoApplication } from "@vila/shared/accounts/validate";
import type { OwnApplicationSummary } from "@vila/shared/accounts/contract";

import { newId } from "./crypto";
import { readNgoPayment } from "./donations";
import { noFilesTable, socialContractBucket } from "./files";
import type { ApplicationFile } from "@vila/shared/accounts/files";
import { HttpError, json, NO_STORE, readJson } from "./http";
import { notifyNgoApplicant } from "./mail";
import { assertAccount, requireUser } from "./session";
import type { Env } from "./api";

export interface NgoRow {
  id: string;
  name: string;
  cnpj: string;
  cnpj_opened_on: string;
  city: string;
  summary: string;
  description: string;
  funds_confirmation: string;
  social_links?: string;
  publish_presentation_on_approval?: number;
  people_per_100_brl?: number | null;
  declarations: string;
  tags: string;
  projects: string;
  requested_lot_id: string;
  status: string;
  revision: number;
  review_note: string | null;
  applicant_id: string | null;
  created_at: string;
  updated_at: string;
  withdrawal_reason?: string | null;
  withdrawn_at?: string | null;
  publication_paused?: number;
}

/**
 * Approval remains historical; the ledger supplies the effective private status in the same snapshot. Needs
 * migration 0009: without it the signed-in routes answer 503 schema_outdated (api.ts). Never use it in a public route.
 */
export const PUBLICATION_PAUSED = `n.status='published'
  AND EXISTS (SELECT 1 FROM lots l WHERE l.ngo_id=n.id AND l.state='under_review')
  AND NOT EXISTS (SELECT 1 FROM lots l WHERE l.ngo_id=n.id AND l.state='published')`;

export const APPLICATION_QUERY = `SELECT n.*, w.reason AS withdrawal_reason, w.withdrawn_at,
  (${PUBLICATION_PAUSED}) AS publication_paused
  FROM ngos n LEFT JOIN ngo_withdrawals w ON w.ngo_id = n.id`;

export const applicationView = (r: NgoRow) => ({
  id: r.id,
  name: r.name,
  cnpj: r.cnpj,
  openedOn: r.cnpj_opened_on,
  city: r.city,
  summary: r.summary,
  description: r.description,
  fundsConfirmation: r.funds_confirmation,
  ...(r.social_links && r.social_links !== "{}" ? { socialLinks: JSON.parse(r.social_links) as NgoApplication["socialLinks"] } : {}),
  ...(r.publish_presentation_on_approval === 1 ? { publishPresentationOnApproval: true as const } : {}),
  ...(typeof r.people_per_100_brl === "number" ? { peoplePer100Brl: r.people_per_100_brl } : {}),
  declarations: JSON.parse(r.declarations ?? "{}") as NgoApplication["declarations"],
  tags: JSON.parse(r.tags ?? "[]") as string[],
  projects: JSON.parse(r.projects ?? "[]") as NgoApplication["projects"],
  lotId: r.requested_lot_id,
  status: r.withdrawn_at ? "withdrawn" : r.publication_paused ? "unpublished" : r.status,
  revision: r.revision,
  reviewNote: r.review_note,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  ...(r.withdrawn_at ? { withdrawal: { reason: r.withdrawal_reason, at: r.withdrawn_at } } : {}),
});

export async function privateApplicationView(env: Env, row: NgoRow) {
  const payment = await readNgoPayment(env, row.id);
  return {
    ...applicationView(row),
    ...(payment ? { paymentMethod: payment.method, donationUrl: payment.donationUrl ?? "" } : {}),
    ...(payment && env.DONATIONS_ENABLED === "true" ? { ngoPayment: payment } : {}),
  };
}

const ACTIVE = ["submitted", "under_review", "published"];

export async function myApplication(env: Env, userId: string, ngoId?: string, requireSelection = false): Promise<NgoRow | null> {
  if (ngoId !== undefined) return env.DB!.prepare(`${APPLICATION_QUERY} WHERE n.applicant_id = ? AND n.id = ?`).bind(userId, ngoId).first<NgoRow>();
  const { results } = await env.DB!.prepare(`${APPLICATION_QUERY} WHERE n.applicant_id = ? ORDER BY n.created_at DESC, n.id DESC LIMIT 2`)
    .bind(userId).all<NgoRow>();
  if (requireSelection && results.length > 1) throw new HttpError(409, "application_selection_required");
  return results[0] ?? null;
}

/** Application and file list share one SQL snapshot, so the admin cannot approve mismatched evidence. */
export async function applicationSnapshot(env: Env, value: string, byOwner = false, ngoId?: string) {
  const fileList = `COALESCE((SELECT json_group_array(json_object(
    'id',id,'kind',kind,'contentType',content_type,'size',size,'createdAt',created_at))
    FROM (SELECT * FROM ngo_files WHERE ngo_id = n.id ORDER BY kind = 'logo' DESC,created_at,id)), '[]')`;
  const query = (files: string) => env.DB!.prepare(`SELECT n.*, w.reason AS withdrawal_reason, w.withdrawn_at,
    (${PUBLICATION_PAUSED}) AS publication_paused, ${files} AS file_snapshot
    FROM ngos n LEFT JOIN ngo_withdrawals w ON w.ngo_id = n.id
    WHERE ${byOwner ? "n.applicant_id" : "n.id"} = ? ${ngoId !== undefined ? "AND n.id = ?" : ""}
    ORDER BY n.created_at DESC, n.id DESC LIMIT 1`)
    .bind(value, ...(ngoId !== undefined ? [ngoId] : [])).first<NgoRow & { file_snapshot: string }>();
  let row: Awaited<ReturnType<typeof query>>;
  try { row = await query(env.FILES ? fileList : "'[]'"); }
  catch (error) {
    if (!noFilesTable(error)) throw error;
    row = await query("'[]'");
  }
  return { row, files: row ? JSON.parse(row.file_snapshot) as ApplicationFile[] : [] };
}

export async function getApplication(request: Request, env: Env): Promise<Response> {
  const user = await requireUser(request, env);
  const ngoId = new URL(request.url).searchParams.get("ngoId") ?? undefined;
  const { row, files } = await applicationSnapshot(env, user.id, true, ngoId);
  if (!row && ngoId !== undefined) throw new HttpError(404, "not_found");
  return json({
    application: row ? await privateApplicationView(env, row) : null,
    files,
    ...(socialContractBucket(env) ? { socialContractUploads: true } : {}),
  }, { headers: NO_STORE });
}

export async function listOwnApplications(request: Request, env: Env): Promise<Response> {
  const user = await requireUser(request, env);
  const { results } = await env.DB!.prepare(`SELECT n.id, n.cnpj, n.name, COALESCE(n.requested_lot_id, '') AS lotId,
    CASE WHEN w.ngo_id IS NOT NULL THEN 'withdrawn' WHEN (${PUBLICATION_PAUSED}) THEN 'unpublished' ELSE n.status END AS status
    FROM ngos n LEFT JOIN ngo_withdrawals w ON w.ngo_id = n.id
    WHERE n.applicant_id = ? ORDER BY n.updated_at DESC, n.id DESC`).bind(user.id).all<OwnApplicationSummary>();
  return json({ applications: results, ...(socialContractBucket(env) ? { socialContractUploads: true } : {}) }, { headers: NO_STORE });
}

export async function submitApplication(request: Request, env: Env, today = new Date()): Promise<Response> {
  const user = await requireUser(request, env);
  if (!user.verified_at) throw new HttpError(403, "not_verified");
  if (user.files_deleting) throw new HttpError(409, "account_deleting");
  const body = await readJson(request, 64_000);
  assertAccount(body, user);
  const donationsEnabled = env.DONATIONS_ENABLED === "true";
  const { value, errors } = validateApplication(body, today);
  if (Object.keys(errors).length) throw new HttpError(400, "invalid", errors as Record<string, string>);
  const db = env.DB!;
  const selector = body.ngoId;
  if (selector !== undefined && selector !== null && (typeof selector !== "string" || !selector || selector.length > 80))
    throw new HttpError(400, "invalid");
  const legacy = selector === undefined;
  const current = selector === null ? null : await myApplication(env, user.id, selector, true);
  if (typeof selector === "string" && !current) throw new HttpError(404, "not_found");
  if (current?.withdrawn_at) throw new HttpError(409, "application_withdrawn");
  if (current && ACTIVE.includes(current.status)) throw new HttpError(409, "application_active");
  // Clients that edited a known revision cannot overwrite a newer round of requested changes.
  if ((!legacy || body.revision !== undefined) && body.revision !== (current?.revision ?? 0)) throw new HttpError(409, "application_changed");

  const lot = await db.prepare("SELECT id, state, ngo_id FROM lots WHERE id = ?").bind(value.lotId).first<{ id: string; state: string; ngo_id: string | null }>();
  const ngoId = current?.id ?? newId();
  if (!lot || !(lot.state === "available" || lot.ngo_id === ngoId)) throw new HttpError(409, "lot_unavailable", { lotId: "Esse terreno não está mais disponível. Escolha outro." });
  const other = await db.prepare("SELECT id FROM ngos WHERE cnpj = ? AND id != ?").bind(value.cnpj, ngoId).first();
  if (other) throw new HttpError(409, "cnpj_in_use", { cnpj: "Já existe uma candidatura com esse CNPJ." });

  const fields = [
    value.name, value.cnpj, value.openedOn, value.city, value.summary, value.description, value.fundsConfirmation,
    JSON.stringify(value.declarations), JSON.stringify(value.tags), JSON.stringify(value.projects), value.lotId,
  ];
  const now = new Date().toISOString();
  const revision = current ? current.revision + 1 : 1;
  // A new applicant has a fresh id. Resubmissions share an id and can race for the same revision.
  const writeToken = current ? newId() : null;
  const applied = writeToken ? "id = ? AND file_write_token = ?" : "id = ?";
  const appliedParams = writeToken ? [ngoId, writeToken] : [ngoId];
  const LOT_HELD = "EXISTS (SELECT 1 FROM lots WHERE id = ? AND ngo_id = ?)";
  // The applicant is not erasing the account and was not blocked meanwhile (IMPL-0021): checked again in SQL.
  const EDITABLE = "status IN ('changes_requested', 'rejected') AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = ngos.applicant_id AND (u.files_deleting = 1 OR u.blocked = 1))";
  /*
   * One transaction where every write is guarded by the previous one: reserve the lot (only if the lot is
   * free and the application is still in the state we read) → write the application (only if the lot is
   * now ours) → release an old lot and audit (only if this submission wrote the application). A lost
   * race makes the guards false and nothing is written; foreign keys are checked at commit, so a new row
   * may be referenced by the lot before it exists in the same transaction.
   */
  const statements = [db.prepare("PRAGMA defer_foreign_keys = true")];
  if (current) {
    statements.push(
      db.prepare(
        `UPDATE lots SET state = 'application_sent', ngo_id = ? WHERE id = ? AND (state = 'available' OR ngo_id = ?)
           AND EXISTS (SELECT 1 FROM ngos WHERE id = ? AND ${EDITABLE} AND revision = ?)`
      ).bind(ngoId, value.lotId, ngoId, ngoId, current.revision),
      db.prepare(
        `UPDATE ngos SET name = ?, cnpj = ?, cnpj_opened_on = ?, city = ?, summary = ?, description = ?, funds_confirmation = ?,
                declarations = ?, tags = ?, projects = ?, requested_lot_id = ?, status = 'submitted', revision = ?,
                review_note = NULL, updated_at = ?, file_write_token = ? WHERE id = ? AND ${EDITABLE} AND revision = ? AND ${LOT_HELD}`
      ).bind(...fields, revision, now, writeToken, ngoId, current.revision, value.lotId, ngoId)
    );
    // A disabled payments feature can still have a previously confirmed beneficiary. Pre-0011 has none.
    if (current.cnpj !== value.cnpj && (donationsEnabled || await db.prepare(
      "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'ngo_payment_configs'"
    ).first())) {
      statements.push(db.prepare(`UPDATE ngo_payment_configs SET sub_account_id = NULL, link_validated = 0, updated_at = ?
        WHERE ngo_id = ? AND EXISTS (SELECT 1 FROM ngos WHERE ${applied})`)
        .bind(now, ngoId, ...appliedParams));
    }
    if (current.requested_lot_id && current.requested_lot_id !== value.lotId)
      statements.push(
        db.prepare(
          `UPDATE lots SET state = 'available', ngo_id = NULL WHERE id = ? AND ngo_id = ? AND state != 'published'
             AND EXISTS (SELECT 1 FROM ngos WHERE ${applied})`
        ).bind(current.requested_lot_id, ngoId, ...appliedParams)
      );
  } else {
    statements.push(
      db.prepare(
        `UPDATE lots SET state = 'application_sent', ngo_id = ? WHERE id = ? AND state = 'available'
           AND (? = 0 OR NOT EXISTS (SELECT 1 FROM ngos WHERE applicant_id = ? AND status IN ('submitted', 'under_review', 'changes_requested', 'published')))
           AND EXISTS (SELECT 1 FROM users WHERE id = ? AND files_deleting = 0 AND blocked = 0)`
      ).bind(ngoId, value.lotId, Number(legacy), user.id, user.id),
      db.prepare(
        `INSERT INTO ngos (name, cnpj, cnpj_opened_on, city, summary, description, funds_confirmation, declarations, tags, projects,
                           requested_lot_id, id, applicant_id, status)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted' WHERE ${LOT_HELD}`
      ).bind(...fields, ngoId, user.id, value.lotId, ngoId)
    );
  }
  statements.push(
    db.prepare(
      `INSERT INTO audit_events (id, actor, action, subject, detail) SELECT ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM ngos WHERE ${applied})`
    ).bind(newId(), user.id, current ? "ngo.resubmit" : "ngo.submit", `ngo:${ngoId}`, JSON.stringify({ lot: value.lotId, revision }), ...appliedParams)
  );
  if (value.socialLinks) {
    statements.push(
      db.prepare(`UPDATE ngos SET social_links = ? WHERE ${applied}`).bind(JSON.stringify(value.socialLinks), ...appliedParams)
    );
  }
  if (value.publishPresentationOnApproval || current?.publish_presentation_on_approval === 1) {
    statements.push(db.prepare(`UPDATE ngos SET publish_presentation_on_approval = ? WHERE ${applied}`)
      .bind(value.publishPresentationOnApproval ? 1 : 0, ...appliedParams));
  }
  if (value.peoplePer100Brl !== undefined) {
    statements.push(db.prepare(`UPDATE ngos SET people_per_100_brl = ? WHERE ${applied}`)
      .bind(value.peoplePer100Brl, ...appliedParams));
  }
  // Save the requested method for review even when the payment routes are disabled.
  if (donationsEnabled || body.paymentMethod !== undefined) {
    const method = value.paymentMethod ?? "abacatepay";
    const url = method === "external_link" ? value.donationUrl ?? "" : "";
    statements.push(
      db.prepare(`INSERT OR IGNORE INTO ngo_payment_configs (ngo_id, payment_method, donation_url) SELECT id, ?, ? FROM ngos WHERE ${applied}`).bind(method, url, ...appliedParams)
    );
    // An older client can omit the preference. Keep any existing one.
    if (body.paymentMethod !== undefined) statements.push(
      db.prepare(`UPDATE ngo_payment_configs SET payment_method = ?, donation_url = ?,
        link_validated = CASE WHEN payment_method = ? AND donation_url = ? THEN link_validated ELSE 0 END, updated_at = ?
        WHERE ngo_id = ? AND EXISTS (SELECT 1 FROM ngos WHERE ${applied})`)
        .bind(method, url, method, url, now, ngoId, ...appliedParams)
    );
  }
  let written = 0;
  try {
    written = (await db.batch(statements))[2].meta.changes;
  } catch (err) {
    // A constraint at commit (CNPJ taken, second active application) means nothing was written; any other
    // database failure is a real error, not "lot unavailable".
    if (!/constraint/i.test(err instanceof Error ? err.message : String(err))) throw err;
    written = 0;
  }
  if (!written) {
    // Blocked while this was being sent (IMPL-0021): nothing was written, and the reason is not the lot.
    if (await db.prepare("SELECT 1 AS x FROM users WHERE id = ? AND blocked = 1").bind(user.id).first()) throw new HttpError(403, "session_blocked");
    const active = current || legacy ? await myApplication(env, user.id, current?.id, legacy && !current) : null;
    if (legacy && active && ACTIVE.includes(active.status) && (!current || active.revision !== revision)) throw new HttpError(409, "application_active");
    const dup = await db.prepare("SELECT id FROM ngos WHERE cnpj = ? AND id != ?").bind(value.cnpj, ngoId).first();
    if (dup) throw new HttpError(409, "cnpj_in_use", { cnpj: "Já existe uma candidatura com esse CNPJ." });
    // The application moved on while this was being sent (a file was added or removed, IMPL-0017): not the lot's fault.
    if (current && active && active.revision !== current.revision) throw new HttpError(409, "application_changed");
    throw new HttpError(409, "lot_unavailable", { lotId: "Esse terreno acabou de ser escolhido. Escolha outro." });
  }
  const { row, files } = await applicationSnapshot(env, ngoId);
  const application = await privateApplicationView(env, row!);
  const email = await notifyNgoApplicant(env, ngoId, value.name, current ? "resubmitted" : "submitted", writeToken ?? ngoId);
  return json({ application, files, ...(email ? { email } : {}) }, { status: current ? 200 : 201, headers: NO_STORE });
}
