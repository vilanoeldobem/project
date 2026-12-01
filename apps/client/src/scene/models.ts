/** Code-generated voxel models: [x, y, z, colour]. Origin on the ground, model centred. */
import { darkenHex, type Appearance } from "@vila/shared/game/appearance";
import { DEFAULT_LOOK, type Look, SLOTS } from "@vila/shared/game/cosmetics";
import type { FullSkinDefinition, FullSkinRig, SkinAttachment } from "@vila/shared/game/full-skins";
import { PALETTE as P } from "@vila/shared/game/world";

import { applyLayer, backLayer, blouseBase, dressOverlay, faceLayer, handLayer, helmetLayer, pantsVoxels, shoesVoxels, specialLayer } from "./gen/cosmetics";
import { cosmeticLayerV2, cosmeticTargetV2 } from "./gen/cosmetics-v2";
import { dedupe } from "./gen/parts";

export type Voxel = [number, number, number, string];

/** Snow resting on pine layers (own colour so it sways together with the foliage). */
export const PINE_SNOW = "#EEF3F7";
export const BULBS = [P.gold, P.bulbRed, P.bulbGreen, P.bulbBlue];
export const SWAY = [P.pineDark, P.pineLight, PINE_SNOW];

function box(v: Voxel[], x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: string) {
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) v.push([x, y, z, c]);
}

/** Central Christmas tree: layered pine, snow on exposed tops, coloured bulbs, red ornaments, star. */
export function tree(): Voxel[] {
  const v: Voxel[] = [];
  for (let y = 0; y < 2; y++) v.push([0, y, 0, P.trunk]);
  const layers = [4, 4, 3, 3, 2, 2, 1, 1, 0];
  layers.forEach((r, i) => {
    const y = 2 + i;
    const above = layers[i + 1] ?? -1;
    for (let x = -r; x <= r; x++)
      for (let z = -r; z <= r; z++) {
        const d2 = x * x + z * z;
        if (d2 > r * r + r) continue;
        const edge = d2 >= (r - 0.5) * (r - 0.5);
        const ornament = edge && (x * 7 + z * 13 + y * 5) % 9 === 0;
        const light = edge && !ornament && (x * 3 + z * 5 + y) % 7 === 0;
        const snowy = !edge && d2 > above * above + above && (x * 5 + z * 3 + y) % 3 === 0;
        const c = ornament
          ? P.red
          : light
            ? BULBS[Math.abs(x * 11 + z * 7 + y * 3) % BULBS.length]
            : snowy
              ? P.snow
              : i % 2
                ? "#2F6B4F"
                : "#3D7F5B";
        v.push([x, y, z, c]);
      }
  });
  const top = 2 + layers.length;
  for (const [x, y] of [[0, 0], [0, 1], [0, 2], [-1, 1], [1, 1]] as const) v.push([x, top + y, 0, P.gold]);
  return v;
}

/** Snowy pine (two sizes). Foliage and its snow sway with the wind; the trunk does not. */
export function pine(tall = false): Voxel[] {
  const v: Voxel[] = [];
  const trunk = tall ? 2 : 1;
  for (let y = 0; y < trunk; y++) v.push([0, y, 0, P.trunk]);
  const layers = tall ? [3, 3, 2, 2, 2, 1, 1, 0, 0] : [2, 2, 1, 1, 0, 0];
  layers.forEach((r, i) => {
    const y = trunk + i;
    const above = layers[i + 1] ?? -1;
    for (let x = -r; x <= r; x++)
      for (let z = -r; z <= r; z++) {
        const d2 = x * x + z * z;
        if (d2 > r * r + r * 0.5) continue;
        const exposed = d2 > above * above + above * 0.5 || i === layers.length - 1;
        // Snow on a third of the exposed boughs (IMPL-0030: an accent, the pine stays green).
        v.push([x, y, z, exposed && (((x + 2 * z + i) % 3) + 3) % 3 === 0 ? PINE_SNOW : i % 2 ? P.pineLight : P.pineDark]);
      }
  });
  return v;
}

/** Street lamp (draw with size 0.5): dark pole, warm lantern, small wreath, snow cap. */
export function lamp(): Voxel[] {
  const v: Voxel[] = [];
  for (let y = 0; y < 6; y++) v.push([0, y, 0, P.pine]);
  v.push([0, 6, 0, P.gold], [0, 7, 0, P.pine], [0, 8, 0, P.snow]);
  // Wreath facing +z at mid height.
  for (const [x, y] of [[-1, 3], [1, 3], [0, 2], [0, 4], [-1, 4], [1, 2]] as const) v.push([x, y, 1, P.pineLight]);
  v.push([0, 2, 1, P.red]);
  return v;
}

