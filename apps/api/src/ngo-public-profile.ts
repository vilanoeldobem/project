import type { OwnNgoPublicProfile } from "@vila/shared/accounts/contract";
import { validatePublicNgoProfile, type NgoPublicProfile } from "@vila/shared/accounts/validate";

import type { Env } from "./api";
import { sha256Hex } from "./crypto";
import { HttpError, json, NO_STORE, readJson } from "./http";
import { assertAccount, readSessionToken, requireUser } from "./session";

export function profileTableMissing(error: unknown): boolean {
  return error instanceof Error && /no such table: ngo_public_profiles\b/i.test(error.message);
}

export function parseProfile(content: string | null): NgoPublicProfile | null {
  if (content === null) return null;
  try {
    const raw: unknown = JSON.parse(content);
    if (!raw || typeof raw !== "object") return null;
    const { value, errors } = validatePublicNgoProfile(raw as Record<string, unknown>);
    return Object.keys(errors).length ? null : value;
  } catch {
    return null;
  }
}

function parseFieldList(text: string | null): unknown {
  try { return JSON.parse(text ?? "[]"); } catch { return []; }
}

interface OwnRow {
  ngoId: string;
  lotId: string;
  organizationName: string;
  revision: number | null;
  content: string | null;
  city: string | null;
  summary: string | null;
  description: string | null;
  tags: string | null;
  projects: string | null;
}

const PUBLISHED_OWNER = `n.applicant_id = ? AND n.status = 'published'
  AND EXISTS (SELECT 1 FROM lots l WHERE l.ngo_id = n.id AND l.state = 'published')`;

async function ownProfile(env: Env, accountId: string, ngoId?: string): Promise<OwnNgoPublicProfile> {
  const row = await env.DB!.prepare(
    `SELECT n.id AS ngoId, n.name AS organizationName, l.id AS lotId, p.revision, p.content,
            n.city, n.summary, n.description, n.tags, n.projects
       FROM ngos n JOIN lots l ON l.ngo_id = n.id AND l.state = 'published'
       LEFT JOIN ngo_public_profiles p ON p.ngo_id = n.id
      WHERE n.applicant_id = ? AND n.status = 'published' AND (? IS NULL OR n.id = ?)
      ORDER BY n.updated_at DESC, n.id, l.id LIMIT 1`,
  ).bind(accountId, ngoId ?? null, ngoId ?? null).first<OwnRow>();
  if (!row) throw new HttpError(404, "ngo_profile_unavailable");
  // The owner may reuse the submitted text, but the public contact fields start empty.
  const fields = parseProfile(row.content) ?? validatePublicNgoProfile({
    city: row.city, summary: row.summary, description: row.description,
    tags: parseFieldList(row.tags), projects: parseFieldList(row.projects),
  }).value;
  return { ngoId: row.ngoId, lotId: row.lotId, organizationName: row.organizationName, revision: row.revision ?? 0, fields };
}

export async function getOwnNgoProfile(request: Request, env: Env): Promise<Response> {
  const user = await requireUser(request, env);
  if (user.files_deleting) throw new HttpError(409, "account_deleting");
  const ngoId = new URL(request.url).searchParams.get("ngoId") ?? undefined;
  return json({ profile: await ownProfile(env, user.id, ngoId) }, { headers: NO_STORE });
}

export async function publishNgoProfile(request: Request, env: Env): Promise<Response> {
  const user = await requireUser(request, env);
  if (user.files_deleting) throw new HttpError(409, "account_deleting");
  const body = await readJson(request, 64_000);
  assertAccount(body, user);
  const { ngoId, revision } = body;
  if (typeof ngoId !== "string" || !Number.isSafeInteger(revision) || (revision as number) < 0)
    throw new HttpError(400, "invalid");
  const expected = await ownProfile(env, user.id, ngoId);
  if (revision !== expected.revision) throw new HttpError(409, "ngo_profile_changed");
  const { value, errors } = validatePublicNgoProfile(body);
  if (Object.keys(errors).length) throw new HttpError(400, "invalid", errors as Record<string, string>);

  // Verify ownership, the active session and the editor's revision in the statement that writes the public data.
  const result = await env.DB!.prepare(
    `INSERT INTO ngo_public_profiles (ngo_id, revision, content)
     SELECT n.id, ? + 1, ? FROM ngos n
      WHERE n.id = ? AND ${PUBLISHED_OWNER}
        AND COALESCE((SELECT p.revision FROM ngo_public_profiles p WHERE p.ngo_id = n.id), 0) = ?
        AND EXISTS (SELECT 1 FROM sessions s JOIN users u ON u.id = s.user_id
          WHERE u.id = n.applicant_id AND s.token_hash = ? AND s.expires_at > ?
            AND u.verified_at IS NOT NULL AND u.blocked = 0 AND u.files_deleting = 0)
     ON CONFLICT (ngo_id) DO UPDATE SET revision = excluded.revision, content = excluded.content
     RETURNING revision`,
  ).bind(revision, JSON.stringify(value), ngoId, user.id, revision, await sha256Hex(readSessionToken(request)!), new Date().toISOString())
    .first<{ revision: number }>();
  if (!result) throw new HttpError(409, "ngo_profile_changed");
  return json({ profile: { ...expected, revision: result.revision, fields: value } }, { headers: NO_STORE });
}
