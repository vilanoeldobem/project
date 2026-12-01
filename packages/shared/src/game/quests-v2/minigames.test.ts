/** The fifteen minigames, their village binding, the play XP and the mastery milestones. */
import { describe, expect, it } from "vitest";

import { EMPTY_PROGRESS, type Progress } from "../progress";
import { NPCS } from "../world";
import { isUnlockedIn } from "../cosmetics-v2";
import { COSMETICS_V2 } from "../cosmetics-v2";
import { LIFE_NAMES } from "../life-dialogue";
import { applyEventIn, STORY_CATALOG } from "./catalog";
import {
  MINIGAME_MILESTONES,
  MINIGAME_PLAY_MISSIONS,
  MINIGAMES,
  gameById,
  minigameCounters,
  minigameForInteraction,
  type MinigameId,
} from "./minigames";
import { STORY_WORLD } from "./world";

const win = (p: Progress, id: MinigameId, eventId = "win") =>
  applyEventIn(STORY_CATALOG, p, gameById(id)!.playMissionId, eventId).progress;

describe("minigames", () => {
  it("has eighteen unique ids and keeps the memory event", () => {
    expect(MINIGAMES).toHaveLength(18);
    expect(new Set(MINIGAMES.map((game) => game.id)).size).toBe(18);
    expect(MINIGAMES.find((game) => game.id === "jogo-da-memoria")?.eventId).toBe("memory-win");
  });

  it("never times a game and always offers the skip after three attempts", () => {
    for (const game of MINIGAMES) {
      expect(game.timed).toBe(false);
      expect(game.skipAfterAttempts).toBe(3);
      expect(game.difficulties).toEqual(["calma", "normal", "desafio"]);
      expect(game.eventId.length).toBeGreaterThan(0);
    }
  });

  it("binds every game to a place, a host and a play mission", () => {
    for (const game of MINIGAMES) {
      expect(game.locationId, game.id).not.toBe("");
      expect(game.locationLabel, game.id).not.toBe("");
      expect(game.hostName, game.id).not.toBe("");
      expect(game.hostRole, game.id).not.toBe("");
      expect(game.flavor.length, game.id).toBeGreaterThan(10);
      expect(["memoria", "musica", "logica", "oficina", "natureza", "enigmas"]).toContain(game.category);
      expect(game.playMissionId, game.id).toBe(game.id === "jogo-da-memoria" ? "play-memory" : `minigame-${game.id}`);
      expect(game.playXp, game.id).toBe(game.id === "jogo-da-memoria" ? 40 : ["grade-do-campanario", "torres-do-campanario", "pintura-por-numeros"].includes(game.id) ? 30 : 25);
    }
  });

  it("names a host that exists in the village cast or the story cast", () => {
    const known = new Set<string>([
      ...NPCS.map((npc) => `${npc.name}|${npc.role}`),
      ...STORY_WORLD.npcs.map((npc) => `${npc.name}|${npc.role}`),
      ...Object.values(LIFE_NAMES).filter((who): who is NonNullable<typeof who> => Boolean(who)).map((who) => `${who.name}|${who.role}`),
    ]);
    for (const game of MINIGAMES) expect(known.has(`${game.hostName}|${game.hostRole}`), game.id).toBe(true);
  });

  it("has one first-win mission per game and one mastery mission per new difficulty", () => {
    expect(MINIGAME_PLAY_MISSIONS).toHaveLength(26);
    expect(new Set(MINIGAME_PLAY_MISSIONS.map((mission) => mission.id)).size).toBe(26);
    expect(MINIGAME_PLAY_MISSIONS.some((mission) => mission.id === "play-memory")).toBe(false);
    expect(MINIGAME_PLAY_MISSIONS.every((mission) => mission.track === "play" && mission.target === 1)).toBe(true);
    const firstWins = MINIGAME_PLAY_MISSIONS.filter((mission) => !/-calma$|-normal$|-desafio$/.test(mission.id));
    expect(firstWins).toHaveLength(17);
    expect(firstWins.every((mission) => mission.xp === 25 || mission.id === "minigame-grade-do-campanario" || mission.id === "minigame-torres-do-campanario" || mission.id === "minigame-pintura-por-numeros")).toBe(true);
    for (const game of ["grade-do-campanario", "torres-do-campanario", "pintura-por-numeros"]) {
      expect(MINIGAME_PLAY_MISSIONS.filter((mission) => mission.id.startsWith(`minigame-${game}-`)).map((mission) => mission.xp)).toEqual([10, 15, 25]);
    }
    expect(MINIGAME_MILESTONES.map((milestone) => [milestone.id, milestone.counterKey, milestone.threshold, milestone.xp])).toEqual([
      ["minigame-marco-5", "minigame-wins", 5, 50],
      ["minigame-marco-10", "minigame-wins", 10, 75],
      ["minigame-marco-15", "minigame-wins", 15, 120],
      ["minigame-marco-desafio", "minigame-challenge-wins", 5, 100],
      ["minigame-marco-18", "minigame-wins", 18, 150],
      ["minigame-marco-desafio-10", "minigame-challenge-wins", 10, 100],
    ]);
    expect(MINIGAME_MILESTONES.map((milestone) => milestone.reward)).toEqual([
      null,
      null,
      { kind: "cosmetic", cosmeticId: "special-minigame-lights" },
      { kind: "cosmetic", cosmeticId: "back-minigame-sash" },
      null,
      null,
    ]);
  });
});

