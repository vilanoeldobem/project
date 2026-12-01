/**
 * The play track of the village minigames (IMPL-0038): first-win events, quest routing and the browser's
 * difficulty preference. Pure helpers except for localStorage and the event bus; the panels own the UI.
 */
import type { Progress } from "@vila/shared/game/progress";
import { activeQuestsIn, catalogFor, questStateIn } from "@vila/shared/game/quests-v2/catalog";
import { gameById, minigameForInteraction, type MinigameEventId, type MinigameId } from "@vila/shared/game/quests-v2/minigames";
import { STORY_WORLD } from "@vila/shared/game/quests-v2/world";

import { events } from "./events";
import type { Difficulty } from "./story-games";
import type { Panel } from "./store";

const DIFFICULTY_KEY = "vila.minigame.difficulty.v1";

export const loadGameDifficulty = (): Difficulty => {
  try {
    const value = localStorage.getItem(DIFFICULTY_KEY);
    return value === "calma" || value === "normal" || value === "desafio" ? value : "normal";
  } catch {
    return "normal";
  }
};

export const saveGameDifficulty = (difficulty: Difficulty): void => {
  try {
    localStorage.setItem(DIFFICULTY_KEY, difficulty);
  } catch {
    /* storage unavailable: the choice lasts for this session */
  }
};

/** The events of one win: the first-win event, its difficulty event and, for the new games, the mastery mission. */
export const playEvents = (gameId: MinigameId, difficulty: Difficulty): { missionId: string; eventId: MinigameEventId }[] => {
  const game = gameById(gameId);
  if (!game) return [];
  const events: { missionId: string; eventId: MinigameEventId }[] = [
    { missionId: game.playMissionId, eventId: "win" },
    { missionId: game.playMissionId, eventId: `win-${difficulty}` as MinigameEventId },
  ];
  if (game.masteryXp?.[difficulty] !== undefined) {
    events.push({
      missionId: `minigame-${game.id}-${difficulty}`,
      eventId: `win-${difficulty}` as MinigameEventId,
    });
  }
  return events;
};

/**
 * Records a win outside a quest and advances every active quest waiting on the same game. Returns the XP the
 * progress actually gained (0 when the first-win reward was already received). Skip never calls this.
 */
export function recordMinigamePlay(
  gameId: MinigameId,
  difficulty: Difficulty,
  record: (missionId: string, eventId: string) => void,
  progress: () => Progress
): number {
  const before = progress();
  for (const event of playEvents(gameId, difficulty)) record(event.missionId, event.eventId);
  const catalog = catalogFor(true, true);
  for (const interaction of STORY_WORLD.interactions) {
    if (interaction.kind !== "minigame") continue;
    if (minigameForInteraction(interaction)?.id !== gameId) continue;
    const current = progress();
    if (questStateIn(catalog, current, interaction.questId) !== "active") continue;
    if (current.seen[`${interaction.questId}:${interaction.id}`]) continue;
    record(interaction.questId, interaction.id);
  }
  // The v1 memory quests list the game's own `memory-win` event instead of a story interaction.
  if (gameId === "jogo-da-memoria") {
    for (const quest of activeQuestsIn(catalog, progress())) {
      if (quest.objectiveType !== "minigame" || !quest.objectiveEventIds.includes("memory-win")) continue;
      if (progress().seen[`${quest.id}:memory-win`]) continue;
      record(quest.id, "memory-win");
    }
  }
  return progress().xp - before.xp;
}

/** Opens a game from the P09 catalogue or from a village anchor; the panel keeps no quest link when absent. */
export const openMinigame = (gameId: MinigameId, open: (panel: Panel) => void): void => {
  if (gameId === "jogo-da-memoria") open({ kind: "memory" });
  else open({ kind: "story-game", gameId });
};

export type GameCue = "select" | "match" | "step" | "win";
export const cue = (value: GameCue): void => events.emit({ type: "game", cue: value });
