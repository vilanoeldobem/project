/** Client for the HTTP API Worker (docs/reference/api.md). Public reads resolve to `null`; writes throw `ApiError`. */
import { ApiError } from "@vila/shared/accounts/errors";
import type { DonationTargetKind, DonationView, NgoPaymentMethod, TitleProgress } from "@vila/shared/donations/contract";
import type { FullSkinDefinition, SkinVfx } from "@vila/shared/game/full-skins";

import { SERVICES } from "./services";

export interface Indicator {
  key: string;
  /** User-facing label (pt-BR). */
  label: string;
  value: number | null;
  /** User-facing reason (pt-BR) when `value` is null. */
  note?: string;
}

export type LotState = "available" | "application_sent" | "under_review" | "published";

export interface LotInfo {
  id: string;
  state: LotState;
  /** Id of the published NGO on this lot (the id of its application); null otherwise, absent from an older API. */
  ngo_id?: string | null;
  ngo_name: string | null;
  ngo_summary: string | null;
  /** Path on the API of the public logo of a published NGO (IMPL-0017); absent from an older API. */
  ngo_logo?: string | null;
  /**
   * Level of the published NGO's building, 1 to 5 (IMPL-0032, PROPOSTA); null with the feature off or no published
   * NGO, absent from an older API. The scene reads it with `asNgoLevel`: anything else is drawn as level 1.
   */
  ngo_level?: number | null;
}

