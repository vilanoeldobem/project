/**
 * Admin review of NGO applications (DEC-037, DEC-028; IMPL-0011). Only accounts with role `admin` (the first
 * one set by hand in D1, see docs/guides/deploy.md; the others from the dashboard, IMPL-0021) reach these routes. Every decision writes `audit_events` with the
 * admin's id (never an e-mail) and no personal data; the message to the applicant lives on the application.
 *
 *   GET  /admin/applications?status=…&before=… → {applications, next}
 *   GET  /admin/lots                         → {lots} with their current application
 *   GET  /admin/applications/:id             → {application, applicant: {nickname}, history, files}
 *   POST /admin/applications/:id/decision {action, revision, note?, checks?} → {application}
 *
 * Actions: start_review, approve, request_changes (note required), reject (note required). `revision` is the
 * version the admin was looking at: if the applicant resubmitted or changed a file meanwhile, the decision is
 * refused (409 stale_revision) instead of applying to content nobody reviewed. `start_review` is the exception:
 * it decides nothing about the content, it only starts the review — and locks the files (IMPL-0017) — so it
 * applies to whatever revision is current; an applicant cannot keep it away by changing files. Approving also requires the three DEC-015
 * checks (`checks: {activeCnpj, oneYear, fundsConfirmable}`, all true), recorded in the audit detail.
 *
 * No decision applies to a published NGO. Taking one out of the village is the withdrawal (IMPL-0020, PROPOSTA;
 * ngo-withdrawal.ts); lists and details here show its effective status `withdrawn`.
 */
import type { AdminLot, ApplicationPage, ApplicationSummary } from "@vila/shared/accounts/contract";
import { validatePublicNgoProfile } from "@vila/shared/accounts/validate";
import { validateExternalDonationUrl } from "@vila/shared/donations/contract";

import { newId } from "./crypto";
import { provisionApprovedNgoPayment, readNgoPayment } from "./donations";
import { socialContractBucket } from "./files";
import { HttpError, json, NO_STORE, readJson } from "./http";
import { notifyNgoApplicant } from "./mail";
import { APPLICATION_QUERY, applicationSnapshot, applicationView, privateApplicationView, PUBLICATION_PAUSED, type NgoRow } from "./ngo";
import { requireAdmin, STILL_ADMIN } from "./session";
import type { Env } from "./api";

type Action = "start_review" | "approve" | "request_changes" | "reject";

/** Allowed transitions: from-states → [ngo state, lot state]. */
const RULES: Record<Action, { from: string[]; to: string; lot: string | null }> = {
  start_review: { from: ["submitted"], to: "under_review", lot: "under_review" },
  approve: { from: ["submitted", "under_review"], to: "published", lot: "published" },
  request_changes: { from: ["submitted", "under_review"], to: "changes_requested", lot: "application_sent" },
  reject: { from: ["submitted", "under_review", "changes_requested"], to: "rejected", lot: null },
};

const STATUSES = ["submitted", "under_review", "changes_requested", "published", "unpublished", "rejected", "withdrawn"];
const PAGE_SIZE = 200;

function hasSelfApprovalGrant(env: Env, row: NgoRow, adminId: string): boolean {
  return row.applicant_id === adminId && RULES.approve.from.includes(row.status)
    && env.NGO_SELF_APPROVAL_GRANT === `${row.id}:${adminId}:${row.revision}`;
}

export async function listApplications(request: Request, env: Env): Promise<Response> {
  await requireAdmin(request, env);
  const query = new URL(request.url).searchParams;
  const status = query.get("status");
  const before = query.get("before");
  const cursor = before?.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)\|(.+)$/);
  if (before !== null && (!cursor || Number.isNaN(Date.parse(cursor[1])))) throw new HttpError(400, "bad_before");
  // The stored status of a withdrawn NGO stays 'published' (IMPL-0020): lists show and filter the effective one.
  const effectiveStatus = `CASE WHEN w.ngo_id IS NOT NULL THEN 'withdrawn' WHEN (${PUBLICATION_PAUSED}) THEN 'unpublished' ELSE n.status END`;
  const filtered = status !== null && STATUSES.includes(status);
  const where = filtered ? `${effectiveStatus} = ?` : `(n.applicant_id IS NOT NULL OR (${effectiveStatus}) != 'published')`;
  const params = filtered ? [status] : [];
  if (cursor) params.push(cursor[1], cursor[2]);
  const { results } = await env.DB!.prepare(
    `SELECT n.id, n.name, n.city, ${effectiveStatus} AS status, n.revision, n.requested_lot_id AS lotId, n.created_at AS createdAt, n.updated_at AS updatedAt
       FROM ngos n LEFT JOIN ngo_withdrawals w ON w.ngo_id = n.id WHERE ${where}
       ${cursor ? "AND (n.updated_at, n.id) < (?, ?)" : ""}
       ORDER BY n.updated_at DESC, n.id DESC LIMIT ?`
  ).bind(...params, PAGE_SIZE + 1).all<ApplicationSummary>();
  const applications = results.slice(0, PAGE_SIZE);
  const last = applications.at(-1);
  const next = results.length > PAGE_SIZE && last ? `${last.updatedAt}|${last.id}` : null;
  return json({ applications, next } satisfies ApplicationPage, { headers: NO_STORE });
}