export function bench(): Voxel[] {
  return [[-1, 0, 0, P.trunk], [1, 0, 0, P.trunk], [-1, 1, 0, P.wood], [0, 1, 0, P.snowShade], [1, 1, 0, P.wood]];
}

/** "Available lot" sign plus low corner posts, snow on top. Lot front is local +z. */
export function lotMarker(): Voxel[] {
  const v: Voxel[] = [];
  for (const [x, z] of [[-3, -3], [3, -3], [-3, 3], [3, 3]] as const) v.push([x, 0, z, P.cream], [x, 1, z, P.snow]);
  v.push([0, 0, 2, P.trunk], [0, 1, 2, P.trunk]);
  for (let x = -1; x <= 1; x++) v.push([x, 2, 2, P.cream], [x, 3, 2, P.snow]);
  v.push([0, 4, 2, P.red]);
  return v;
}

/** Snowman (draw with size 0.4). Front = +z. */
export function snowman(): Voxel[] {
  const v: Voxel[] = [];
  const ball = (cy: number, r: number) => {
    for (let x = -r; x <= r; x++)
      for (let y = -r; y <= r; y++)
        for (let z = -r; z <= r; z++)
          if (x * x + y * y + z * z <= r * r + 0.5) v.push([x, cy + y, z, (x + y + z) % 4 === 0 ? P.snowShade : P.snow]);
  };
  ball(2, 2);
  ball(5, 1.5);
  ball(7, 1);
  v.push([-1, 7, 1.6, P.coal], [1, 7, 1.6, P.coal], [0, 7, 2, P.carrot], [0, 6.6, 2.4, P.carrot]);
  v.push([0, 5, 1.6, P.coal], [0, 4, 1.8, P.coal], [0, 2, 2.2, P.coal]);
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) v.push([x, 6, z, P.red]); // scarf
  v.push([1, 5, 1.6, P.red]);
  box(v, -1, 1, 8, 9, -1, 1, P.coal); // hat
  for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) if (Math.abs(x) === 2 || Math.abs(z) === 2) v.push([x, 8, z, P.coal]);
  return v;
}

/** Parked sleigh with a gift sack (draw with size 0.5). Faces +x. */
export function sleigh(): Voxel[] {
  const v: Voxel[] = [];
  for (let x = -3; x <= 4; x++) v.push([x, 0, -2, P.gold], [x, 0, 2, P.gold]); // runners
  v.push([5, 1, -2, P.gold], [5, 1, 2, P.gold]);
  box(v, -3, 3, 1, 1, -2, 2, P.red); // floor
  box(v, -3, -3, 2, 4, -2, 2, P.red); // back
  box(v, -3, 3, 2, 2, -2, -2, P.red); // sides
  box(v, -3, 3, 2, 2, 2, 2, P.red);
  for (let x = -3; x <= 3; x++) v.push([x, 3, -2, P.gold], [x, 3, 2, P.gold]);
  box(v, 3, 3, 2, 3, -2, 2, P.red); // front
  box(v, -2, -1, 2, 4, -1, 1, P.wood); // sack
  v.push([-2, 5, 0, P.gold]);
  box(v, 0, 1, 2, 2, -1, 1, P.pineLight);
  v.push([0, 3, 0, P.red], [1, 3, 0, P.bulbBlue], [0, 4, 0, P.gold]);
  // Snow on the seat edges.
  v.push([-3, 5, -1, P.snow], [-3, 5, 1, P.snow], [-3, 5, 0, P.snow]);
  return v;
}

/** Reindeer (draw with size 0.35). Faces +x. */
export function reindeer(): Voxel[] {
  const v: Voxel[] = [];
  const fur = "#8B5B41", light = "#C9A27E", antler = "#E6D2B0";
  for (const x of [-2, 2]) for (const z of [-1, 1]) box(v, x, x, 0, 3, z, z, fur); // legs
  box(v, -3, 3, 4, 6, -1, 1, fur); // body
  box(v, -2, 2, 4, 4, -1, 1, light); // belly
  box(v, 3, 4, 7, 9, 0, 0, fur); // neck
  box(v, 4, 6, 9, 10, -1, 1, fur); // head
  v.push([7, 9, 0, P.coal], [5, 10, -1.6, P.coal], [5, 10, 1.6, P.coal]);
  for (const z of [-1, 1]) v.push([4, 11, z, antler], [4, 12, z, antler], [3, 13, z * 2, antler], [5, 13, z * 2, antler], [4, 13, z, antler]);
  v.push([-4, 6, 0, light]); // tail
  box(v, -1, 1, 7, 7, -1, 1, P.red); // harness
  v.push([0, 7, 2, P.gold]);
  return v;
}

