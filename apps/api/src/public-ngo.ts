/** PROPOSTA: published NGO content for a village house (D09, P03/P04, DEC-028/037). No application-only fields. */
import { NGO_TAGS, type NgoProject } from "@vila/shared/accounts/validate";

import { publicPhotos } from "./ngo-photos";
import { parseProfile, profileTableMissing } from "./ngo-public-profile";
import { HttpError, json, NO_STORE } from "./http";
import { estimatedPeople } from "./impact";
import type { Env } from "./api";

interface PublicNgoRow {
  id: string;
  name: string;
  summary: string | null;
  description: string | null;
  tags: string | null;
  projects: string | null;
  lotId: string;
  profileRevision: number | null;
  profileContent: string | null;
  people_per_100_brl?: number | null;
}

/** Older rows may have no JSON; malformed or non-array data must never become a public object. */
function arrayOf(raw: string | null): unknown[] {
  try {
    const value: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export async function publicNgo(env: Env, id: string): Promise<Response> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new HttpError(404, "not_found");
  if (!env.DB) throw new HttpError(503, "db_unavailable");
  // The published lot is the actual public association; requested_lot_id only records the application.
  const query = (profiles: boolean) => env.DB!.prepare(
    `SELECT n.*, l.id AS lotId,
            ${profiles ? "p.revision" : "NULL"} AS profileRevision,
            ${profiles ? "p.content" : "NULL"} AS profileContent
       FROM ngos n JOIN lots l ON l.ngo_id = n.id
       ${profiles ? "LEFT JOIN ngo_public_profiles p ON p.ngo_id = n.id" : ""}
      WHERE n.id = ? AND n.status = 'published' AND l.state = 'published'
      ORDER BY l.id LIMIT 1`
  ).bind(id).first<PublicNgoRow>();
  const row = await query(true).catch(error => {
    if (profileTableMissing(error)) return query(false);
    throw error;
  });
  if (!row) throw new HttpError(404, "not_found");

  const legacy = row.profileRevision === null;
  const profile = parseProfile(row.profileContent);
  const tags = arrayOf(legacy ? row.tags : null).filter((tag): tag is string => typeof tag === "string" && Object.hasOwn(NGO_TAGS, tag));
  const projects = arrayOf(legacy ? row.projects : null)
    .filter((value): value is NgoProject => Boolean(value) && typeof value === "object" &&
      typeof (value as NgoProject).title === "string" && typeof (value as NgoProject).description === "string")
    .map(({ title, description }) => ({ title, description }));
  const impact = typeof row.people_per_100_brl === "number"
    ? { peoplePer100Brl: row.people_per_100_brl, estimatedPeople: await estimatedPeople(env.DB, id) }
    : null;

  return json({ ngo: {
    id: row.id, name: row.name, summary: (legacy ? row.summary : profile?.summary) ?? null,
    description: (legacy ? row.description : profile?.description) ?? null,
    tags: profile?.tags ?? tags, projects: profile?.projects ?? projects, lotId: row.lotId, photos: await publicPhotos(env, id),
    ...(!legacy && !profile ? { profilePending: true } : {}),
    ...(profile ? { city: profile.city, website: profile.website || null, contactEmail: profile.contactEmail || null } : {}),
    ...(profile?.socialLinks && Object.keys(profile.socialLinks).length ? { socialLinks: profile.socialLinks } : {}),
    ...(impact ? { impact } : {}),
  } }, { headers: NO_STORE });
}
