/**
 * Full-body character skins (IMPL-0038): a six-segment articulated rig with up to three animated attachments.
 * Pure data only, shared by the game, the API and the dashboard. The client meshes it; the server validates it.
 */
import { countSkinFaces } from "./faces";

export { countSkinFaces } from "./faces";

export type SkinPart = "head" | "torso" | "legL" | "legR" | "armL" | "armR";
export type SkinVoxel = [number, number, number, string];
export type SkinVfx = "none" | "sparks" | "gold_sparks" | "snow" | "frost" | "stardust";
export type AttachmentAnimation = "float" | "spin" | "orbit" | "flap" | "wave" | "swing";
export type SkinAttachmentParent = "head" | "torso";

export interface SkinAttachment {
  id: string;
  /** Local to the attachment pivot. */
  voxels: SkinVoxel[];
  /** World units per voxel (0.05..0.3). */
  size: number;
  /** World units, in the same frame as the body. */
  pivot: [number, number, number];
  /** A cap/crown/hat follows the head nod; the default is the torso. */
  parent: SkinAttachmentParent;
  animation: AttachmentAnimation;
  /** Radians, default 0. */
  phase: number;
  mirror?: boolean;
}

export interface FullSkinRig {
  headY: number;
  hipY: number;
  shoulderY: number;
  legLX: number;
  legRX: number;
  armLX: number;
  armRX: number;
}

export interface FullSkinDefinition {
  version: 1;
  type: "full_character";
  slug: string;
  name: string;
  /** World units per body/head/torso/limb voxel. */
  size: number;
  parts: Record<SkinPart, SkinVoxel[]>;
  attachments: SkinAttachment[];
  rig: FullSkinRig;
  /** Colours drawn with the pulsing lights role. */
  emissive: string[];
  /** Colours drawn with the steady glow role. */
  glow: string[];
  vfx: SkinVfx;
}

export interface FullSkinRef {
  slug: string;
  hash: string;
}

export const FULL_SKIN_SLUG = /^[a-z0-9_]{3,40}$/;
export const FULL_SKIN_HASH = /^(?:native|[a-f0-9]{16})$/;
export const SKIN_PARTS: readonly SkinPart[] = ["head", "torso", "legL", "legR", "armL", "armR"];
export const FULL_SKIN_LIMITS = {
  voxels: 2200,
  faces: 500,
  surfaceCells: 900,
  attachments: 3,
  attachmentVoxels: 320,
  coord: 64,
  sizeMin: 0.05,
  sizeMax: 0.3,
} as const;

const HEX = /^#[0-9a-f]{6}$/i;
const VFX: Record<SkinVfx, true> = { none: true, sparks: true, gold_sparks: true, snow: true, frost: true, stardust: true };
const ANIMATIONS: Record<AttachmentAnimation, true> = { float: true, spin: true, orbit: true, flap: true, wave: true, swing: true };

const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const int = (value: unknown): value is number => Number.isSafeInteger(value);
const text = (value: unknown, max: number): value is string => typeof value === "string" && value.length > 0 && value.length <= max;

/** Dedupe by cell, last wins; rejects a malformed voxel or a coordinate outside the shared limit. */
function cleanVoxels(value: unknown, max: number): SkinVoxel[] | null {
  if (!Array.isArray(value) || value.length > max) return null;
  const cells = new Map<string, SkinVoxel>();
  for (const raw of value) {
    if (!Array.isArray(raw) || raw.length !== 4) return null;
    const [x, y, z, color] = raw;
    if (!int(x) || !int(y) || !int(z) || Math.abs(x) > FULL_SKIN_LIMITS.coord || Math.abs(y) > FULL_SKIN_LIMITS.coord || Math.abs(z) > FULL_SKIN_LIMITS.coord) return null;
    if (typeof color !== "string" || !HEX.test(color)) return null;
    cells.set(`${x},${y},${z}`, [x, y, z, color]);
  }
  return [...cells.values()];
}

function cleanAttachment(value: unknown): SkinAttachment | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const voxels = cleanVoxels(v.voxels, FULL_SKIN_LIMITS.attachmentVoxels);
  if (!voxels || voxels.length === 0) return null;
  if (!text(v.id, 24) || !finite(v.size) || v.size < FULL_SKIN_LIMITS.sizeMin || v.size > FULL_SKIN_LIMITS.sizeMax) return null;
  const pivot = v.pivot;
  if (!Array.isArray(pivot) || pivot.length !== 3 || !pivot.every((n) => finite(n) && Math.abs(n) <= 4)) return null;
  if (v.parent !== "head" && v.parent !== "torso") return null;
  if (typeof v.animation !== "string" || !Object.hasOwn(ANIMATIONS, v.animation)) return null;
  if (v.phase !== undefined && !finite(v.phase)) return null;
  if (v.mirror !== undefined && typeof v.mirror !== "boolean") return null;
  return {
    id: v.id,
    voxels,
    size: v.size,
    pivot: [pivot[0], pivot[1], pivot[2]] as [number, number, number],
    parent: v.parent,
    animation: v.animation as AttachmentAnimation,
    phase: (v.phase as number | undefined) ?? 0,
    ...(v.mirror === true ? { mirror: true } : {}),
  };
}

