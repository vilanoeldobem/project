import { describe, expect, it } from "vitest";

import { FULL_SKIN_LIMITS, NATIVE_FULL_SKINS, parseFullSkin } from "@vila/shared/game/full-skins";

import { measure } from "./gen/budget";

const faces = (voxels: ReadonlyArray<readonly [number, number, number, string]>) => measure(voxels as never).faces;

describe("premium full-body skins", () => {
  it("keeps every native kit inside the face, voxel and attachment budgets", () => {
    expect(NATIVE_FULL_SKINS).toHaveLength(5);
    for (const skin of NATIVE_FULL_SKINS) {
      const voxels = Object.values(skin.parts).reduce((n, part) => n + part.length, 0)
        + skin.attachments.reduce((n, a) => n + a.voxels.length, 0);
      const total = Object.values(skin.parts).reduce((n, part) => n + faces(part), 0)
        + skin.attachments.reduce((n, a) => n + faces(a.voxels), 0);
      expect(skin.type, skin.slug).toBe("full_character");
      expect(parseFullSkin(skin), skin.slug).not.toBeNull();
      expect(Object.values(skin.parts).every((part) => part.length > 0), skin.slug).toBe(true);
      expect(skin.attachments.length, skin.slug).toBeLessThanOrEqual(FULL_SKIN_LIMITS.attachments);
      expect(total, skin.slug).toBeLessThanOrEqual(FULL_SKIN_LIMITS.faces);
      expect(voxels, skin.slug).toBeLessThanOrEqual(FULL_SKIN_LIMITS.voxels);
      expect(skin.rig.headY, skin.slug).toBeGreaterThan(skin.rig.hipY);
    }
  });
});
