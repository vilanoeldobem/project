/**
 * Full-body skin catalogue (IMPL-0040): native definitions, admin/API metadata, custom R2 assets and the
 * signed-in account's paid entitlements. Rendering never throws: an unloaded or invalid asset falls back to the
 * ordinary avatar.
 */
import { create } from "zustand";

import { FULL_SKIN_LIMITS, NATIVE_FULL_SKINS, nativeFullSkin, parseFullSkin, type FullSkinDefinition, type FullSkinRef } from "@vila/shared/game/full-skins";

import { fetchMySkins, fetchSkinAsset, fetchSkins, type SkinSummary } from "../lib/api";
import { measure } from "../scene/gen/budget";
import { useVila } from "./store";

type Status = "off" | "loading" | "ready" | "error";
type Entitlements = "unknown" | "ready";

interface SkinsState {
  status: Status;
  catalog: SkinSummary[];
  definitions: Record<string, FullSkinDefinition>;
  owned: Set<string>;
  /** "ready" only after an answer from the entitlements endpoint; "unknown" never counts as ownership. */
  entitlements: Entitlements;
  load: () => Promise<void>;
  refreshEntitlements: (userId: string | null) => Promise<void>;
  loadDefinition: (slug: string, hash: string) => Promise<FullSkinDefinition | null>;
  refOf: (slug: string) => FullSkinRef | null;
  definitionOf: (slug: string) => FullSkinDefinition | null;
  definitionFor: (ref: FullSkinRef) => FullSkinDefinition | null;
  fullSkinRef: () => FullSkinRef | null;
  sanitizeFullSkin: (userId: string | null) => void;
}

const key = (slug: string, hash: string) => `${slug}:${hash}`;
const pending = new Map<string, Promise<FullSkinDefinition | null>>();

/** Exact greedy-mesh budget; the shared parser already stopped grossly oversized assets. */
function fitsBudget(def: FullSkinDefinition): boolean {
  const faces = Object.values(def.parts).reduce((n, part) => n + measure(part).faces, 0)
    + def.attachments.reduce((n, a) => n + measure(a.voxels).faces, 0);
  return faces <= FULL_SKIN_LIMITS.faces;
}

export const useSkins = create<SkinsState>((set, get) => ({
  status: "off",
  catalog: [],
  definitions: Object.fromEntries(NATIVE_FULL_SKINS.map((skin) => [key(skin.slug, "native"), skin])),
  owned: new Set(),
  entitlements: "unknown",

  load: async () => {
    if (get().status === "loading" || get().status === "ready") return;
    set({ status: "loading" });
    const answer = await fetchSkins();
    if (!answer) {
      // The native catalogue is code; remote native skins still resolve without the API.
      set({ status: "error" });
      get().sanitizeFullSkin(null);
      return;
    }
    const catalog = answer.skins;
    const definitions = { ...get().definitions };
    for (const summary of catalog) {
      const native = nativeFullSkin(summary.slug);
      if (native) definitions[key(summary.slug, "native")] = native;
    }
    set({ status: "ready", catalog, definitions });
    const saved = useVila.getState().fullSkinId;
    const ref = saved ? get().refOf(saved) : null;
    if (ref && ref.hash !== "native") await get().loadDefinition(ref.slug, ref.hash);
  },

  loadDefinition: async (slug, hash) => {
    const at = key(slug, hash);
    const known = get().definitions[at];
    if (known) return known;
    const native = hash === "native" ? nativeFullSkin(slug) : null;
    if (native) {
      set({ definitions: { ...get().definitions, [at]: native } });
      return native;
    }
    const waiting = pending.get(at);
    if (waiting) return waiting;
    const task = (async () => {
      const raw = await fetchSkinAsset(slug, hash);
      const parsed = raw ? parseFullSkin(raw) : null;
      if (!parsed || !fitsBudget(parsed)) return null;
      const summary = get().catalog.find((s) => s.slug === slug);
      if (summary) {
        parsed.name = summary.name;
        parsed.vfx = summary.vfxPreset;
      }
      set({ definitions: { ...get().definitions, [at]: parsed } });
      return parsed;
    })();
    pending.set(at, task);
    try {
      return await task;
    } finally {
      pending.delete(at);
    }
  },

  refOf: (slug) => {
    if (nativeFullSkin(slug)) return { slug, hash: "native" };
    const summary = get().catalog.find((s) => s.slug === slug);
    return summary?.assetHash ? { slug, hash: summary.assetHash } : null;
  },

  definitionOf: (slug) => {
    const ref = get().refOf(slug);
    return ref ? get().definitionFor(ref) : nativeFullSkin(slug);
  },

  definitionFor: (ref) => get().definitions[key(ref.slug, ref.hash)] ?? null,

  fullSkinRef: () => {
    const id = useVila.getState().fullSkinId;
    return id ? get().refOf(id) : null;
  },

  refreshEntitlements: async (userId) => {
    if (!userId) {
      set({ owned: new Set(), entitlements: "ready" });
      get().sanitizeFullSkin(null);
      return;
    }
    const answer = await fetchMySkins();
    if (!answer) {
      // Unknown ownership is not ownership: a paid selection is dropped, native and free skins stay.
      set({ owned: new Set(), entitlements: "unknown" });
      get().sanitizeFullSkin(userId);
      return;
    }
    set({ owned: new Set(answer.owned), entitlements: "ready" });
    get().sanitizeFullSkin(userId);
  },

  sanitizeFullSkin: (userId) => {
    const id = useVila.getState().fullSkinId;
    if (!id) return;
    const status = get().status;
    // The catalogue has not answered yet; `load` sanitizes again if it fails.
    if (status === "off" || status === "loading") return;
    const unknown = get().entitlements === "unknown";
    // Native geometry is code: it survives an unavailable catalogue and an unverified refresh.
    if (nativeFullSkin(id)) {
      if (unknown) return;
      if (status === "error") {
        if (get().owned.has(id)) return;
        useVila.getState().setFullSkin(null);
        return;
      }
    } else if (status === "error") {
      // A custom skin cannot be resolved without the catalogue that failed.
      useVila.getState().setFullSkin(null);
      return;
    }
    const summary = get().catalog.find((s) => s.slug === id);
    if (!summary || (summary.isPaid && (unknown || !userId || !get().owned.has(id)))) useVila.getState().setFullSkin(null);
  },
}));
