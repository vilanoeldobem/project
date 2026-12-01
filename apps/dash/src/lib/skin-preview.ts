/**
 * Orthographic painter for a full-body skin (IMPL-0040), without three.js: the dashboard projects the same voxel
 * definition the game meshes and draws the visible cube faces back-to-front on a 2D canvas. Pure and deterministic:
 * the same definition and angles always give the same faces.
 */
import { SKIN_PARTS, type FullSkinDefinition, type SkinPart } from "@vila/shared/game/full-skins";

export interface SkinPoint {
  x: number;
  y: number;
}

/** One visible face of one voxel, in screen units, with the colour already shaded by its orientation. */
export interface SkinFace {
  points: [SkinPoint, SkinPoint, SkinPoint, SkinPoint];
  color: string;
  /** Camera-space depth: smaller is farther, so sorting ascending paints the back first. */
  depth: number;
}

interface Cell {
  x: number;
  y: number;
  z: number;
  color: string;
}

interface CubeFace {
  normal: [number, number, number];
  corners: Array<[number, number, number]>;
  /** Multiplier over the voxel colour, so the three visible sides read apart. */
  shade: number;
}

const FACES: readonly CubeFace[] = [
  { normal: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.98 }, // front
  { normal: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: 0.7 }, // back
  { normal: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: 0.84 }, // right
  { normal: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: 0.66 }, // left
  { normal: [0, 1, 0], corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], shade: 1.12 }, // top
  { normal: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.48 }, // bottom
];

const NEIGHBOURS: ReadonlyArray<[number, number, number]> = [
  [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
];

const key = (x: number, y: number, z: number) => `${x},${y},${z}`;

/** Keeps the cells that have at least one exposed side; a fully enclosed voxel paints nothing. */
function surface(cells: Iterable<Cell>): Cell[] {
  const all = new Map<string, Cell>();
  for (const cell of cells) all.set(key(cell.x, cell.y, cell.z), cell);
  return [...all.values()].filter((cell) => NEIGHBOURS.some(([dx, dy, dz]) => !all.has(key(cell.x + dx, cell.y + dy, cell.z + dz))));
}

/**
 * Every part in body voxel coordinates: the head sits on `rig.headY`, the legs hang from `rig.hipY`, the arms from
 * `rig.shoulderY`; the torso is already authored at the hip. Attachments use their world pivot and own voxel size.
 */
export function skinCells(def: FullSkinDefinition): Cell[] {
  const size = def.size;
  const offset: Record<SkinPart, [number, number, number]> = {
    head: [0, def.rig.headY / size, 0],
    torso: [0, 0, 0],
    legL: [def.rig.legLX / size, def.rig.hipY / size, 0],
    legR: [def.rig.legRX / size, def.rig.hipY / size, 0],
    armL: [def.rig.armLX / size, def.rig.shoulderY / size, 0],
    armR: [def.rig.armRX / size, def.rig.shoulderY / size, 0],
  };
  const cells: Cell[] = [];
  for (const part of SKIN_PARTS) {
    const [ox, oy, oz] = offset[part];
    for (const [x, y, z, color] of def.parts[part]) cells.push({ x: x + ox, y: y + oy, z: z + oz, color: color.toLowerCase() });
  }
  for (const attachment of def.attachments) {
    const scale = attachment.size / size;
    const [px, py, pz] = attachment.pivot;
    for (const [x, y, z, color] of attachment.voxels) {
      cells.push({ x: px / size + x * scale, y: py / size + y * scale, z: pz / size + z * scale, color: color.toLowerCase() });
    }
  }
  return cells;
}

/** Shades a `#rrggbb` colour by a positive factor, clamped to the byte range. */
export function shadeHex(hex: string, factor: number): string {
  const n = hex.startsWith("#") ? hex.slice(1) : hex;
  const channel = (at: number) => Math.max(0, Math.min(255, Math.round(parseInt(n.slice(at, at + 2), 16) * factor)));
  return `#${[channel(0), channel(2), channel(4)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Projects every visible voxel face of the definition at `yaw` (around Y) and `pitch` (around X), back-to-front.
 * Faces point out of the model; a face whose normal turns away from the camera is skipped.
 */
export function projectSkin(def: FullSkinDefinition, yaw: number, pitch: number): SkinFace[] {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const rotate = (x: number, y: number, z: number): SkinPoint & { depth: number } => {
    const x1 = x * cy - z * sy;
    const z1 = x * sy + z * cy;
    return { x: x1, y: y * cp - z1 * sp, depth: y * sp + z1 * cp };
  };
  const faces: SkinFace[] = [];
  for (const cell of surface(skinCells(def))) {
    for (const face of FACES) {
      const normal = rotate(face.normal[0], face.normal[1], face.normal[2]);
      if (normal.depth <= 1e-6) continue;
      const [a, b, c, d] = face.corners.map(([x, y, z]) => rotate(cell.x + x, cell.y + y, cell.z + z));
      const points: SkinFace["points"] = [a, b, c, d];
      const depth = (a.depth + b.depth + c.depth + d.depth) / 4;
      faces.push({ points, color: shadeHex(cell.color, face.shade), depth });
    }
  }
  return faces.sort((a, b) => a.depth - b.depth);
}
