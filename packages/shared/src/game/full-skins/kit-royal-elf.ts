/** Full-body skin: Elfo Real da Oficina (IMPL-0038). */
import { PALETTE as P } from "../world";
import { armBlock, dedupe, ears, face, headBlock, legBlock, paint, type V } from "./build";
import { S } from "./palette";
import type { FullSkinDefinition, SkinAttachment } from "./types";

const SIZE = 0.15;

function head(): V[] {
  const v = headBlock(P.skin);
  face(v, P.skin, P.bulbGreen, S.woodDark, S.skinDeep, S.skinLight);
  ears(v, P.skin);
  // Auburn hair: a fringe, a crown and a long back.
  for (let x = -3; x <= 3; x++) {
    paint(v, x, 5, 3, S.woodLight);
    paint(v, x, 5, -3, P.trunk);
  }
  for (let y = 4; y <= 5; y++) {
    paint(v, -3, y, -3, P.trunk);
    paint(v, 3, y, -3, P.trunk);
    paint(v, 0, y, -3, S.woodLight);
  }
  paint(v, -3, 2, -3, P.trunk);
  paint(v, 3, 2, -3, P.trunk);
  // The cap base sits on the crown; the articulated tip is an attachment.
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) paint(v, x, 5, z, P.pine);
  return dedupe(v);
}

function torso(): V[] {
  const v: V[] = [];
  for (let x = -3; x <= 3; x++) for (let y = 6; y <= 11; y++) for (let z = -2; z <= 2; z++) {
    const trim = y === 6 || (y === 10 && z === 2) || (y === 11 && Math.abs(x) === 3);
    const collar = y === 11 && Math.abs(x) <= 1 && z === 2;
    v.push([x, y, z, trim ? P.gold : collar ? P.cream : y % 2 ? P.pine : S.pineDeep]);
  }
  // Belt, buckle and buttons.
  for (let x = -3; x <= 3; x++) for (let z = -2; z <= 2; z++) paint(v, x, 6, z, z === 2 && x === 0 ? P.gold : S.woodDark);
  for (let y = 7; y <= 9; y++) paint(v, 0, y, 2, y === 8 ? P.gold : P.cream);
  // Shoulder pauldrons.
  for (const x of [-4, 4]) {
    paint(v, x, 11, 0, P.gold);
    paint(v, x, 10, 0, S.pineLight);
    paint(v, x, 11, 1, P.gold);
  }
  return dedupe(v);
}

const leg = legBlock(S.pineDeep, S.woodDark, P.gold);
const arm = armBlock(P.pine, P.gold, P.skin);
leg.forEach(([, y], i) => {
  if (y === -5) leg[i] = [leg[i][0], y, leg[i][2], P.gold];
});
arm.forEach(([, y], i) => {
  if (y === -2) arm[i] = [arm[i][0], y, arm[i][2], P.gold];
});

const cape: SkinAttachment = {
  id: "cape", size: 0.1, pivot: [0, 1.65, -0.45], parent: "torso", animation: "wave", phase: 0.7,
  voxels: (() => {
    const v: V[] = [];
    for (let y = -10; y <= 0; y++) {
      const half = y < -8 ? 2 : 3;
      for (let x = -half; x <= half; x++) v.push([x, y, 0, y <= -9 ? P.gold : y % 2 ? S.pineDeep : P.pine]);
    }
    return dedupe(v);
  })(),
};

const cap: SkinAttachment = {
  id: "cap", size: 0.075, pivot: [0, 2.55, 0], parent: "head", animation: "swing", phase: 0.3,
  voxels: (() => {
    const v: V[] = [];
    for (let y = 0; y <= 7; y++) {
      const half = y < 2 ? 2 : y < 5 ? 1 : 0;
      for (let x = -half; x <= half; x++) for (let z = -half; z <= half; z++)
        v.push([x, y, z, y <= 1 ? P.gold : y % 2 ? P.pine : P.red]);
    }
    paint(v, 0, 8, 0, P.gold);
    paint(v, 0, 7, 1, P.gold);
    return dedupe(v);
  })(),
};

const orb: SkinAttachment = {
  id: "orb", size: 0.075, pivot: [0.75, 1.2, 0.35], parent: "torso", animation: "orbit", phase: 1.2,
  voxels: (() => {
    const v: V[] = [];
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++)
      if (Math.abs(x) + Math.abs(y) + Math.abs(z) <= 2) v.push([x, y, z, P.gold]);
    return v;
  })(),
};

export const ROYAL_ELF: FullSkinDefinition = {
  version: 1, type: "full_character", slug: "full_royal_elf", name: "Elfo Real da Oficina", size: SIZE,
  parts: { head: head(), torso: torso(), legL: leg, legR: leg.map(([x, y, z, c]) => [-x, y, z, c]), armL: arm, armR: arm.map(([x, y, z, c]) => [-x, y, z, c]) },
  attachments: [cape, cap, orb],
  rig: { headY: 1.8, hipY: 0.9, shoulderY: 1.8, legLX: -0.3, legRX: 0.3, armLX: -0.6, armRX: 0.6 },
  emissive: [P.gold, P.bulbGreen],
  glow: [],
  vfx: "sparks",
};