/** Read the current assignment from the lot itself, regardless of when its application was updated. */
export async function listAdminLots(request: Request, env: Env): Promise<Response> {
  await requireAdmin(request, env);
  const { results } = await env.DB!.prepare(
    `SELECT l.id,
            CASE WHEN n.status = 'published' AND l.state = 'under_review' THEN 'reserved' ELSE l.state END AS state,
            n.name AS ngo_name,
            CASE WHEN n.applicant_id IS NOT NULL OR n.status != 'published' OR (${PUBLICATION_PAUSED}) THEN n.id END AS applicationId,
            CASE WHEN (${PUBLICATION_PAUSED}) THEN 'unpublished'
                 WHEN n.applicant_id IS NOT NULL OR n.status != 'published' THEN n.status END AS applicationStatus
       FROM lots l LEFT JOIN ngos n ON n.id = l.ngo_id AND l.state != 'available' AND n.status != 'rejected'
            AND NOT EXISTS (SELECT 1 FROM ngo_withdrawals w WHERE w.ngo_id = n.id)
      ORDER BY l.street, l.slot`
  ).all<AdminLot>();
  return json({ lots: results }, { headers: NO_STORE });
}

export async function getApplicationAdmin(request: Request, env: Env, id: string): Promise<Response> {
  const admin = await requireAdmin(request, env);
  const db = env.DB!;
  const { row, files } = await applicationSnapshot(env, id);
  if (!row) throw new HttpError(404, "not_found");
  const owner = row.applicant_id ? await db.prepare("SELECT nickname, files_deleting FROM users WHERE id = ?").bind(row.applicant_id).first<{ nickname: string; files_deleting: number }>() : null;
  const applicant = owner ? { nickname: owner.nickname, deletionPending: Boolean(owner.files_deleting) } : null;
  const { results } = await db
    .prepare(
      `SELECT a.at, a.action, a.detail, u.nickname AS actor FROM audit_events a LEFT JOIN users u ON u.id = a.actor
        WHERE a.subject = ? ORDER BY a.at, a.rowid`
    )
    .bind(`ngo:${id}`)
    .all();
  return json({
    application: await privateApplicationView(env, row), applicant, history: results, files,
    ...(row.applicant_id === admin.id ? { ownApplication: true } : {}),
    ...(hasSelfApprovalGrant(env, row, admin.id) ? { selfApprovalAllowed: true } : {}),
    ...(socialContractBucket(env) ? { socialContractUploads: true } : {}),
  }, { headers: NO_STORE });
}

