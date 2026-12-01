/**
 * The fifteen village anchors of the minigames (IMPL-0038). Each point stands on the street in front of an
 * existing place, offset along the street so the place's own action stays reachable at its front. The table is
 * the only source of anchor coordinates; the scene ring, the HUD's Nearby target and the browser verifier read it.
 */
import { MINIGAMES, type MinigameId } from "./quests-v2/minigames";
import { POND, SHOPS, SITES } from "./world";

const round2 = (value: number) => Math.round(value * 100) / 100;

export interface MinigameSite {
  gameId: MinigameId;
  locationId: string;
  point: { x: number; z: number };
}

const gameOf = (gameId: MinigameId) => {
  const game = MINIGAMES.find((entry) => entry.id === gameId);
  if (!game) throw new Error(`missing minigame ${gameId}`);
  return game;
};

const siteOf = (id: string) => {
  const site = SITES.find((entry) => entry.id === id);
  if (!site) throw new Error(`missing site ${id}`);
  return site;
};

const shopOf = (id: string) => {
  const shop = SHOPS.find((entry) => entry.id === id);
  if (!shop) throw new Error(`missing shop ${id}`);
  return shop;
};

/** A point on the street tangent of a place, `along` units to one side of its front. */
const streetPoint = (front: { x: number; z: number }, facing: number, along: number) => ({
  x: round2(front.x + along * Math.cos(facing)),
  z: round2(front.z - along * Math.sin(facing)),
});

const at = (gameId: MinigameId, point: { x: number; z: number }): MinigameSite => {
  const game = gameOf(gameId);
  return { gameId, locationId: game.locationId, point: { x: round2(point.x), z: round2(point.z) } };
};

export const MINIGAME_SITES: readonly MinigameSite[] = [
  at("jogo-da-memoria", streetPoint(shopOf("shop-02").door, shopOf("shop-02").facing, 2.2)),
  at("sino-afinado", streetPoint(siteOf("square-01").front, siteOf("square-01").facing, -2.2)),
  at("fio-do-tempo", streetPoint(shopOf("shop-03").door, shopOf("shop-03").facing, 2.2)),
  at("treno-na-neve", streetPoint(siteOf("civic-09").front, siteOf("civic-09").facing, 6.0)),
  at("coro-dos-nomes", streetPoint(siteOf("park-02").front, siteOf("park-02").facing, -2.2)),
  at("mapa-das-estrelas", streetPoint(siteOf("park-01").front, siteOf("park-01").facing, -2.2)),
  at("lago-dos-reflexos", { x: POND.x - 3.25, z: POND.z + 3.25 }),
  at("ponte-das-pegadas", streetPoint(siteOf("civic-04").front, siteOf("civic-04").facing, -2.2)),
  at("forno-da-memoria", streetPoint(siteOf("civic-02").front, siteOf("civic-02").facing, -2.2)),
  at("jardim-das-estacoes", streetPoint(siteOf("park-03").front, siteOf("park-03").facing, -2.2)),
  at("oficina-dos-presentes", streetPoint(shopOf("shop-01").door, shopOf("shop-01").facing, 2.2)),
  at("correio-do-polo", { x: 10, z: 14 }),
  at("lanternas-da-praca", streetPoint(siteOf("square-02").front, siteOf("square-02").facing, -2.2)),
  at("balanca-da-feira", { x: 18.3, z: 0 }),
  at("mosaico-do-coreto", streetPoint(siteOf("park-02").front, siteOf("park-02").facing, 3.2)),
  at("grade-do-campanario", streetPoint(siteOf("square-01").front, siteOf("square-01").facing, -5.2)),
  at("torres-do-campanario", streetPoint(siteOf("square-01").front, siteOf("square-01").facing, -6.0)),
  at("pintura-por-numeros", streetPoint(shopOf("shop-01").door, shopOf("shop-01").facing, 2.8)),
];
