import { useEffect, useMemo, useState } from "react";

import { gameById } from "@vila/shared/game/quests-v2/minigames";

import { canSkip } from "../game/story-games";
import { cue, loadGameDifficulty, recordMinigamePlay, saveGameDifficulty } from "../game/minigame-play";
import { useVila } from "../game/store";
import { GameSummary } from "./GameSummary";
import { Icon } from "./icons";
import { MemoryCardBack, MemoryGlyph, MinigameArt, type MemorySymbolId } from "./MinigameArt";
import { Panel } from "./Panel";

/** Memory game (P09; first minigame in doc 23, now one of the fifteen). Playing is free, never a donation. */
const SYMBOLS: readonly { id: MemorySymbolId; label: string }[] = [
  { id: "gift", label: "Presente" },
  { id: "star", label: "Estrela" },
  { id: "bell", label: "Sino" },
  { id: "tree", label: "Árvore" },
  { id: "candle", label: "Vela" },
  { id: "cookie", label: "Biscoito" },
  { id: "sock", label: "Meia" },
  { id: "flower", label: "Flor" },
];
const PAIRS = { calma: 4, normal: 6, desafio: 8 } as const;
type Difficulty = keyof typeof PAIRS;

interface Finished {
  xp: number;
  firstWin: boolean;
  difficulty: Difficulty;
  moves: number;
  attempts: number;
}