/** Avatar voxel size and the pivot heights (world units) of its animated limbs. */
export const AVATAR_SIZE = 0.3;
export const HIP_Y = 3 * AVATAR_SIZE;
export const SHOULDER_Y = 6 * AVATAR_SIZE;

/** Walk cycle shared by the local and remote avatars: limb swing (rad) and body lift (units). */
export const walkSwing = (phase: number, run: number) => Math.sin(phase) * 0.75 * run;
export const walkLift = (phase: number, run: number) => Math.abs(Math.sin(phase)) * 0.09 * run;

export interface AvatarAttachment {
  id: string;
  voxels: Voxel[];
  size: number;
  /** World units, same frame as the body. */
  pivot: [number, number, number];
  parent: "head" | "torso";
  animation: SkinAttachment["animation"];
  phase: number;
  mirror?: boolean;
}

/** Six articulated segments plus up to three animated attachments. */
export interface AvatarRig {
  head: Voxel[];
  torso: Voxel[];
  legL: Voxel[];
  legR: Voxel[];
  armL: Voxel[];
  armR: Voxel[];
  attachments: AvatarAttachment[];
  size: number;
  rig: FullSkinRig;
}

export const BASE_RIG: FullSkinRig = {
  headY: 6 * AVATAR_SIZE, hipY: HIP_Y, shoulderY: SHOULDER_Y,
  legLX: -AVATAR_SIZE, legRX: AVATAR_SIZE, armLX: -2 * AVATAR_SIZE, armRX: 2 * AVATAR_SIZE,
};

/**
 * Avatar split into body and four limbs so it can walk (draw with AVATAR_SIZE). Front = +z. The look (ten
 * P08 slots, IMPL-0027) is painted onto the base body: blouse and trousers/limbs, shoes, an optional dress,
 * helmet, back, face, hands and a special effect (IMPL-0010; catalogue PROPOSTA). The default look is the
 * original red coat, blue trousers, brown boots and Santa hat. Avatar editor: P07 (DEC-032).
 *
 * Without `appearance` the body is exactly the original one (remote visitors and the geometry tests call it
 * that way). With it, the base head, hair, skin, eyes and facial hair are drawn before the cosmetic layers:
 * this is the player's own appearance, stored in this browser only.
 */
export function avatarParts(look: Look = DEFAULT_LOOK, appearance?: Appearance): AvatarRig {
  const skin = appearance?.skin ?? P.skin;
  let body: Voxel[] = appearance ? dedupe(appearanceVoxels(appearance)) : [];
  if (!appearance) {
    box(body, -1, 1, 6, 8, -1, 1, P.skin); // head
    body.push([-1, 7, 1.5, "#1D2B27"], [1, 7, 1.5, "#1D2B27"]); // eyes
  }
  const blouse = blouseBase(look.blouse);
  body = dedupe([...body, ...blouse.torso.map(([x, y, z, c]): Voxel => [x, y + 3, z, c])]);
  const legs = pantsVoxels(look.pants);
  const legL = shoesVoxels(look.shoes, legs);
  const legR = shoesVoxels(look.shoes, legs);
  const arm = (sleeve: string, cuff: string): Voxel[] => [[0, -3, 0, skin], [0, -2, 0, cuff], [0, -1, 0, sleeve]];
  let armL = arm(blouse.sleeve, blouse.cuff);
  let armR = arm(blouse.sleeve, blouse.cuff);
  const dress = dressOverlay(look.dress);
  if (dress) {
    body = dedupe([...body, ...dress.torso, ...dress.skirt]);
    armL = arm(dress.sleeve, dress.sleeve);
    armR = arm(dress.sleeve, dress.sleeve);
  }
  body = applyLayer(body, helmetLayer(look.helmet));
  body = applyLayer(body, backLayer(look.back));
  body = applyLayer(body, faceLayer(look.face));
  body = applyLayer(body, specialLayer(look.special));
  armL = applyLayer(armL, handLayer(look.handLeft));
  armR = applyLayer(armR, handLayer(look.handRight));
  // A v2 catalogue id has no v1 branch: its layer is applied whole (body or one arm). The book model covers the
  // base part it replaces, inside the 40-voxel/140-face budget.
  for (const slot of SLOTS) {
    const id = look[slot];
    const layer = cosmeticLayerV2(id);
    if (!layer) continue;
    const target = cosmeticTargetV2(id);
    if (target === "armLeft") armL = applyLayer(armL, layer);
    else if (target === "armRight") armR = applyLayer(armR, layer);
    else body = applyLayer(body, layer);
  }
  const clean = dedupe(body);
  return {
    head: dedupe(clean.filter((v) => v[1] >= 6).map(([x, y, z, c]) => [x, y - 6, z, c] as Voxel)),
    torso: dedupe(clean.filter((v) => v[1] < 6)),
    legL: dedupe(legL), legR: dedupe(legR), armL: dedupe(armL), armR: dedupe(armR),
    attachments: [], size: AVATAR_SIZE, rig: BASE_RIG,
  };
}

