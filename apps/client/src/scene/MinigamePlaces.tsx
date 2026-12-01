/**
 * The village anchors of the minigames (IMPL-0038): one merged ring of gold lights on the ground at every
 * `MINIGAME_SITES` point. Non-solid scenery; the HUD action names the game when the avatar stands near.
 */
import { useMemo } from "react";

import { MINIGAME_SITES } from "@vila/shared/game/minigame-sites";
import { PALETTE } from "@vila/shared/game/world";

import { mergeVoxelModels, MergedVoxels } from "./Voxels";
import type { Voxel } from "./models";

const RING: Voxel[] = (() => {
  const voxels: Voxel[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const x = Math.round((Math.cos(angle) * 1.8) / 0.25);
    const z = Math.round((Math.sin(angle) * 1.8) / 0.25);
    const key = `${x},${z}`;
    if (seen.has(key)) continue;
    seen.add(key);
    voxels.push([x, 0, z, PALETTE.gold]);
  }
  return voxels;
})();

export function MinigamePlaces() {
  const geometries = useMemo(
    () =>
      mergeVoxelModels([
        {
          voxels: RING,
          size: 0.25,
          placements: MINIGAME_SITES.map((site) => ({ x: site.point.x, z: site.point.z })),
        },
      ]),
    []
  );
  return <MergedVoxels geometries={geometries} castShadow={false} />;
}
