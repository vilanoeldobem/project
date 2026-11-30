/** The play track helpers: events, quest routing, the browser's difficulty and the launch panel. */
import { afterEach, describe, expect, it, vi } from "vitest";

import { applyEventIn, STORY_CATALOG } from "@vila/shared/game/quests-v2/catalog";
import { EMPTY_PROGRESS, type Progress } from "@vila/shared/game/progress";

import { loadGameDifficulty, openMinigame, playEvents, recordMinigamePlay, saveGameDifficulty } from "./minigame-play";
import type { Panel } from "./store";

const storage = () => {
  const map = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  });
  return map;
};

afterEach(() => vi.unstubAllGlobals());

describe("minigame play", () => {
  it("remembers a valid difficulty and falls back to normal", () => {
    const map = storage();
    expect(loadGameDifficulty()).toBe("normal");
    saveGameDifficulty("desafio");
    expect(map.get("vila.minigame.difficulty.v1")).toBe("desafio");
    expect(loadGameDifficulty()).toBe("desafio");
    map.set("vila.minigame.difficulty.v1", "turbo");
    expect(loadGameDifficulty()).toBe("normal");
  });

  it("records the first win once and the difficulty event after it", () => {
    let progress: Progress = EMPTY_PROGRESS;
    const record = (missionId: string, eventId: string) => {
      progress = applyEventIn(STORY_CATALOG, progress, missionId, eventId).progress;
    };
    expect(playEvents("sino-afinado", "desafio")).toEqual([
      { missionId: "minigame-sino-afinado", eventId: "win" },
      { missionId: "minigame-sino-afinado", eventId: "win-desafio" },
    ]);
    expect(playEvents("jogo-da-memoria", "calma")[0].missionId).toBe("play-memory");
    expect(playEvents("grade-do-campanario", "desafio")).toEqual([
      { missionId: "minigame-grade-do-campanario", eventId: "win" },
      { missionId: "minigame-grade-do-campanario", eventId: "win-desafio" },
      { missionId: "minigame-grade-do-campanario-desafio", eventId: "win-desafio" },
    ]);
    expect(recordMinigamePlay("sino-afinado", "desafio", record, () => progress)).toBe(25);
    expect(progress.seen["minigame-sino-afinado:win-desafio"]).toBe(true);
    expect(recordMinigamePlay("sino-afinado", "desafio", record, () => progress)).toBe(0);
  });

  it("pays the first win and the desafio mastery of a new game once", () => {
    let progress: Progress = EMPTY_PROGRESS;
    const record = (missionId: string, eventId: string) => {
      progress = applyEventIn(STORY_CATALOG, progress, missionId, eventId).progress;
    };
    expect(recordMinigamePlay("grade-do-campanario", "desafio", record, () => progress)).toBe(55);
    expect(progress.completed["minigame-grade-do-campanario"]).toBe(true);
    expect(progress.completed["minigame-grade-do-campanario-desafio"]).toBe(true);
    expect(recordMinigamePlay("grade-do-campanario", "desafio", record, () => progress)).toBe(0);
  });

  it("advances an active quest waiting on the memory game", () => {
    let progress: Progress = {
      ...EMPTY_PROGRESS,
      completed: { "harness-bells": true },
      seen: { "route-memory-game:accept": true },
    };
    const record = (missionId: string, eventId: string) => {
      progress = applyEventIn(STORY_CATALOG, progress, missionId, eventId).progress;
    };
    recordMinigamePlay("jogo-da-memoria", "calma", record, () => progress);
    expect(progress.seen["route-memory-game:memory-win"]).toBe(true);
  });

  it("opens the memory or the story panel with no quest link", () => {
    const panels: Panel[] = [];
    openMinigame("jogo-da-memoria", (panel) => panels.push(panel));
    openMinigame("lago-dos-reflexos", (panel) => panels.push(panel));
    expect(panels).toEqual([{ kind: "memory" }, { kind: "story-game", gameId: "lago-dos-reflexos" }]);
  });
});
