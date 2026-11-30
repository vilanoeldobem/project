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
import { Icon, type IconName } from "./icons";
import { MinigameArt } from "./MinigameArt";
import { Panel } from "./Panel";
import { SheetNotice, SheetProgress } from "./sheet";

const DIFFICULTIES = ["calma", "normal", "desafio"] as const;
const DIFFICULTY_LABEL = { calma: "Calma", normal: "Normal", desafio: "Desafio" } as const;
const CATEGORY_ORDER: readonly MinigameCategory[] = ["memoria", "musica", "logica", "oficina", "natureza", "enigmas"];
const CATEGORY_ICON: Record<MinigameCategory, IconName> = { memoria: "star", musica: "speech", logica: "target", oficina: "gift", natureza: "snow", enigmas: "compass" };

export const GAMES = MINIGAMES.map((meta) => {
  if (meta.id === "jogo-da-memoria") {
    return {
      kind: "memory" as const,
      id: meta.id,
      name: meta.title,
      description: "Encontre os pares.",
      meta,
    };
  }
  const game = storyGame(meta.id) ?? STORY_GAMES[0];
  return {
    kind: "story" as const,
    id: meta.id,
    name: game.title,
    description: game.summary,
    meta,
  };
});

const GROUPS = CATEGORY_ORDER.map((category) => ({
  category,
  label: MINIGAME_CATEGORY_LABEL[category],
  games: GAMES.filter((game) => game.meta.category === category),
}));

export function Games() {
  const open = useVila((s) => s.open);
  const progress = useVila((s) => s.progress);
  const won = MINIGAMES.filter((game) => progress.completed[game.playMissionId]).length;
  const challenge = MINIGAMES.filter((game) => progress.seen[`${game.playMissionId}:win-desafio`]).length;
  const jumpTo = (category: MinigameCategory) => {
    const target = document.getElementById(`game-group-${category}`);
    target?.scrollIntoView({ block: "start" });
    target?.focus({ preventScroll: true });
  };
  return (
    <Panel board="P09" sheet icon={<Icon name="play" />} title="Minijogos da Vila" subtitle="Brincar">
      <div className="game-catalogue">
        <div className="game-overview">
          <div className="game-progress">
            <div className="game-progress__item">
              <span className="game-progress__label">Jogos concluídos</span>
              <strong className="game-progress__value">
                {won} <small>de {MINIGAMES.length}</small>
              </strong>
              <SheetProgress value={won} max={MINIGAMES.length} label="Jogos concluídos" />
            </div>
            <div className="game-progress__item">
              <span className="game-progress__label">Vitórias no Desafio</span>
              <strong className="game-progress__value">
                {challenge} <small>de {MINIGAMES.length}</small>
              </strong>
              <SheetProgress value={challenge} max={MINIGAMES.length} label="Vitórias no Desafio" />
            </div>
          </div>
          <div className="game-milestones" role="list" aria-label="Marcos de domínio">
            {MINIGAME_MILESTONES.map((milestone) => {
              const done = Boolean(progress.completed[milestone.id]);
              const label = milestone.counterKey === "minigame-challenge-wins"
                ? `${milestone.threshold} no Desafio`
                : `${milestone.threshold} jogos`;
              return (
                <span key={milestone.id} className={`game-milestone${done ? " is-done" : ""}`} role="listitem">
                  <Icon name={done ? "check" : "target"} className="game-icon" />
                  {label}
                  <small>+{milestone.xp} XP</small>
                </span>
              );
            })}
          </div>
        </div>

        <nav className="game-jump" aria-label="Ir para uma categoria de minijogos">
          {GROUPS.map((group) => (
            <button
              key={group.category}
              type="button"
              data-category={group.category}
              aria-controls={`game-group-${group.category}`}
              onClick={() => jumpTo(group.category)}
            >
              <Icon name={CATEGORY_ICON[group.category]} className="game-icon" />
              <span>{group.label}</span>
            </button>
          ))}
        </nav>

        {GROUPS.map((group) => (
          <section
            key={group.category}
            className={`game-group${group.category === "memoria" ? " game-group--featured" : ""}`}
            aria-labelledby={`game-group-${group.category}`}
          >
            <div className="game-group__head">
              <h3 id={`game-group-${group.category}`} tabIndex={-1}>{group.label}</h3>
              <span>{group.games.length} {group.games.length === 1 ? "jogo" : "jogos"}</span>
            </div>
            <div className="game-grid">
              {group.games.map((game) => {
                const done = Boolean(progress.completed[game.meta.playMissionId]);
                return (
                  <button
                    key={game.id}
                    type="button"
                    className={`game-tile${group.category === "memoria" ? " game-tile--featured" : ""}`}
                    data-game-id={game.id}
                    data-category={group.category}
                    aria-label={`Jogar ${game.name} em ${game.meta.locationLabel}${done ? ". Concluído." : ""}`}
                    onClick={() => openMinigame(game.id, open)}
                  >
                    <span className="game-tile__cover">
                      <MinigameArt id={game.id} />
                      {done && <span className="game-tile__badge">Concluído</span>}
                    </span>
                    <span className="game-tile__body">
                      <span className="game-tile__title">
                        <span className="game-tile__icon" aria-hidden="true"><Icon name={CATEGORY_ICON[group.category]} className="game-icon" /></span>
                        <span className="game-tile__name">{game.name}</span>
                      </span>
                      <span className="game-tile__meta">
                        {game.meta.locationLabel} · {game.meta.hostName}
                      </span>
                      <span className="game-tile__summary">{game.description}</span>
                      <span className={`game-tile__status${done ? " is-done" : ""}`}>
                        {done
                          ? "Concluído · XP recebido"
                          : game.meta.masteryXp
                            ? `Primeira vitória +${game.meta.playXp} XP · Modos +${game.meta.masteryXp.calma}/${game.meta.masteryXp.normal}/${game.meta.masteryXp.desafio}`
                            : `Primeira vitória vale +${game.meta.playXp} XP`}
                      </span>
                      <span className="game-mastery" aria-hidden="true">
                        {DIFFICULTIES.map((difficulty) => {
                          const seen = Boolean(progress.seen[`${game.meta.playMissionId}:win-${difficulty}`]);
                          return (
                            <span key={difficulty} className={`game-mastery__item${seen ? " is-on" : ""}`}>
                              <Icon name={seen ? "check" : "target"} className="game-icon" />
                              {DIFFICULTY_LABEL[difficulty]}
                            </span>
                          );
                        })}
                      </span>
                      <span className="game-tile__play">
                        <span>Jogar</span>
                        <Icon name="arrow" className="game-icon" />
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      <SheetNotice tone="info" icon={<Icon name="snow" />}>
        Jogar nunca é uma doação. Nenhum jogo tem cronômetro; você pode pausar e pular depois de três tentativas.
      </SheetNotice>
    </Panel>
  );
}