async function getJson<T>(path: string, credentials: RequestCredentials = "omit", cache?: RequestCache): Promise<T | null> {
  try {
    const res = await fetch(`${SERVICES.api}${path}`, { headers: { Accept: "application/json" }, credentials, cache });
    if (!res.ok || !res.headers.get("content-type")?.includes("json")) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/**
 * One write to the API (`credentials: "include"` attaches the session cookie, so a signed-in donor's Pix can
 * credit the Título). A failed or unanswered call becomes `ApiError`, whose `code` maps to pt-BR copy.
 */
async function postJson<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${SERVICES.api}${path}`, {
      method: "POST",
      credentials: "include",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "network");
  }
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string; fields?: Record<string, string> };
    throw new ApiError(res.status, data.error ?? "unknown", data.fields);
  }
  const parsed = (await res.json().catch(() => null)) as unknown;
  if (!parsed || typeof parsed !== "object") throw new ApiError(res.status, "bad_response");
  return parsed as T;
}

export const fetchIndicators = () => getJson<{ updatedAt: string; indicators: Indicator[] }>("/indicators");
export const fetchLots = (cache?: RequestCache) => getJson<{ lots: LotInfo[] }>("/lots", "omit", cache);

export type PlotState = "unavailable" | "available" | "occupied";

/** A residential plot as the API answers it (IMPL-0024, PROPOSTA): its state, never who holds it. */
export interface PlotInfo {
  id: string;
  state: PlotState;
}

/**
 * Residential plots (`GET /residential-plots`): `enabled` is false and every state "unavailable" while ownership
 * is off. Null when the API cannot be read or is older than the route.
 */
export const fetchResidentialPlots = () => getJson<{ enabled: boolean; plots: PlotInfo[] }>("/residential-plots");

/** One photo of a published NGO's public gallery (IMPL-0018, PROPOSTA): `url` is a path on the API. */
export interface GalleryPhoto {
  id: string;
  url: string;
  caption: string;
  position: number;
}

/**
 * The public gallery of a published NGO (`GET /ngos/:id`): empty while the API has photos off, null when the
 * profile cannot be read. The game reads it only for an administrator in moderation mode (IMPL-0021).
 */
export const fetchGallery = async (ngoId: string): Promise<GalleryPhoto[] | null> => {
  const profile = await getJson<{ ngo?: { photos?: GalleryPhoto[] } }>(`/ngos/${ngoId}`);
  return profile?.ngo ? (profile.ngo.photos ?? []) : null;
};

/**
 * A public image of a published NGO: its logo (`LotInfo.ngo_logo`) or a gallery photo (`GalleryPhoto.url`).
 * Fetched instead of pointed at by an `<img>`: the game's CSP lets images come only from the game itself,
 * `data:` and `blob:`, while the API is in `connect-src`.
 */
export async function fetchLogo(path: string): Promise<Blob | null> {
  try {
    const res = await fetch(`${SERVICES.api}${path}`);
    return res.ok && res.headers.get("content-type")?.startsWith("image/") ? await res.blob() : null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ donations (IMPL-0023, PROPOSTA) */

export interface DonationConfig {
  global: {
    enabled: boolean;
    recipientName: string | null;
    ngoPercentBps: number;
    fixedFeeCents: number;
    minAmountCents: number;
  };
}

export type Donation = DonationView;

export interface NgoDonationInfo {
  ngoId: string;
  name: string;
  method: NgoPaymentMethod;
  enabled: boolean;
  ngoPercentBps: number;
  fixedFeeCents: number;
  minAmountCents: number;
  confirmedDonations: number;
  confirmedAmountCents: number;
}

export interface MyTitle {
  title: TitleProgress;
  donations: Array<Pick<Donation, "id" | "targetKind" | "recipientName" | "amountCents" | "status" | "titleCredited"> & { createdAt: string }>;
}

export const fetchGlobalDonationConfig = (cache?: RequestCache) => getJson<DonationConfig>("/donations/config", "omit", cache);
export const fetchNgoDonationInfo = (ngoId: string, cache?: RequestCache) => getJson<NgoDonationInfo>(`/ngos/${encodeURIComponent(ngoId)}/donation-info`, "omit", cache);
/** `idempotencyKey`: one UUID per donation request; a retry of the same request sends the same key (IMPL-0028). */
export const createPixDonation = (body: {
  accountId: string;
  idempotencyKey: string;
  targetKind: DonationTargetKind;
  ngoId?: string;
  amountCents: number;
  expectedTerms: { recipientName: string; ngoPercentBps: number; fixedFeeCents: number };
}) =>
  postJson<{ donation: Donation }>("/donations/pix", body);
export const fetchDonationStatus = (id: string, refresh = false) => getJson<{ donation: Donation }>(`/donations/${encodeURIComponent(id)}${refresh ? "?refresh=1" : ""}`, "include");
export const simulatePixDonation = (id: string) => postJson<{ donation: Donation }>(`/donations/${encodeURIComponent(id)}/simulate`, {});
export const recordDonationRedirect = (ngoId: string) => postJson<{ url: string; tracked: boolean; titleCredit: "none" }>("/donations/redirect", { ngoId });
export const fetchMyTitle = () => getJson<MyTitle>("/donations/my-title", "include");

/* --------------------------------------------------------------- full-body skins (IMPL-0038) */

export interface SkinSummary {
  id: string;
  slug: string;
  name: string;
  description: string;
  priceCents: number;
  isPaid: boolean;
  tier: "mythic";
  vfxPreset: SkinVfx;
  assetHash: string | null;
  builtin: boolean;
}

export interface SkinPurchase {
  id: string;
  skinId: string;
  slug: string;
  name: string;
  amountCents: number;
  status: "creating" | "pending" | "unknown" | "failed" | "paid" | "refunded" | "under_dispute" | "expired" | "cancelled";
  brCode: string | null;
  brCodeBase64: string | null;
  expiresAt: string | null;
  paidAt: string | null;
  devMode: boolean;
  createdAt: string;
}

export const fetchSkins = () => getJson<{ skins: SkinSummary[] }>("/skins");
export const fetchSkinAsset = (slug: string, hash: string) =>
  getJson<FullSkinDefinition>(`/skins/${encodeURIComponent(slug)}/asset?v=${encodeURIComponent(hash)}`);
export const fetchMySkins = () => getJson<{ owned: string[] }>("/me/skins", "include");
export const createSkinPurchase = (slug: string, body: { accountId: string; idempotencyKey: string }) =>
  postJson<{ purchase: SkinPurchase }>(`/me/skins/${encodeURIComponent(slug)}/purchase`, body);
export const fetchSkinPurchase = (id: string, refresh = false) =>
  getJson<{ purchase: SkinPurchase }>(`/me/skins/purchases/${encodeURIComponent(id)}${refresh ? "?refresh=1" : ""}`, "include");
export const simulateSkinPurchase = (id: string) => postJson<{ purchase: SkinPurchase }>(`/me/skins/purchases/${encodeURIComponent(id)}/simulate`, {});
