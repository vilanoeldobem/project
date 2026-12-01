/** Integer voxel builders for the hand-authored full-body skins (pure, deterministic). */
import type { SkinVoxel } from "./types";

export type V = SkinVoxel;

export function box(v: V[], x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: string | ((x: number, y: number, z: number) => string)) {
  for (let x = x0; x <= x1; x++)
    for (let y = y0; y <= y1; y++)
      for (let z = z0; z <= z1; z++) v.push([x, y, z, typeof c === "string" ? c : c(x, y, z)]);
}

export function ellipsoid(v: V[], cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, c: string | ((x: number, y: number, z: number) => string)) {
  const R = 1.12;
  for (let x = -rx; x <= rx; x++)
    for (let y = -ry; y <= ry; y++)
      for (let z = -rz; z <= rz; z++) {
        if ((x * x) / (rx * rx) + (y * y) / (ry * ry) + (z * z) / (rz * rz) > R) continue;
        const wx = cx + x, wy = cy + y, wz = cz + z;
        if (wx !== Math.round(wx) || wy !== Math.round(wy) || wz !== Math.round(wz)) continue;
        v.push([wx, wy, wz, typeof c === "string" ? c : c(wx, wy, wz)]);
      }
}

/** Last voxel per cell wins. */
export function dedupe(v: V[]): V[] {
  const cells = new Map<string, V>();
  for (const p of v) cells.set(`${p[0]},${p[1]},${p[2]}`, p);
  return [...cells.values()];
}

/** Repaints a cell, or adds it when the feature sits in front of the surface (a nose, a horn). */
export function paint(v: V[], x: number, y: number, z: number, c: string) {
  const at = v.findIndex((p) => p[0] === x && p[1] === y && p[2] === z);
  if (at >= 0) v[at] = [x, y, z, c];
  else v.push([x, y, z, c]);
}

export function mirrorX(v: V[]): V[] {
  return v.map(([x, y, z, c]) => [-x, y, z, c] as V);
}

export function shift(v: V[], dx: number, dy: number, dz: number): V[] {
  return v.map(([x, y, z, c]) => [x + dx, y + dy, z + dz, c] as V);
}

/** Rounded 6×6×6 head, local y 0..5, front +z. */
export function headBlock(c: string | ((x: number, y: number, z: number) => string)): V[] {
  const v: V[] = [];
  for (let x = -3; x <= 3; x++)
    for (let y = 0; y <= 5; y++)
      for (let z = -3; z <= 3; z++) {
        if (Math.abs(x) === 3 && Math.abs(z) === 3) continue;
        v.push([x, y, z, typeof c === "string" ? c : c(x, y, z)]);
      }
  return v;
}

/** Torso, local y 6..11, width 6, depth 4, front +z. */
export function torsoBlock(c: string | ((x: number, y: number, z: number) => string)): V[] {
  const v: V[] = [];
  box(v, -3, 3, 6, 11, -2, 2, c);
  return v;
}

/** One leg at local x −1..0, local y −6..−1; the caller places it at the left or right hip pivot. */
export function legBlock(pants: string, boots: string, trim: string): V[] {
  const v: V[] = [];
  box(v, -1, 0, -6, -1, -1, 1, (_x, y) => (y <= -4 ? boots : pants));
  box(v, -1, 0, -6, -5, 2, 2, boots);
  box(v, -1, 0, -4, -4, -1, 1, trim);
  return v;
}

/** One arm at local x −1..0, local y −6..−1; the caller places it at the left or right shoulder pivot. */
export function armBlock(sleeve: string, cuff: string, hand: string): V[] {
  const v: V[] = [];
  box(v, -1, 0, -6, -1, -1, 0, (_x, y) => (y <= -6 ? hand : y <= -5 ? cuff : sleeve));
  return v;
}

/** Humanoid face: eyes, brow, nose and mouth on the +z surface. */
export function face(v: V[], skin: string, eye: string, brow: string, mouth: string, nose = skin) {
  paint(v, -1, 3, 3, eye);
  paint(v, 1, 3, 3, eye);
  paint(v, -1, 4, 3, brow);
  paint(v, 1, 4, 3, brow);
  paint(v, 0, 2, 3, nose);
  paint(v, 0, 1, 3, mouth);
}

/** Pointed ear at x = ±4, local y 2..3. */
export function ears(v: V[], c: string) {
  for (const x of [-4, 4]) {
    paint(v, x, 2, 0, c);
    paint(v, x, 3, 0, c);
    paint(v, x, 4, 0, c);
  }
}

/** A tapered crystal/spike: a square base that narrows to a point. */
export function spike(v: V[], x: number, y: number, z: number, height: number, c: string) {
  for (let i = 0; i < height; i++) {
    const half = Math.max(0, Math.floor((height - 1 - i) / 2));
    for (let dx = -half; dx <= half; dx++) for (let dz = -half; dz <= half; dz++)
      v.push([x + dx, y + i, z + dz, c]);
  }
}
