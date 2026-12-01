/** Named palette derivatives used by the premium skins. No free hex values. */
import { shade } from "../color";
import { PALETTE as P } from "../world";

export const S = {
  goldDeep: shade(P.gold, 0.78),
  goldLight: shade(P.gold, 1.18),
  redDeep: shade(P.red, 0.78),
  redBright: shade(P.red, 1.22),
  pineDeep: shade(P.pine, 0.78),
  pineLight: shade(P.pine, 1.28),
  blueNight: shade(P.bulbBlue, 0.55),
  blueDeep: shade(P.bulbBlue, 0.38),
  iceLight: shade(P.ice, 1.18),
  iceDeep: shade(P.ice, 0.78),
  snowDeep: P.snowDeep,
  woodLight: shade(P.wood, 1.18),
  woodDark: shade(P.wood, 0.78),
  furLight: shade(P.wood, 1.45),
  furDark: shade(P.wood, 0.62),
  creamShade: shade(P.cream, 0.9),
  stoneWarm: shade(P.stone, 0.95),
  stoneDeep: shade(P.stoneDark, 0.72),
  coalLight: shade(P.coal, 1.35),
  rose: shade(P.red, 1.5),
  skinLight: shade(P.skin, 1.18),
  skinDeep: shade(P.skin, 0.78),
} as const;
