/** The fifteen village anchors: one per game, each on the metadata's place, all distinct. */
import { describe, expect, it } from "vitest";

import { MINIGAMES } from "./quests-v2/minigames";
import { MINIGAME_SITES } from "./minigame-sites";

describe("minigame sites", () => {
  it("has one finite anchor per game at the metadata place", () => {
    expect(MINIGAME_SITES).toHaveLength(18);
    expect(new Set(MINIGAME_SITES.map((site) => site.gameId)).size).toBe(18);
    for (const game of MINIGAMES) {
      const site = MINIGAME_SITES.find((entry) => entry.gameId === game.id);
      expect(site, game.id).toBeDefined();
      expect(site?.locationId, game.id).toBe(game.locationId);
      expect(Number.isFinite(site?.point.x), game.id).toBe(true);
      expect(Number.isFinite(site?.point.z), game.id).toBe(true);
    }
  });

  it("keeps every anchor at a distinct point", () => {
    const points = new Set(MINIGAME_SITES.map((site) => `${site.point.x},${site.point.z}`));
    expect(points.size).toBe(MINIGAME_SITES.length);
  });
});
