/** Full-body skin: Golem de Neve Arcano (IMPL-0038). */
import { PALETTE as P } from "../world";
import { dedupe, ellipsoid, headBlock, paint, type V } from "./build";
import { S } from "./palette";
import type { FullSkinDefinition, SkinAttachment } from "./types";

const SIZE = 0.15;

function head(): V[] {
  const v = headBlock(P.snow);
  // A carved snow cap, coal eyes, a carrot nose and a coal smile.
  for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) paint(v, x, 5, z, P.snow);
  paint(v, -1, 3, 3, P.coal);
  paint(v, 1, 3, 3, P.coal);
  paint(v, 0, 2, 4, P.carrot);
  paint(v, 0, 1, 3, P.coal);
  paint(v, -1, 0, 3, P.coal);
  paint(v, 1, 0, 3, P.coal);
  for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) paint(v, x, 5, z, P.snow);
  return dedupe(v);
}

function torso(): V[] {
  const v: V[] = [];
  for (let x = -3; x <= 3; x++) for (let y = 6; y <= 11; y++) for (let z = -3; z <= 3; z++) {
    if (Math.abs(x) === 3 && Math.abs(z) === 3) continue;
    v.push([x, y, z, y === 6 ? S.snowDeep : P.snow]);
  }
  for (let y = 7; y <= 10; y += 2) paint(v, 0, y, 3, P.coal);
  for (let x = -2; x <= 2; x++) paint(v, x, 6, 3, S.snowDeep);
  // Two carved snow lumps keep the silhouette rounded.
  ellipsoid(v, 0, 9, 3, 2, 2, 1, P.snow);
  return dedupe(v);
}

const leg = (): V[] => {
  const v: V[] = [];
  for (let x = -1; x <= 1; x++) for (let y = -4; y <= -1; y++) for (let z = -1; z <= 1; z++) {
    if (Math.abs(x) === 1 && Math.abs(z) === 1) continue;
    v.push([x, y, z, y === -4 ? S.snowDeep : P.snow]);
  }
  return dedupe(v);
};

const branch = (side: 1 | -1): V[] => {
  const v: V[] = [];
  for (let x = 0; x <= 3; x++) v.push([side * x, -1, 0, S.woodDark]);
  for (let x = 1; x <= 3; x += 2) {
    v.push([side * x, 0, 0, S.woodDark]);
    v.push([side * x, 1, 0, P.bulbBlue]);
  }
  v.push([side * 3, -2, 0, P.bulbBlue]);
  return dedupe(v);
};

const hat: SkinAttachment = {
  id: "hat", size: 0.075, pivot: [0, 2.7, 0], parent: "head", animation: "orbit", phase: 0.9,
  voxels: (() => {
    const v: V[] = [];
    for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) v.push([x, 0, z, P.coal]);
    for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) for (let y = 1; y <= 5; y++)
      v.push([x, y, z, y === 2 ? P.bulbBlue : P.coal]);
    for (let x = -2; x <= 2; x++) paint(v, x, 2, 2, P.bulbBlue);
    return dedupe(v);
  })(),
};

const scarf: SkinAttachment = {
  id: "scarf", size: 0.1, pivot: [0, 1.65, 0], parent: "torso", animation: "wave", phase: 0.2,
  voxels: (() => {
    const v: V[] = [];
    for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
      if (Math.max(Math.abs(x), Math.abs(z)) !== 3) continue;
      v.push([x, 0, z, P.red]);
    }
    for (let y = -1; y >= -7; y--) v.push([2, y, 3, y === -4 ? P.cream : P.red]);
    v.push([2, -8, 3, P.gold]);
    return dedupe(v);
  })(),
};

const runes: SkinAttachment = {
  id: "runes", size: 0.075, pivot: [0, 1.0, 0], parent: "torso", animation: "orbit", phase: 1.4,
  voxels: (() => {
    const v: V[] = [];
    for (const x of [-2, 0, 2]) {
      for (let dx = 0; dx <= 1; dx++) for (let dy = 0; dy <= 1; dy++) for (let dz = 0; dz <= 1; dz++)
        v.push([x + dx, dy, dz, dx === 0 && dy === 1 && dz === 0 ? P.bulbBlue : P.stone]);
    }
    return dedupe(v);
  })(),
};

export const ARCANE_SNOWMAN: FullSkinDefinition = {
  version: 1, type: "full_character", slug: "full_arcane_snowman", name: "Golem de Neve Arcano", size: SIZE,
  parts: { head: head(), torso: torso(), legL: leg(), legR: leg().map(([x, y, z, c]) => [-x, y, z, c]), armL: branch(-1), armR: branch(1) },
  attachments: [hat, scarf, runes],
  rig: { headY: 1.8, hipY: 0.9, shoulderY: 1.8, legLX: -0.3, legRX: 0.3, armLX: -0.6, armRX: 0.6 },
  emissive: [P.bulbBlue],
  glow: [],
  vfx: "frost",
};
