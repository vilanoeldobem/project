/** Pure orthographic projection of a full-body skin (IMPL-0038), with no browser and no three.js. */
import { describe, expect, it } from "vitest";

import { NATIVE_FULL_SKINS, type FullSkinDefinition } from "@vila/shared/game/full-skins";

import { projectSkin, shadeHex, skinCells } from "./skin-preview";

const MINIMAL: FullSkinDefinition = {
  version: 1,
  type: "full_character",
  slug: "fixture_skin",
  name: "Skin de teste",
  size: 0.1,
  parts: {
    head: [[0, 0, 0, "#ff0000"]],
    torso: [[0, 1, 0, "#00ff00"]],
    legL: [[0, -1, 0, "#0000ff"]],
    legR: [[0, -1, 0, "#ffff00"]],
    armL: [[0, -1, 0, "#00ffff"]],
    armR: [[0, -1, 0, "#ff00ff"]],
  },
  attachments: [{ id: "orb", voxels: [[0, 0, 0, "#ffffff"]], size: 0.2, pivot: [0.5, 0.5, 0], parent: "torso", animation: "orbit", phase: 0 }],
  rig: { headY: 0.5, hipY: 0.2, shoulderY: 0.5, legLX: -0.1, legRX: 0.1, armLX: -0.2, armRX: 0.2 },
  emissive: [],
  glow: [],
  vfx: "none",
};

describe("skin projection", () => {
  it("places the parts at the rig pivots and scales attachments by their own voxel size", () => {
    expect(skinCells(MINIMAL)).toEqual([
      { x: 0, y: 5, z: 0, color: "#ff0000" },
      { x: 0, y: 1, z: 0, color: "#00ff00" },
      { x: -1, y: 1, z: 0, color: "#0000ff" },
      { x: 1, y: 1, z: 0, color: "#ffff00" },
      { x: -2, y: 4, z: 0, color: "#00ffff" },
      { x: 2, y: 4, z: 0, color: "#ff00ff" },
      { x: 5, y: 5, z: 0, color: "#ffffff" },
    ]);
  });

  it("projects all five native skins deterministically, back-to-front and with finite colours", () => {
    for (const skin of NATIVE_FULL_SKINS) {
      const faces = projectSkin(skin, 0.6, 0.28);
      expect(faces.length, skin.slug).toBeGreaterThan(0);
      expect(projectSkin(skin, 0.6, 0.28), skin.slug).toEqual(faces);
      for (let i = 1; i < faces.length; i++) expect(faces[i].depth, skin.slug).toBeGreaterThanOrEqual(faces[i - 1].depth);
      for (const face of faces) {
        expect(face.color, skin.slug).toMatch(/^#[0-9a-f]{6}$/);
        expect(face.points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y)), skin.slug).toBe(true);
      }
    }
  });

  it("changes the picture with yaw and with pitch, and draws the attachment", () => {
    const straight = projectSkin(MINIMAL, 0, 0);
    expect(projectSkin(MINIMAL, 1, 0)).not.toEqual(straight);
    expect(projectSkin(MINIMAL, 0, 0.5)).not.toEqual(straight);
    expect(projectSkin(MINIMAL, 0.6, 0.28).length).toBeGreaterThan(projectSkin({ ...MINIMAL, attachments: [] }, 0.6, 0.28).length);
    expect(straight.every((face) => Number.isFinite(face.depth))).toBe(true);
  });

  it("shades a palette colour without leaving the byte range", () => {
    expect(shadeHex("#808080", 1)).toBe("#808080");
    expect(shadeHex("#ff0000", 0.5)).toBe("#800000");
    expect(shadeHex("#ffffff", 2)).toBe("#ffffff");
    expect(shadeHex("#000000", 0.2)).toBe("#000000");
  });
});
