/**
 * MagicaVoxel `.vox` reader and auto-rig for admin-uploaded full-body skins (IMPL-0040).
 * Supports one model per file (the common character file); multi-model animation scenes are refused.
 */
import { DEFAULT_VOX_PALETTE } from "./full-skins/vox-palette";
import { dedupe, type V } from "./full-skins/build";
import type { FullSkinDefinition, SkinPart } from "./full-skins/types";

export interface VoxModel {
  size: [number, number, number];
  voxels: Array<{ x: number; y: number; z: number; color: string }>;
}

export class VoxError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

const u32 = (bytes: Uint8Array, at: number): number =>
  bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24);
const ascii = (bytes: Uint8Array, at: number): string => String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);

/** Reads one model and its palette; refuses a PACK with more than one model or more than 100 000 voxels. */
export function parseVox(bytes: Uint8Array): VoxModel {
  if (bytes.length < 8 || ascii(bytes, 0) !== "VOX ") throw new VoxError("vox_invalid");
  let size: [number, number, number] | null = null;
  let voxels: Array<{ x: number; y: number; z: number; colorIndex: number }> | null = null;
  let palette: readonly string[] | null = null;
  let models = 0;

  const scan = (start: number, end: number) => {
    let at = start;
    while (at + 12 <= end) {
      const id = ascii(bytes, at);
      const contentSize = u32(bytes, at + 4);
      const childrenSize = u32(bytes, at + 8);
      const content = at + 12;
      const next = content + contentSize + childrenSize;
      if (contentSize < 0 || next < content || next > end) throw new VoxError("vox_invalid");
      if (id === "MAIN") {
        scan(content, Math.min(end, content + childrenSize));
      } else if (id === "PACK") {
        if (contentSize < 4 || u32(bytes, content) > 1) throw new VoxError("vox_multi_model_unsupported");
      } else if (id === "SIZE") {
        if (contentSize < 12) throw new VoxError("vox_invalid");
        const x = u32(bytes, content), y = u32(bytes, content + 4), z = u32(bytes, content + 8);
        if (x <= 0 || y <= 0 || z <= 0 || x > 256 || y > 256 || z > 256) throw new VoxError("vox_invalid");
        models++;
        if (models > 1) throw new VoxError("vox_multi_model_unsupported");
        size = [x, y, z];
      } else if (id === "XYZI") {
        if (contentSize < 4) throw new VoxError("vox_invalid");
        const n = u32(bytes, content);
        if (n > 100_000 || contentSize < 4 + n * 4) throw new VoxError("vox_too_many_voxels");
        if (voxels) throw new VoxError("vox_multi_model_unsupported");
        voxels = [];
        for (let i = 0; i < n; i++) {
          const p = content + 4 + i * 4;
          voxels.push({ x: bytes[p], y: bytes[p + 1], z: bytes[p + 2], colorIndex: bytes[p + 3] });
        }
      } else if (id === "RGBA") {
        if (contentSize < 1024) throw new VoxError("vox_invalid");
        const list: string[] = [];
        for (let i = 0; i < 256; i++) {
          const p = content + i * 4;
          list.push(`#${bytes[p].toString(16).padStart(2, "0")}${bytes[p + 1].toString(16).padStart(2, "0")}${bytes[p + 2].toString(16).padStart(2, "0")}`.toUpperCase());
        }
        palette = list;
      }
      at = next;
    }
  };

  scan(8, bytes.length);
  const finalSize = size as [number, number, number] | null;
  const finalVoxels = voxels as Array<{ x: number; y: number; z: number; colorIndex: number }> | null;
  if (!finalSize || !finalVoxels) throw new VoxError("vox_invalid");
  const colors: readonly string[] = (palette as readonly string[] | null) ?? DEFAULT_VOX_PALETTE;
  const out: VoxModel = { size: finalSize, voxels: [] };
  for (const v of finalVoxels) {
    if (v.x >= finalSize[0] || v.y >= finalSize[1] || v.z >= finalSize[2]) throw new VoxError("vox_invalid");
    out.voxels.push({ x: v.x, y: v.y, z: v.z, color: colors[Math.max(0, v.colorIndex - 1)] ?? colors[0] });
  }
  return out;
}

const mean = (values: number[]) => Math.round(values.reduce((a, b) => a + b, 0) / values.length);

/** Splits a one-model `.vox` into head/torso/two arms/two legs and builds a valid definition skeleton. */
export function autoRigVox(model: VoxModel, slug: string, name: string): FullSkinDefinition {
  if (model.voxels.length === 0) throw new VoxError("skin_parts_missing");
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const v of model.voxels) {
    minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
    minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
    minZ = Math.min(minZ, v.z); maxZ = Math.max(maxZ, v.z);
  }
  const height = maxY - minY + 1;
  if (height > 54) throw new VoxError("skin_too_tall");
  const size = Math.min(0.3, Math.max(0.05, 2.7 / height));
  const cx = Math.round((minX + maxX) / 2), cz = Math.round((minZ + maxZ) / 2);
  const width = maxX - minX + 1;
  const hipRow = Math.round(height / 3), headRow = Math.round((height * 2) / 3);
  const buckets: Record<SkinPart, Array<{ x: number; y: number; z: number; color: string }>> = { head: [], torso: [], legL: [], legR: [], armL: [], armR: [] };
  for (const v of model.voxels) {
    const x = v.x - cx, y = v.y - minY, z = v.z - cz;
    if (y >= headRow) buckets.head.push({ x, y: y - headRow, z, color: v.color });
    else if (y >= hipRow && Math.abs(x) > width * 0.28) (x < 0 ? buckets.armL : buckets.armR).push({ x, y: y - headRow, z, color: v.color });
    else if (y < hipRow) (x < 0 ? buckets.legL : buckets.legR).push({ x, y: y - hipRow, z, color: v.color });
    else buckets.torso.push({ x, y, z, color: v.color });
  }
  for (const part of Object.keys(buckets) as SkinPart[]) if (buckets[part].length === 0) throw new VoxError("skin_parts_missing");
  const legLX = mean(buckets.legL.map((v) => v.x));
  const legRX = mean(buckets.legR.map((v) => v.x));
  const armLX = mean(buckets.armL.map((v) => v.x));
  const armRX = mean(buckets.armR.map((v) => v.x));
  const center = (part: SkinPart, pivotX: number, pivotY: number): V[] =>
    dedupe(buckets[part].map((v) => [v.x - pivotX, v.y - pivotY, v.z, v.color.toUpperCase()] as V));
  return {
    version: 1, type: "full_character", slug, name, size,
    parts: {
      head: center("head", 0, 0),
      torso: center("torso", 0, 0),
      legL: center("legL", legLX, 0),
      legR: center("legR", legRX, 0),
      armL: center("armL", armLX, 0),
      armR: center("armR", armRX, 0),
    },
    attachments: [],
    rig: {
      headY: headRow * size, hipY: hipRow * size, shoulderY: headRow * size,
      legLX: legLX * size, legRX: legRX * size, armLX: armLX * size, armRX: armRX * size,
    },
    emissive: [], glow: [], vfx: "none",
  };
}
