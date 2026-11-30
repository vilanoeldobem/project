/**
 * Minigame catalogue (P09, "jogos simples"; IMPL-0038): the fifteen games the village really has, each bound to
 * a place, a host and a category. Playing is free, never a donation; no game has a timer, and each can be paused
 * and skipped after three attempts.
 */
import {
  MINIGAME_CATEGORY_LABEL,
  MINIGAME_MILESTONES,
  MINIGAMES,
  type MinigameCategory,
} from "@vila/shared/game/quests-v2/minigames";

import { openMinigame } from "../game/minigame-play";
import { STORY_GAMES, storyGame } from "../game/story-games";
import { useVila } from "../game/store";
import { Panel } from "./Panel";
import { SheetNotice, SheetSection } from "./sheet";

const DIFFICULTIES = ["calma", "normal", "desafio"] as const;

export const GAMES = MINIGAMES.map((meta) => {
  if (meta.id === "jogo-da-memoria") {
    return {
      kind: "memory" as const,
      id: meta.id,
      icon: "🃏",
      name: meta.title,
      description: "Encontre os pares.",
      meta,
    };
  }
  const game = storyGame(meta.id) ?? STORY_GAMES[0];
  return {
    kind: "story" as const,
    id: meta.id,
    icon: game.icon,
    name: game.title,
    description: game.summary,
    meta,
  };
});

export function Games() {
  const open = useVila((s) => s.open);
  const progress = useVila((s) => s.progress);
  const won = MINIGAMES.filter((game) => progress.completed[game.playMissionId]).length;
  const challenge = MINIGAMES.filter((game) => progress.seen[`${game.playMissionId}:win-desafio`]).length;
  return (
    <Panel board="P09" sheet icon="🎲" title="Minijogos da Vila" subtitle="Brincar">
      <SheetSection n={1} icon="🎮" title="Quinze jogos, sem cronômetro">
        <p className="note">
          Jogos concluídos: {won} de {MINIGAMES.length} · Vitórias no Desafio: {challenge} de {MINIGAMES.length}.
        </p>
        <p className="note">
          Marcos: {MINIGAME_MILESTONES.map((milestone) => `${milestone.threshold} jogos`).join(" · ")} e cinco
          vitórias no Desafio.
        </p>
        <div className="sheet-cards">
          {GAMES.map((game) => {
            const done = Boolean(progress.completed[game.meta.playMissionId]);
            const category: MinigameCategory = game.meta.category;
            return (
              <div key={game.id} className="sheet-card" data-game-id={game.id} data-category={category}>
                <h4>
                  <span aria-hidden="true">{game.icon}</span> {game.name}
                </h4>
                <p className="note">
                  {MINIGAME_CATEGORY_LABEL[category]} · {game.meta.locationLabel} · {game.meta.hostName}
                </p>
                <p>{game.description}</p>
                <p className="note">{game.meta.flavor}</p>
                <p className="note">
                  {done ? "Concluído · XP recebido" : `Primeira vitória vale +${game.meta.playXp} XP`}
                </p>
                <p className="game-tabs" aria-label={`Dificuldades de ${game.name}`}>
                  {DIFFICULTIES.map((difficulty) => {
                    const seen = Boolean(progress.seen[`${game.meta.playMissionId}:win-${difficulty}`]);
                    return (
                      <span key={difficulty} className={`btn btn--chip${seen ? " is-on" : ""}`} aria-label={`${difficulty}${seen ? " concluído" : ""}`}>
                        {difficulty === "calma" ? "Calma" : difficulty === "normal" ? "Normal" : "Desafio"}
                      </span>
                    );
                  })}
                </p>
                <button className="btn btn--primary" onClick={() => openMinigame(game.id, open)}>
                  Jogar
                </button>
              </div>
            );
          })}
        </div>
      </SheetSection>
      <SheetNotice tone="info" icon="🎄">
        Jogar nunca é uma doação. Nenhum jogo tem cronômetro; você pode pausar e pular depois de três tentativas.
      </SheetNotice>
    </Panel>
  );
}
