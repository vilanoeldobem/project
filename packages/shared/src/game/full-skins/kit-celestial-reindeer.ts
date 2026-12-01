/** Full-body skin: Rena Celestial (IMPL-0038). */
import { PALETTE as P } from "../world";
import { armBlock, dedupe, headBlock, legBlock, paint, type V } from "./build";
import { S } from "./palette";
import type { FullSkinDefinition, SkinAttachment } from "./types";

const SIZE = 0.15;

function head(): V[] {
  const v = headBlock(S.furLight);
  // A long muzzle, dark nose, glowing eyes and pointed ears.
  for (let x = -1; x <= 1; x++) for (let y = 1; y <= 3; y++) paint(v, x, y, 4, S.furDark);
  paint(v, 0, 3, 5, P.coal);
  paint(v, -1, 4, 3, P.bulbBlue);
  paint(v, 1, 4, 3, P.bulbBlue);
  for (const x of [-4, 4]) {
    paint(v, x, 3, 0, S.furLight);
    paint(v, x, 4, 0, P.cream);
  }
  // Gold antlers with a celestial branch.
  for (const side of [-1, 1]) {
    for (let y = 5; y <= 9; y++) paint(v, side * 2, y, 0, y % 2 ? P.gold : S.goldLight);
    for (let x = 2; x <= 4; x++) paint(v, side * x, 7 + (x - 2), 0, P.gold);
    paint(v, side * 4, 9, 0, P.bulbBlue);
    paint(v, side * 3, 10, 0, S.goldLight);
  }
  // A star mark on the forehead.
  paint(v, 0, 5, 3, P.gold);
  paint(v, -1, 5, 3, P.bulbBlue);
  paint(v, 1, 5, 3, P.bulbBlue);
  return dedupe(v);
}

function torso(): V[] {
  const v: V[] = [];
  for (let x = -3; x <= 3; x++) for (let y = 6; y <= 11; y++) for (let z = -2; z <= 2; z++) {
    const belly = z === 2 && Math.abs(x) <= 1 && y <= 9;
    const trim = y === 6 || (y === 11 && z === 2);
    v.push([x, y, z, trim ? P.gold : belly ? P.cream : y % 2 ? S.furLight : P.wood]);
  }
  for (const x of [-2, 0, 2]) paint(v, x, 8, 2, P.gold);
  for (let x = -3; x <= 3; x++) paint(v, x, 10, 2, P.cream);
  return dedupe(v);
}

const leg = legBlock(P.wood, P.coal, P.gold);
const arm = armBlock(S.furLight, P.gold, P.coal);
leg.forEach(([, y], i) => {
  if (y === -4) leg[i] = [leg[i][0], y, leg[i][2], P.gold];
});
arm.forEach(([, y], i) => {
  if (y === -3) arm[i] = [arm[i][0], y, arm[i][2], P.gold];
});

const orbs: SkinAttachment = {
  id: "orbs", size: 0.075, pivot: [0, 2.7, 0], parent: "head", animation: "orbit", phase: 0.6,
  voxels: (() => {
    const v: V[] = [];
    for (const [x, y, z] of [[-3, 1, 0], [3, 1, 0], [0, 3, 2]] as const) {
      for (let dx = 0; dx <= 1; dx++) for (let dy = 0; dy <= 1; dy++) for (let dz = 0; dz <= 1; dz++)
        v.push([x + dx, y + dy, z + dz, dx === 0 && dy === 1 ? P.gold : P.bulbBlue]);
    }
    return dedupe(v);
  })(),
};

const mantle: SkinAttachment = {
  id: "mantle", size: 0.1, pivot: [0, 1.65, -0.45], parent: "torso", animation: "wave", phase: 0.3,
  voxels: (() => {
    const v: V[] = [];
    for (let y = -11; y <= 0; y++) {
      const half = y < -8 ? 2 : 3;
      for (let x = -half; x <= half; x++) {
        const star = (x * 3 + y * 5) % 13 === 0;
        v.push([x, y, 0, star ? P.gold : y % 2 ? S.blueNight : S.blueDeep]);
      }
    }
    return dedupe(v);
  })(),
};

const tail: SkinAttachment = {
  id: "tail", size: 0.1, pivot: [0, 0.9, -0.35], parent: "torso", animation: "wave", phase: 1.9,
  voxels: (() => {
    const v: V[] = [];
    for (let y = 0; y >= -5; y--) v.push([0, y, -1, y % 2 ? P.cream : S.furLight]);
    v.push([0, -6, -1, P.gold]);
    return dedupe(v);
  })(),
};

export const CELESTIAL_REINDEER: FullSkinDefinition = {
  version: 1, type: "full_character", slug: "full_celestial_reindeer", name: "Rena Celestial", size: SIZE,
  parts: { head: head(), torso: torso(), legL: leg, legR: leg.map(([x, y, z, c]) => [-x, y, z, c]), armL: arm, armR: arm.map(([x, y, z, c]) => [-x, y, z, c]) },
  attachments: [orbs, mantle, tail],
  rig: { headY: 1.8, hipY: 0.9, shoulderY: 1.8, legLX: -0.3, legRX: 0.3, armLX: -0.6, armRX: 0.6 },
  emissive: [P.gold, P.bulbBlue],
  glow: [],
  vfx: "stardust",
};