/** Surface cells per part/attachment, for authoring estimates; `parseFullSkin` enforces the exact greedy budget. */
export function estimateSkinFaces(def: Pick<FullSkinDefinition, "parts" | "attachments">): number {
  const surface = (voxels: SkinVoxel[]) => {
    const cells = new Set(voxels.map(([x, y, z]) => `${x},${y},${z}`));
    let faces = 0;
    for (const key of cells) {
      const [x, y, z] = key.split(",").map(Number) as [number, number, number];
      if (!cells.has(`${x + 1},${y},${z}`) || !cells.has(`${x - 1},${y},${z}`)
        || !cells.has(`${x},${y + 1},${z}`) || !cells.has(`${x},${y - 1},${z}`)
        || !cells.has(`${x},${y},${z + 1}`) || !cells.has(`${x},${y},${z - 1}`)) faces++;
    }
    return faces;
  };
  return SKIN_PARTS.reduce((n, part) => n + surface(def.parts[part]), 0)
    + def.attachments.reduce((n, a) => n + surface(a.voxels), 0);
}

/** Keeps a normalized definition, or null when any field is unusable. Never clamps a bad value silently. */
export function parseFullSkin(value: unknown): FullSkinDefinition | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (v.version !== 1 || v.type !== "full_character") return null;
  if (typeof v.slug !== "string" || !FULL_SKIN_SLUG.test(v.slug) || !text(v.name, 60)) return null;
  if (!finite(v.size) || v.size < FULL_SKIN_LIMITS.sizeMin || v.size > FULL_SKIN_LIMITS.sizeMax) return null;
  if (!v.parts || typeof v.parts !== "object" || Array.isArray(v.parts)) return null;
  const rawParts = v.parts as Record<string, unknown>;
  const parts = {} as Record<SkinPart, SkinVoxel[]>;
  let total = 0;
  for (const part of SKIN_PARTS) {
    const clean = cleanVoxels(rawParts[part], FULL_SKIN_LIMITS.voxels);
    if (!clean || clean.length === 0) return null;
    total += clean.length;
    parts[part] = clean;
  }
  if (total > FULL_SKIN_LIMITS.voxels) return null;
  if (!Array.isArray(v.attachments) || v.attachments.length > FULL_SKIN_LIMITS.attachments) return null;
  const attachments = v.attachments.map(cleanAttachment);
  if (attachments.some((a) => a === null)) return null;
  const cleanAttachments = attachments as SkinAttachment[];
  if (!v.rig || typeof v.rig !== "object") return null;
  const rawRig = v.rig as Record<string, unknown>;
  const rigFields: Array<keyof FullSkinRig> = ["headY", "hipY", "shoulderY", "legLX", "legRX", "armLX", "armRX"];
  const rig = {} as FullSkinRig;
  for (const field of rigFields) {
    const n = rawRig[field];
    if (!finite(n) || Math.abs(n) > 4) return null;
    rig[field] = n;
  }
  if (!Array.isArray(v.emissive) || !Array.isArray(v.glow)) return null;
  const colors = new Set([
    ...SKIN_PARTS.flatMap((part) => parts[part].map((voxel) => voxel[3].toLowerCase())),
    ...cleanAttachments.flatMap((a) => a.voxels.map((voxel) => voxel[3].toLowerCase())),
  ]);
  const role = (list: unknown) => Array.isArray(list) && list.every((c) => typeof c === "string" && colors.has(c.toLowerCase()))
    ? list.map((c) => (c as string).toUpperCase())
    : null;
  const emissive = role(v.emissive);
  const glow = role(v.glow);
  if (!emissive || !glow) return null;
  if (typeof v.vfx !== "string" || !Object.hasOwn(VFX, v.vfx)) return null;
  const def: FullSkinDefinition = {
    version: 1, type: "full_character", slug: v.slug, name: v.name, size: v.size,
    parts, attachments: cleanAttachments, rig, emissive, glow, vfx: v.vfx as SkinVfx,
  };
  return countSkinFaces(def) <= FULL_SKIN_LIMITS.faces ? def : null;
}
