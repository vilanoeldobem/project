/** Native premium full-body skins and their immutable references. */
import { ARCANE_SNOWMAN } from "./kit-arcane-snowman";
import { CELESTIAL_REINDEER } from "./kit-celestial-reindeer";
import { FROST_GUARDIAN } from "./kit-frost-guardian";
import { IMPERIAL_NUTCRACKER } from "./kit-imperial-nutcracker";
import { ROYAL_ELF } from "./kit-royal-elf";
import type { FullSkinDefinition, FullSkinRef } from "./types";

export * from "./types";

export const NATIVE_FULL_SKINS: readonly FullSkinDefinition[] = [
  ROYAL_ELF,
  IMPERIAL_NUTCRACKER,
  FROST_GUARDIAN,
  ARCANE_SNOWMAN,
  CELESTIAL_REINDEER,
];

const NATIVE = new Map(NATIVE_FULL_SKINS.map((skin) => [skin.slug, skin]));

export const nativeFullSkin = (slug: string): FullSkinDefinition | null => NATIVE.get(slug) ?? null;

export const NATIVE_FULL_SKIN_REFS: Readonly<Record<string, FullSkinRef>> = Object.fromEntries(
  NATIVE_FULL_SKINS.map((skin) => [skin.slug, { slug: skin.slug, hash: "native" }])
);
