/** Full-body skin: Guardião Glacial (IMPL-0038). */
import { PALETTE as P } from "../world";
import { armBlock, dedupe, headBlock, legBlock, paint, spike, type V } from "./build";
import { S } from "./palette";
import type { FullSkinDefinition, SkinAttachment } from "./types";

const SIZE = 0.15;

function head(): V[] {
  const v = headBlock(P.ice);
  // A faceless ice helm: a dark face plate and a glowing eye slit.
  for (let x = -2; x <= 2; x++) for (let y = 1; y <= 4; y++) paint(v, x, y, 3, y === 3 ? S.blueNight : S.iceDeep);
  for (let x = -2; x <= 2; x++) paint(v, x, 3, 3, P.bulbBlue);
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
    if (Math.abs(x) === 3 && Math.abs(z) === 3) continue;
    paint(v, x, 5, z, z === 3 && Math.abs(x) <= 2 ? P.snow : S.iceLight);
    paint(v, x, 4, z, z === 3 && Math.abs(x) <= 2 ? P.snow : P.ice);
  }
  for (const x of [-3, 3]) {
    spike(v, x, 3, -2, 3, S.iceLight);
  }
  return dedupe(v);
}

function torso(): V[] {
  const v: V[] = [];
  for (let x = -3; x <= 3; x++) for (let y = 6; y <= 11; y++) for (let z = -2; z <= 2; z++) {
    const trim = y === 6 || y === 11 || (Math.abs(x) === 3 && y % 2 === 0);
    v.push([x, y, z, trim ? P.snow : y % 2 ? P.ice : S.iceDeep]);
  }
  for (const x of [-4, 4]) {
    paint(v, x, 11, 0, S.iceLight);
    paint(v, x, 10, 0, P.ice);
    paint(v, x, 11, 1, P.snow);
  }
  for (let x = -3; x <= 3; x++) paint(v, x, 6, 2, P.gold);
  // A glowing rune at the chest.
  paint(v, 0, 9, 2, P.bulbBlue);
  paint(v, 0, 8, 2, P.snow);
  paint(v, -1, 9, 2, P.bulbBlue);
  paint(v, 1, 9, 2, P.bulbBlue);
  return dedupe(v);
}

const leg = legBlock(S.iceDeep, S.blueNight, P.snow);
const arm = armBlock(P.ice, P.snow, S.iceDeep);
leg.forEach(([, y], i) => {
  if (y === -3) leg[i] = [leg[i][0], y, leg[i][2], P.bulbBlue];
});
arm.forEach(([, y], i) => {
  if (y === -4) arm[i] = [arm[i][0], y, arm[i][2], P.snow];
});

const crown: SkinAttachment = {
  id: "crown", size: 0.075, pivot: [0, 2.7, 0], parent: "head", animation: "orbit", phase: 0.4,
  voxels: (() => {
    const v: V[] = [];
    const at: Array<[number, number, number]> = [[0, 0, 0], [-2, 1, 0], [2, 1, 0], [0, 1, -2], [0, 1, 2]];
    at.forEach(([x, y, z], i) => spike(v, x, y, z, 3 + (i % 2), i % 2 ? P.bulbBlue : S.iceLight));
    return dedupe(v);
  })(),
};

const wing = (side: 1 | -1): SkinAttachment => ({
  id: side < 0 ? "wingL" : "wingR", size: 0.1, pivot: [side * 0.32, 1.5, -0.3], parent: "torso",
  animation: "flap", phase: side < 0 ? 0 : Math.PI, mirror: side < 0,
  voxels: (() => {
    const v: V[] = [];
    for (let i = 0; i < 8; i++) {
      const x = side * (1 + Math.floor(i / 2));
      const y = -i;
      for (let z = 0; z <= 1; z++) v.push([x, y, z, i % 3 === 0 ? P.snow : i % 3 === 1 ? S.iceLight : P.ice]);
    }
    for (let i = 0; i < 3; i++) v.push([side * (2 + i), -3 - i, 0, P.bulbBlue]);
    return dedupe(v);
  })(),
});

export const FROST_GUARDIAN: FullSkinDefinition = {
  version: 1, type: "full_character", slug: "full_frost_guardian", name: "Guardião Glacial", size: SIZE,
  parts: { head: head(), torso: torso(), legL: leg, legR: leg.map(([x, y, z, c]) => [-x, y, z, c]), armL: arm, armR: arm.map(([x, y, z, c]) => [-x, y, z, c]) },
  attachments: [crown, wing(-1), wing(1)],
  rig: { headY: 1.8, hipY: 0.9, shoulderY: 1.8, legLX: -0.3, legRX: 0.3, armLX: -0.6, armRX: 0.6 },
  emissive: [P.bulbBlue, P.ice, P.snow],
  glow: [],
  vfx: "snow",
};
