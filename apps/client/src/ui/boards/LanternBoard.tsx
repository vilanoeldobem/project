/**
 * Lanternas da Praça: repeat a light sequence with immediate per-step feedback. The list is an opt-in aid and the
 * screen-reader path; the playback never blocks the player and reduced motion shows a static highlight.
 */
import { useEffect, useRef, useState } from "react";

import { cue } from "../../game/minigame-play";
import type { RecallPuzzle } from "../../game/story-games";
import { LanternArt } from "../MinigameArt";

export function LanternBoard({
  puzzle,
  frozen,
  moves,
  attempts,
  onMove,
  onAttempt,
  onWin,
}: {
  puzzle: RecallPuzzle;
  frozen: boolean;
  moves: number;
  attempts: number;
  onMove: () => void;
  onAttempt: () => void;
  onWin: (moves: number, attempts: number) => void;
}) {
  const [entered, setEntered] = useState<string[]>([]);
  const [listOpen, setListOpen] = useState(false);
  const [showIndex, setShowIndex] = useState(-1);
  const [status, setStatus] = useState("");
  const settled = useRef(false);
  const timers = useRef<number[]>([]);
  const byId = new Map(puzzle.lanterns.map((lantern) => [lantern.id, lantern]));

  const stopTimers = () => {
    for (const timer of timers.current) window.clearTimeout(timer);
    timers.current = [];
    setShowIndex(-1);
  };

  useEffect(() => () => {
    for (const timer of timers.current) window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!frozen) return;
    for (const timer of timers.current) window.clearTimeout(timer);
    timers.current = [];
    setShowIndex(-1);
  }, [frozen]);

  const play = () => {
    stopTimers();
    setListOpen(true);
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    puzzle.sequence.forEach((_, index) => {
      timers.current.push(
        window.setTimeout(() => {
          setShowIndex(index);
        }, index * 650)
      );
    });
    timers.current.push(
      window.setTimeout(() => {
        setShowIndex(-1);
      }, puzzle.sequence.length * 650 + 300)
    );
  };

  const toggle = () => {
    if (listOpen) {
      stopTimers();
      setListOpen(false);
      return;
    }
    play();
  };

  const tap = (id: string) => {
    if (frozen || settled.current) return;
    const expected = puzzle.sequence[entered.length];
    if (id !== expected) {
      cue("step");
      onAttempt();
      setEntered([]);
      setStatus(`Era a ${byId.get(expected)?.label ?? "lanterna seguinte"}. A rodada recomeça.`);
      timers.current.push(
        window.setTimeout(() => {
          play();
        }, 800)
      );
      return;
    }
    cue("match");
    const next = [...entered, id];
    setEntered(next);
    setStatus("");
    onMove();
    if (next.length === puzzle.sequence.length && !settled.current) {
      settled.current = true;
      onWin(moves + 1, attempts);
    }
  };

  const undo = () => {
    if (frozen || entered.length === 0) return;
    setEntered((current) => current.slice(0, -1));
    setStatus("");
    onMove();
  };

  const showingId = showIndex >= 0 ? puzzle.sequence[showIndex] : undefined;

  return (
    <div className="lantern-scene" data-board-kind="recall">
      <p className="game-hud" role="status">
        Passo {entered.length}/{puzzle.sequence.length}
      </p>
      <div className="game-actions game-actions--board">
        <button type="button" className="btn btn--primary" onClick={toggle} disabled={frozen}>
          {listOpen ? "Esconder a sequência" : "Ver a sequência"}
        </button>
        <button type="button" className="btn" onClick={undo} disabled={frozen || entered.length === 0}>
          Apagar última
        </button>
      </div>
      {listOpen && (
        <ol className="game-sequence game-sequence--lanterns" data-sequence aria-label="Sequência das lanternas">
          {puzzle.sequence.map((id, index) => {
            const lantern = byId.get(id);
            if (!lantern) return null;
            return (
              <li key={`${id}-${index}`} data-lantern={id} className={showIndex === index ? "is-showing" : ""}>
                <span className="game-sequence__n" aria-hidden="true">
                  {index + 1}
                </span>
                <LanternArt tone={lantern.tone} lit={showIndex === index} className="game-sequence__art" />
                <span className="game-sequence__label">{lantern.label}</span>
              </li>
            );
          })}
        </ol>
      )}
      <span className="lantern-rope" aria-hidden="true" />
      <div className="game-board game-board--lanterns" aria-label="Lanternas da praça">
        {puzzle.lanterns.map((lantern) => {
          const position = entered.lastIndexOf(lantern.id);
          const lit = position >= 0;
          const showing = showingId === lantern.id;
          return (
            <button
              key={lantern.id}
              type="button"
              className={`game-card game-card--lantern lantern${lit || showing ? " is-lit" : ""}${showing ? " is-showing" : ""}`}
              data-lantern={lantern.id}
              disabled={frozen || entered.length >= puzzle.sequence.length}
              aria-pressed={lit}
              aria-label={`${lantern.label}${lit ? `, acesa na posição ${position + 1}` : ", apagada"}${showing ? ", mostrando a sequência" : ""}`}
              onClick={() => tap(lantern.id)}
            >
              <span className="lantern__wire" aria-hidden="true" />
              <LanternArt tone={lantern.tone} lit={lit || showing} className="lantern__art" />
              <span className="lantern__label" aria-hidden="true">
                {lantern.label}
              </span>
              {lit && (
                <span className="lantern__order" aria-hidden="true">
                  {position + 1}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="game-status" role="status" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
