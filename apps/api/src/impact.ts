/**
 * Count only confirmed accounts. Older schemas without accounts can still serve /indicators.
 */
export async function registeredUsers(db: D1Database): Promise<number | null> {
  try {
    const row = await db.prepare("SELECT COUNT(*) AS count FROM users WHERE verified_at IS NOT NULL").first<{ count: number }>();
    return row?.count ?? 0;
  } catch (error) {
    if (error instanceof Error && /no such (?:table: users|column: verified_at)\b/i.test(error.message)) return null;
    throw error;
  }
}

/**
 * Apply each approved NGO's rate to its confirmed, non-sandbox donations in reais.
 * Global donations have no NGO attribution. Round only after summing the estimates.
 */
export async function estimatedPeople(db: D1Database, ngoId?: string): Promise<number | null> {
  const query = `SELECT COUNT(*) AS rated, SUM((n.people_per_100_brl / 10000.0) * COALESCE((
      SELECT SUM(d.amount_cents) FROM donations d
       WHERE d.ngo_id = n.id AND d.target_kind = 'ngo' AND d.status = 'paid' AND d.dev_mode = 0
    ), 0)) AS estimate
    FROM ngos n WHERE n.status = 'published' AND n.people_per_100_brl IS NOT NULL${ngoId ? " AND n.id = ?" : ""}`;
  try {
    const statement = db.prepare(query);
    const row = await (ngoId ? statement.bind(ngoId) : statement).first<{ rated: number; estimate: number | null }>();
    if (!row?.rated || row.estimate === null) return null;
    const estimate = Math.round(row.estimate);
    return Number.isSafeInteger(estimate) ? estimate : null;
  } catch (error) {
    if (error instanceof Error && /no such (?:table: donations|column: n\.people_per_100_brl)\b/i.test(error.message)) return null;
    throw error;
  }
}