describe("play XP and mastery", () => {
  it("grants the first win once and records the difficulty event without XP again", () => {
    let p = EMPTY_PROGRESS;
    p = win(p, "sino-afinado");
    expect(p.xp).toBe(25);
    const repeated = applyEventIn(STORY_CATALOG, p, "minigame-sino-afinado", "win");
    expect(repeated.progress).toBe(p);
    p = win(p, "sino-afinado", "win-calma");
    expect(p.xp).toBe(25);
    expect(p.seen["minigame-sino-afinado:win-calma"]).toBe(true);
    expect(minigameCounters(p)["minigame-challenge-wins"]).toBe(0);
  });

  it("pays the new game first win and each mastery difficulty once", () => {
    let p = applyEventIn(STORY_CATALOG, EMPTY_PROGRESS, "minigame-grade-do-campanario", "win").progress;
    expect(p.xp).toBe(30);
    p = applyEventIn(STORY_CATALOG, p, "minigame-grade-do-campanario", "win-normal").progress;
    expect(p.xp).toBe(30);
    p = applyEventIn(STORY_CATALOG, p, "minigame-grade-do-campanario-normal", "win-normal").progress;
    expect(p.xp).toBe(45);
    expect(applyEventIn(STORY_CATALOG, p, "minigame-grade-do-campanario-normal", "win-normal").progress).toBe(p);
    p = applyEventIn(STORY_CATALOG, p, "minigame-grade-do-campanario-calma", "win-calma").progress;
    expect(p.xp).toBe(55);
    p = applyEventIn(STORY_CATALOG, p, "minigame-grade-do-campanario-desafio", "win-desafio").progress;
    expect(p.xp).toBe(80);
  });

  it("accepts a mastery mission only with its own difficulty", () => {
    const mission = "minigame-grade-do-campanario-desafio";
    for (const eventId of ["win", "win-calma", "win-normal"]) {
      expect(applyEventIn(STORY_CATALOG, EMPTY_PROGRESS, mission, eventId).progress).toBe(EMPTY_PROGRESS);
    }
    const done = applyEventIn(STORY_CATALOG, EMPTY_PROGRESS, mission, "win-desafio");
    expect(done.progress.xp).toBe(25);
    expect(done.progress.completed[mission]).toBe(true);
  });

  it("settles five and ten distinct wins, then all eighteen and the challenge", () => {
    const five = ["sino-afinado", "fio-do-tempo", "treno-na-neve", "coro-dos-nomes", "mapa-das-estrelas"] as const;
    const ten = [...five, "lago-dos-reflexos", "ponte-das-pegadas", "forno-da-memoria", "jardim-das-estacoes", "oficina-dos-presentes"] as const;
    let p = EMPTY_PROGRESS;
    for (const id of five) p = win(p, id);
    expect(p.xp).toBe(125 + 50);
    expect(p.completed["minigame-marco-5"]).toBe(true);
    for (const id of five) p = win(p, id, "win-desafio");
    expect(p.xp).toBe(125 + 50 + 100);
    expect(p.completed["minigame-marco-desafio"]).toBe(true);

    let all = EMPTY_PROGRESS;
    for (const game of MINIGAMES) all = win(all, game.id);
    expect(all.xp).toBe(875);
    expect(all.completed["minigame-marco-5"]).toBe(true);
    expect(all.completed["minigame-marco-10"]).toBe(true);
    expect(all.completed["minigame-marco-15"]).toBe(true);
    for (const id of ten) all = win(all, id, "win-desafio");
    expect(all.xp).toBe(1075);
    expect(all.completed["minigame-marco-desafio"]).toBe(true);
    expect(all.completed["minigame-marco-desafio-10"]).toBe(true);
  });

  it("unlocks the two free cosmetics only with their milestones", () => {
    const lights = COSMETICS_V2.find((item) => item.id === "special-minigame-lights")!;
    const sash = COSMETICS_V2.find((item) => item.id === "back-minigame-sash")!;
    expect(isUnlockedIn(COSMETICS_V2, lights, EMPTY_PROGRESS)).toBe(false);
    expect(isUnlockedIn(COSMETICS_V2, sash, EMPTY_PROGRESS)).toBe(false);
    expect(isUnlockedIn(COSMETICS_V2, lights, { ...EMPTY_PROGRESS, completed: { "minigame-marco-15": true } })).toBe(true);
    expect(isUnlockedIn(COSMETICS_V2, sash, { ...EMPTY_PROGRESS, completed: { "minigame-marco-desafio": true } })).toBe(true);
  });
});

describe("story interaction mapping", () => {
  it("maps every current minigame interaction to one game", () => {
    const interactions = STORY_WORLD.interactions.filter((interaction) => interaction.kind === "minigame");
    expect(interactions.length).toBe(25);
    for (const interaction of interactions) expect(minigameForInteraction(interaction), interaction.id).toBeDefined();
  });

  it("names the memory, trenó and fio labels and the three singing aliases", () => {
    expect(minigameForInteraction({ id: "play-memory-toy-test", label: "Jogar Jogo da Memória" })?.id).toBe("jogo-da-memoria");
    expect(minigameForInteraction({ id: "play-treno-na-neve", label: "Jogar Trenó na Neve" })?.id).toBe("treno-na-neve");
    expect(minigameForInteraction({ id: "b10-r1-07-fio", label: "Jogar Fio do Tempo" })?.id).toBe("fio-do-tempo");
    for (const id of ["sing-brasa-calm", "sing-brasa-again", "sing-lake-echo"]) {
      expect(minigameForInteraction({ id, label: "Cantar com Brasa" })?.id).toBe("coro-dos-nomes");
    }
    expect(minigameForInteraction({ id: "unknown", label: "Interagir" })).toBeUndefined();
  });
});