/** Converts one validated full-skin definition into the render rig; no shared cosmetic layer is applied. */
export function fullSkinRig(def: FullSkinDefinition): AvatarRig {
  const part = (list: FullSkinDefinition["parts"][keyof FullSkinDefinition["parts"]]): Voxel[] =>
    dedupe(list.map(([x, y, z, c]) => [x, y, z, c] as Voxel));
  return {
    head: part(def.parts.head), torso: part(def.parts.torso),
    legL: part(def.parts.legL), legR: part(def.parts.legR), armL: part(def.parts.armL), armR: part(def.parts.armR),
    attachments: def.attachments.map((a) => ({
      id: a.id, voxels: dedupe(a.voxels.map(([x, y, z, c]) => [x, y, z, c] as Voxel)), size: a.size,
      pivot: a.pivot, parent: a.parent ?? "torso", animation: a.animation, phase: a.phase ?? 0, ...(a.mirror ? { mirror: true } : {}),
    })),
    size: def.size, rig: def.rig,
  };
}

/** The full skin wins completely; otherwise the ordinary look/appearance rig is composed. */
export function avatarRig(look: Look, appearance: Appearance | undefined, fullSkin: FullSkinDefinition | null): AvatarRig {
  return fullSkin ? fullSkinRig(fullSkin) : avatarParts(look, appearance);
}

/** Head, hair, eyes, beard and mustache of one appearance, in avatar voxels (before the cosmetic layers). */
function appearanceVoxels(a: Appearance): Voxel[] {
  const v: Voxel[] = [];
  for (let x = -1; x <= 1; x++)
    for (let y = 6; y <= 8; y++)
      for (let z = -1; z <= 1; z++) {
        // "Redondo" cuts the four vertical corners of the head; the other bases keep the full cube.
        if (a.base === "round" && Math.abs(x) === 1 && Math.abs(z) === 1) continue;
        v.push([x, y, z, a.skin]);
      }
  if (a.base === "jaw") for (let x = -1; x <= 1; x++) v.push([x, 6, 2, a.skin]); // chin slab
  v.push([-1, 7, 1.5, a.eyes], [1, 7, 1.5, a.eyes]);
  // Hair: a top layer and the back of the head, below a hat and visible at its sides.
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) v.push([x, 9, z, a.hairColor]);
  for (let x = -1; x <= 1; x++) for (let y = 7; y <= 8; y++) v.push([x, y, -2, a.hairColor]);
  if (a.hair === "curly") {
    const shade = darkenHex(a.hairColor);
    for (const x of [-2, 2]) for (let y = 7; y <= 8; y++) for (let z = -1; z <= 1; z++) v.push([x, y, z, (y + z) % 2 === 0 ? a.hairColor : shade]);
  }
  if (a.hair === "long") for (let x = -1; x <= 1; x++) for (let y = 4; y <= 6; y++) v.push([x, y, -2, a.hairColor]);
  // Facial hair, painted over the lower face (the mustache last, so both read when both are on).
  if (a.beard) {
    for (let x = -1; x <= 1; x++) v.push([x, 5, 1.5, a.hairColor]);
    for (const x of [-1, 1]) v.push([x, 6, 1.5, a.hairColor]);
  }
  if (a.mustache) for (let x = -1; x <= 1; x++) v.push([x, 6, 1.5, a.hairColor]);
  return v;
}
