/** Minigame mastery cosmetic layers (IMPL-0038): a ring of village lights and a fair sash. */
import { PALETTE as P } from "@vila/shared/game/world";

import type { Voxel } from "../../../models";
import { dedupe } from "../../parts";
import type { GenModel } from "../../types";
import type { CosmeticModel } from "../../cosmetics-v2";

const layer = (voxels: Voxel[], attach: [number, number, number], emissive?: string[]): GenModel => ({
  voxels: dedupe(voxels),
  size: 0.3,
  anchors: { attach },
  ...(emissive ? { emissive } : {}),
});

/** A small ring of warm bulbs around the torso: the village's lights after every game. */
export function villageLights(): GenModel {
  const v: Voxel[] = [];
  for (let x = -2; x <= 2; x++) {
    v.push([x, 0, 2, x % 2 === 0 ? P.gold : P.bulbBlue]);
    v.push([x, 0, -2, x % 2 === 0 ? P.bulbBlue : P.gold]);
  }
  for (const z of [-1, 0, 1]) {
    v.push([2, 0, z, z % 2 === 0 ? P.gold : P.cream]);
    v.push([-2, 0, z, z % 2 === 0 ? P.cream : P.gold]);
  }
  v.push([0, 1, 2, P.red], [0, 1, -2, P.red]);
  return layer(v, [0, 3, 0], [P.gold, P.cream, P.bulbBlue]);
}

/** A red sash across the chest, tied at the shoulder. */
export function fairSash(): GenModel {
  const v: Voxel[] = [];
  for (let i = 0; i < 4; i++) v.push([-2 + i, 2 - i, 0, P.red], [-2 + i, 2 - i, 1, P.cream]);
  v.push([-2, 3, 0, P.gold], [-1, 3, 0, P.red], [2, -1, 0, P.red], [2, -1, 1, P.gold]);
  return layer(v, [0, 3, 0]);
}

export const MODELS: readonly CosmeticModel[] = [
  { id: "special-minigame-lights", target: "body", layer: villageLights() },
  { id: "back-minigame-sash", target: "body", layer: fairSash() },
];
