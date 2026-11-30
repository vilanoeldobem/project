/**
 * Two free celebration cosmetics for mastering the village minigames (IMPL-0038). They are appended to the
 * united catalogue after the book items, so every existing presence index stays stable. Unlock is the usual
 * mission rule: the milestone id must be in `Progress.completed`.
 */
import type { Cosmetic } from "./cosmetics";

export const MINIGAME_COSMETICS: Cosmetic[] = [
  {
    id: "special-minigame-lights",
    slot: "special",
    name: "Luzinhas da Vila",
    unlock: { kind: "mission", missionId: "minigame-marco-15" },
  },
  {
    id: "back-minigame-sash",
    slot: "back",
    name: "Faixa dos Jogos",
    unlock: { kind: "mission", missionId: "minigame-marco-desafio" },
  },
];
