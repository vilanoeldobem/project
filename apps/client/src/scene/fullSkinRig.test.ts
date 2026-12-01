import { describe, expect, it } from "vitest";

import { DEFAULT_APPEARANCE } from "@vila/shared/game/appearance";
import { DEFAULT_LOOK } from "@vila/shared/game/cosmetics";
import { ROYAL_ELF } from "@vila/shared/game/full-skins/kit-royal-elf";

import { avatarParts, avatarRig, fullSkinRig } from "./models";

describe("full-body skin rig", () => {
  it("replaces the whole avatar with six non-empty segments and its attachments", () => {
    const rig = fullSkinRig(ROYAL_ELF);
    for (const part of [rig.head, rig.torso, rig.legL, rig.legR, rig.armL, rig.armR]) expect(part.length).toBeGreaterThan(0);
    expect(rig.size).toBe(0.15);
    expect(rig.rig.headY).toBe(1.8);
    expect(rig.attachments).toHaveLength(3);
    expect(rig.attachments.map((a) => a.parent)).toContain("head");
    const worn = avatarRig(DEFAULT_LOOK, DEFAULT_APPEARANCE, ROYAL_ELF);
    expect(worn).toEqual(rig);
    // No cosmetic layer survives a full-body replacement.
    expect(worn.head.some((v) => v[3] === DEFAULT_APPEARANCE.eyes)).toBe(false);
  });

  it("keeps the ordinary rig at six non-empty segments", () => {
    const base = avatarParts(DEFAULT_LOOK, DEFAULT_APPEARANCE);
    expect(base.attachments).toEqual([]);
    expect(base.size).toBe(0.3);
    for (const part of [base.head, base.torso, base.legL, base.legR, base.armL, base.armR]) expect(part.length).toBeGreaterThan(0);
  });
});