export async function decide(request: Request, env: Env, id: string): Promise<Response> {
  const admin = await requireAdmin(request, env);
  const body = await readJson(request);
  const action = body.action as Action;
  if (typeof action !== "string" || !Object.hasOwn(RULES, action)) throw new HttpError(400, "bad_action");
  const rule = RULES[action];
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 1000) : "";
  if ((action === "request_changes" || action === "reject") && note.length < 10)
    throw new HttpError(400, "note_required", { note: "Explique o motivo para a organização (mínimo de 10 caracteres)." });
  const revision = body.revision;
  if (typeof revision !== "number" || !Number.isInteger(revision)) throw new HttpError(400, "revision_required");
  const raw = (body.checks ?? {}) as Record<string, unknown>;
  const checks = { activeCnpj: raw.activeCnpj === true, oneYear: raw.oneYear === true, fundsConfirmable: raw.fundsConfirmable === true };
  if (action === "approve" && !(checks.activeCnpj && checks.oneYear && checks.fundsConfirmable)) throw new HttpError(400, "checks_required");
  const db = env.DB!;
  // Read through the withdrawal ledger like the answer below: a database without migration 0009 is refused here
  // (503 schema_outdated), before anything is written.
  const row = await db.prepare(`SELECT n.*, COALESCE(u.files_deleting,0) AS files_deleting FROM ngos n
    LEFT JOIN ngo_withdrawals w ON w.ngo_id=n.id LEFT JOIN users u ON u.id=n.applicant_id WHERE n.id=?`).bind(id).first<NgoRow & { files_deleting: number }>();
  if (!row) throw new HttpError(404, "not_found");
  // Rejection only releases the reserved lot; it cannot republish evidence or cancel partial erasure.
  if (row.files_deleting && action !== "reject") throw new HttpError(409, "account_deleting");
  if (action !== "start_review" && row.revision !== revision) throw new HttpError(409, "stale_revision");
  if (!rule.from.includes(row.status)) throw new HttpError(409, "bad_transition");
  const selfApproval = action === "approve" && hasSelfApprovalGrant(env, row, admin.id);
  if (row.applicant_id === admin.id && !selfApproval) throw new HttpError(403, "self_review");

  const publishPresentation = action === "approve" && row.publish_presentation_on_approval === 1;
  let presentation: string | null = null;
  let approvedLink: string | null = null;
  if (publishPresentation) {
    const { city, summary, description, tags, projects, socialLinks } = applicationView(row);
    const profile = validatePublicNgoProfile({ city, summary, description, tags, projects, socialLinks });
    if (Object.keys(profile.errors).length) throw new HttpError(409, "public_presentation_invalid");
    presentation = JSON.stringify(profile.value);
    const payment = await readNgoPayment(env, id);
    if (payment?.method === "external_link") {
      const { url } = validateExternalDonationUrl(payment.donationUrl);
      if (!url || raw.externalDonationUrl !== url) throw new HttpError(400, "donation_link_unchecked");
      approvedLink = url;
    }
  }

  const now = new Date().toISOString(), token = newId();
  const lot = row.requested_lot_id;
  // The lot and audit writes happen only if this request's status change went through (same transaction):
  // a concurrent decision that loses the race writes nothing.
  const MINE = "EXISTS (SELECT 1 FROM ngos WHERE id = ? AND file_write_token = ?)";
  const linkGuard = approvedLink ? "AND EXISTS (SELECT 1 FROM ngo_payment_configs c WHERE c.ngo_id = ngos.id AND c.payment_method = 'external_link' AND c.donation_url = ?)" : "";
  const statements = [
    db.prepare(`UPDATE ngos SET status = ?, review_note = ?, updated_at = ?, file_write_token = ? WHERE id = ? AND status = ? AND revision = ?
      AND (? = 'reject' OR NOT EXISTS (SELECT 1 FROM users u WHERE u.id = ngos.applicant_id AND u.files_deleting = 1))
      AND (? = 0 OR (applicant_id = ? AND ${STILL_ADMIN})) ${linkGuard}`).bind(
      rule.to, action === "request_changes" || action === "reject" ? note : row.review_note, now, token, id, row.status, row.revision, action,
      Number(selfApproval), admin.id, admin.id,
      ...(approvedLink ? [approvedLink] : []),
    ),
    rule.lot
      ? db.prepare(`UPDATE lots SET state = ?, ngo_id = ? WHERE id = ? AND ngo_id = ? AND ${MINE}`).bind(rule.lot, id, lot, id, id, token)
      : db.prepare(`UPDATE lots SET state = 'available', ngo_id = NULL WHERE id = ? AND ngo_id = ? AND ${MINE}`).bind(lot, id, id, token),
    db.prepare(`INSERT INTO audit_events (id, actor, action, subject, detail) SELECT ?, ?, ?, ?, ? WHERE ${MINE}`).bind(
      newId(), admin.id, `ngo.${action}`, `ngo:${id}`, JSON.stringify({ from: row.status, to: rule.to, lot, revision: row.revision, hasNote: Boolean(note), ...(action === "approve" ? { checks: { ...checks, ...(approvedLink ? { externalDonationLinkVerified: true } : {}) } } : {}), ...(selfApproval ? { selfApprovalAuthorized: true } : {}) }), id, token
    ),
  ];
  if (presentation) statements.push(db.prepare(
    `INSERT INTO ngo_public_profiles (ngo_id, revision, content) SELECT ?, 1, ? WHERE ${MINE}
     ON CONFLICT(ngo_id) DO UPDATE SET revision = excluded.revision, content = excluded.content WHERE ngo_public_profiles.revision = 0`
  ).bind(id, presentation, id, token));
  if (approvedLink) statements.push(db.prepare(
    `UPDATE ngo_payment_configs SET link_validated = 1, updated_at = ?, updated_by = ? WHERE ngo_id = ? AND ${MINE}`
  ).bind(now, admin.id, id, id, token));
  const [updated] = await db.batch(statements);
  if (!updated.meta.changes) {
    const latest = await db.prepare(`SELECT n.revision,COALESCE(u.files_deleting,0) AS files_deleting FROM ngos n
      LEFT JOIN users u ON u.id=n.applicant_id WHERE n.id=?`).bind(id).first<{ revision: number; files_deleting: number }>();
    if (latest?.files_deleting && action !== "reject") throw new HttpError(409, "account_deleting");
    throw new HttpError(409, approvedLink || (latest && latest.revision !== row.revision) ? "stale_revision" : "bad_transition");
  }
  const after = await db.prepare(`${APPLICATION_QUERY} WHERE n.id = ?`).bind(id).first<NgoRow>();
  const [email, payment] = await Promise.all([
    action === "start_review" ? undefined : notifyNgoApplicant(env, id, row.name, action, token),
    action === "approve" ? provisionApprovedNgoPayment(env, row, admin.id) : undefined,
  ]);
  return json({ application: applicationView(after!), ...(email ? { email } : {}), ...(payment ? { payment } : {}) }, { headers: NO_STORE });
}
