/** Full-body skin: Quebra-Nozes Imperial (IMPL-0038). */
import { PALETTE as P } from "../world";
import { armBlock, dedupe, face, headBlock, legBlock, paint, type V } from "./build";
import { S } from "./palette";
import type { FullSkinDefinition, SkinAttachment } from "./types";

const SIZE = 0.15;

function head(): V[] {
  const v = headBlock(P.skin);
  face(v, P.skin, P.coal, S.woodDark, S.redDeep, S.skinLight);
  // White beard and moustache frame the wooden jaw.
  for (let x = -3; x <= 3; x++) {
    paint(v, x, 0, 3, P.cream);
    if (Math.abs(x) <= 2) paint(v, x, 1, 3, P.cream);
  }
  for (const x of [-2, 2]) {
    paint(v, x, 2, 3, P.cream);
    paint(v, x, 1, 3, P.cream);
  }
  // Rosy cheeks and the imperial shako.
  paint(v, -2, 2, 3, S.rose);
  paint(v, 2, 2, 3, S.rose);
  for (let x = -3; x <= 3; x++) for (let y = 6; y <= 11; y++) for (let z = -3; z <= 3; z++) {
    if (Math.abs(x) === 3 && Math.abs(z) === 3) continue;
    const band = y === 7 || (y === 10 && Math.abs(x) <= 2 && z === 3);
    v.push([x, y, z, band ? P.gold : y === 11 ? S.coalLight : P.coal]);
  }
  paint(v, 0, 9, 3, P.bulbRed);
  for (let x = -1; x <= 1; x++) paint(v, x, 6, 3, S.goldDeep);
  return dedupe(v);
}

function torso(): V[] {
  const v: V[] = [];
  for (let x = -3; x <= 3; x++) for (let y = 6; y <= 11; y++) for (let z = -2; z <= 2; z++) {
    const cross = y === 9 || y === 10;
    v.push([x, y, z, cross && Math.abs(x) <= 1 ? P.cream : y === 6 ? S.redDeep : y % 2 ? P.red : S.redBright]);
  }
  for (const x of [-2, 0, 2]) for (const y of [7, 8, 10]) paint(v, x, y, 2, P.gold);
  for (let x = -3; x <= 3; x++) paint(v, x, 6, 2, P.gold);
  for (const x of [-4, 4]) {
    paint(v, x, 11, 0, P.gold);
    paint(v, x, 10, 0, P.gold);
    paint(v, x, 11, 1, P.cream);
  }
  return dedupe(v);
}

const leg = legBlock(P.coal, S.woodDark, P.gold);
const arm = armBlock(P.red, P.gold, P.cream);
leg.forEach(([, y], i) => {
  if (y === -2) leg[i] = [leg[i][0], y, leg[i][2], P.gold];
});
arm.forEach(([, y], i) => {
  if (y === -3) arm[i] = [arm[i][0], y, arm[i][2], P.gold];
});

const plume: SkinAttachment = {
  id: "plume", size: 0.075, pivot: [0, 3.55, 0], parent: "head", animation: "flap", phase: 0.1,
  voxels: (() => {
    const v: V[] = [];
    for (let y = 0; y <= 5; y++) {
      const half = y < 2 ? 1 : y < 4 ? 2 : 1;
      for (let x = -half; x <= half; x++) for (let z = 0; z <= 1; z++)
        v.push([x, y, z, y < 2 ? P.gold : (x + y) % 2 ? P.red : P.cream]);
    }
    return dedupe(v);
  })(),
};

const jaw: SkinAttachment = {
  id: "jaw", size: 0.075, pivot: [0, 1.95, 0.45], parent: "head", animation: "swing", phase: 0,
  voxels: (() => {
    const v: V[] = [];
    for (let x = -2; x <= 2; x++) v.push([x, 0, 0, P.cream], [x, -1, 0, P.cream]);
    for (const x of [-2, 0, 2]) v.push([x, 0, 1, P.gold]);
    return dedupe(v);
  })(),
};

const sabre: SkinAttachment = {
  id: "sabre", size: 0.1, pivot: [0.45, 0.75, -0.1], parent: "torso", animation: "float", phase: 1.6,
  voxels: (() => {
    const v: V[] = [];
    for (let y = -2; y <= 5; y++) v.push([0, y, 0, y === 5 ? P.gold : P.stone]);
    for (let x = -1; x <= 1; x++) v.push([x, 5, 0, P.gold]);
    return dedupe(v);
  })(),
};

export const IMPERIAL_NUTCRACKER: FullSkinDefinition = {
  version: 1, type: "full_character", slug: "full_imperial_nutcracker", name: "Quebra-Nozes Imperial", size: SIZE,
  parts: { head: head(), torso: torso(), legL: leg, legR: leg.map(([x, y, z, c]) => [-x, y, z, c]), armL: arm, armR: arm.map(([x, y, z, c]) => [-x, y, z, c]) },
  attachments: [plume, jaw, sabre],
  rig: { headY: 1.8, hipY: 0.9, shoulderY: 1.8, legLX: -0.3, legRX: 0.3, armLX: -0.6, armRX: 0.6 },
  emissive: [P.gold, P.bulbRed],
  glow: [],
  vfx: "gold_sparks",
};