export function shuffle<T>(xs: T[], rand = Math.random): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function MemoryGame({
  interactionId,
  questId,
  done,
}: {
  interactionId?: string;
  questId?: string;
  done?: string;
}) {
  const record = useVila((s) => s.record);
  const notify = useVila((s) => s.notify);
  const close = useVila((s) => s.close);
  const open = useVila((s) => s.open);
  const [difficulty, setDifficulty] = useState<Difficulty>(() => loadGameDifficulty());
  const [round, setRound] = useState(0);
  const symbols = SYMBOLS.slice(0, PAIRS[difficulty]);
  const deck = useMemo(() => shuffle([...symbols, ...symbols]), [round, difficulty]);
  const [flipped, setFlipped] = useState<number[]>([]);
  const [matched, setMatched] = useState<Set<number>>(new Set());
  const [moves, setMoves] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [paused, setPaused] = useState(false);
  const [result, setResult] = useState<Finished | null>(null);
  const won = matched.size === deck.length;

  useEffect(() => {
    if (flipped.length !== 2) return;
    const [a, b] = flipped;
    const same = deck[a] === deck[b];
    const t = setTimeout(
      () => {
        if (same) {
          cue("match");
          setMatched((m) => new Set([...m, a, b]));
        } else setAttempts((value) => value + 1);
        setFlipped([]);
      },
      same ? 250 : 750
    );
    return () => clearTimeout(t);
  }, [flipped, deck]);

  useEffect(() => {
    if (!won || result) return;
    const before = useVila.getState().progress;
    const xp = recordMinigamePlay("jogo-da-memoria", difficulty, record, () => useVila.getState().progress);
    if (interactionId && questId) record(questId, interactionId);
    if (done) notify(done);
    cue("win");
    setResult({ xp, firstWin: !before.completed["play-memory"], difficulty, moves, attempts });
  }, [won, result, difficulty, record, notify, interactionId, questId, done, moves, attempts]);

  const flip = (i: number) => {
    if (paused || result || flipped.length === 2 || flipped.includes(i) || matched.has(i)) return;
    if (flipped.length === 1) setMoves((m) => m + 1);
    cue("select");
    setFlipped((f) => [...f, i]);
  };

  const reset = (next: Difficulty) => {
    saveGameDifficulty(next);
    setDifficulty(next);
    setRound(0);
    setFlipped([]);
    setMatched(new Set());
    setMoves(0);
    setAttempts(0);
    setResult(null);
  };

  const restart = () => {
    setRound((r) => r + 1);
    setFlipped([]);
    setMatched(new Set());
    setMoves(0);
    setAttempts((value) => value + 1);
    setResult(null);
  };

  const again = () => {
    setRound((r) => r + 1);
    setFlipped([]);
    setMatched(new Set());
    setMoves(0);
    setAttempts(0);
    setResult(null);
  };

  const skip = () => {
    if (!canSkip(attempts) || result) return;
    if (interactionId && questId) {
      record(questId, interactionId);
      notify(done ?? "Jogo da Memória pulado.");
    }
    close();
  };

  const meta = gameById("jogo-da-memoria");
  const footer = result ? undefined : (
    <div className="game-footer">
      <p className="game-footer__meta">
        Jogadas {moves} · Pares {matched.size / 2}/{symbols.length} · Tentativas {attempts}
        {!canSkip(attempts) && " · Pular após 3"}
      </p>
      <div className="game-actions">
        <button className="btn" type="button" onClick={() => setPaused((value) => !value)}>
          {paused ? "Continuar" : "Pausar"}
        </button>
        <button className="btn" type="button" onClick={restart} disabled={paused}>
          {won ? "Jogar de novo" : "Recomeçar"}
        </button>
        <button
          className="btn"
          type="button"
          onClick={skip}
          disabled={!canSkip(attempts)}
          aria-label={canSkip(attempts) ? "Pular minijogo" : "Pular minijogo (disponível após 3 tentativas)"}
        >
          {canSkip(attempts) ? "Pular minijogo" : "Pular"}
        </button>
      </div>
    </div>
  );

  return (
    <Panel icon={<Icon name="star" />} title="Jogo da Memória" subtitle="Jogar nunca é uma doação." footer={footer}>
      <div className="game-head">
        <div className="game-head__art" aria-hidden="true"><MinigameArt id="jogo-da-memoria" /></div>
        <div className="game-head__intro">
          <p className="lead">Encontre todos os pares sem pressa.</p>
          {meta && (
            <p className="game-place">
              {meta.locationLabel} · {meta.hostName}
            </p>
          )}
          <button className="game-link" type="button" onClick={() => open({ kind: "games" })}>
            Voltar aos minijogos
          </button>
        </div>
        <div className="game-tabs game-tabs--compact" role="group" aria-label="Dificuldade">
          {(Object.keys(PAIRS) as Difficulty[]).map((item) => (
            <button
              key={item}
              type="button"
              className={`btn btn--chip${item === difficulty ? " is-on" : ""}`}
              aria-pressed={item === difficulty}
              onClick={() => reset(item)}
            >
              {item === "calma" ? "Calma" : item === "normal" ? "Normal" : "Desafio"}
            </button>
          ))}
        </div>
      </div>
      {result && (
        <GameSummary
          title="Jogo da Memória"
          difficulty={result.difficulty}
          moves={result.moves}
          attempts={result.attempts}
          xp={result.xp}
          firstWin={result.firstWin}
          onAgain={again}
          onVillage={close}
        />
      )}
      {paused ? (
        <p className="game-paused">Jogo pausado. Nada corre enquanto você descansa.</p>
      ) : (
        <div className="memory" role="grid" aria-label="Cartas">
          {deck.map((s, i) => {
            const up = flipped.includes(i) || matched.has(i);
            return (
              <button
                key={`${round}-${difficulty}-${i}`}
                className={`card${up ? " card--up" : ""}${matched.has(i) ? " card--ok" : ""}`}
                data-state={matched.has(i) ? "matched" : up ? "up" : "back"}
                onClick={() => flip(i)}
                aria-label={up ? s.label : "Carta virada"}
              >
                <span className="card__inner" aria-hidden="true">
                  <span className="card__face card__face--back"><MemoryCardBack /></span>
                  <span className="card__face card__face--front"><MemoryGlyph name={s.id} /></span>
                </span>
                {matched.has(i) && (
                  <span className="card__check" aria-hidden="true"><Icon name="check" /></span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </Panel>
  );
}
