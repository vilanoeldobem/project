/**
 * The campanário logic boards: the Sudoku grid and the tower (Skyscrapers) rails. The board owns its values,
 * candidates and undo stack; it reports moves and attempts to the panel and calls `onWin` once with the final
 * counts. No timer, no pointer-only control and no world key listener.
 */
import { useRef, useState, type KeyboardEvent } from "react";

import { gridComplete, latinValid, skyscraperConflicts, sudokuConflicts } from "../../game/puzzles/latin";
import type { SkyscrapersPuzzle, SudokuPuzzle } from "../../game/story-games";

export type GridPuzzle = SudokuPuzzle | SkyscrapersPuzzle;

interface Snapshot {
  values: number[];
  notes: Set<number>[];
}

const SIDE_LABEL = { north: "norte", south: "sul", east: "leste", west: "oeste" } as const;
type Side = keyof typeof SIDE_LABEL;

export function GridBoard({
  puzzle,
  frozen,
  moves,
  attempts,
  onMove,
  onAttempt,
  onWin,
}: {
  puzzle: GridPuzzle;
  frozen: boolean;
  moves: number;
  attempts: number;
  onMove: () => void;
  onAttempt: () => void;
  onWin: (moves: number, attempts: number) => void;
}) {
  const size = puzzle.size;
  const count = size * size;
  const [values, setValues] = useState<number[]>(() => puzzle.givens.slice());
  const [notes, setNotes] = useState<Set<number>[]>(() => Array.from({ length: count }, () => new Set<number>()));
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [cursor, setCursor] = useState(() => {
    const first = puzzle.givens.findIndex((value) => value === 0);
    return first === -1 ? 0 : first;
  });
  const [mode, setMode] = useState<"value" | "notes">("value");
  const [conflict, setConflict] = useState<boolean[]>(() => new Array<boolean>(count).fill(false));
  const [status, setStatus] = useState("");
  const settled = useRef(false);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);

  const rules =
    puzzle.kind === "sudoku"
      ? { size, boxRows: puzzle.boxRows, boxCols: puzzle.boxCols }
      : { size, boxRows: 1, boxCols: 1 };
  const conflictsOf = (next: readonly number[]): boolean[] =>
    puzzle.kind === "sudoku"
      ? sudokuConflicts(size, puzzle.boxRows, puzzle.boxCols, next)
      : skyscraperConflicts(size, puzzle.clues, next);
  const solved = (next: readonly number[]): boolean =>
    gridComplete(next) &&
    (puzzle.kind === "sudoku" ? latinValid(rules, next) : !skyscraperConflicts(size, puzzle.clues, next).some(Boolean));

  const remember = () => {
    const snapshot: Snapshot = { values: values.slice(), notes: notes.map((set) => new Set(set)) };
    setHistory((items) => [...items.slice(-99), snapshot]);
  };

  const select = (index: number) => {
    setCursor(index);
    cells.current[index]?.focus();
  };

  const place = (value: number) => {
    if (frozen || settled.current) return;
    const index = cursor;
    if (puzzle.givens[index]) return;
    if (mode === "notes") {
      if (!value) return;
      remember();
      setNotes((current) =>
        current.map((set, cell) => {
          if (cell !== index) return set;
          const next = new Set(set);
          if (next.has(value)) next.delete(value);
          else next.add(value);
          return next;
        })
      );
      setConflict((current) => current.map((flag, cell) => (cell === index ? false : flag)));
      setStatus("");
      onMove();
      return;
    }
    remember();
    const next = values.slice();
    next[index] = value;
    setValues(next);
    setNotes((current) => current.map((set, cell) => (cell === index ? new Set<number>() : set)));
    setConflict((current) => current.map((flag, cell) => (cell === index ? false : flag)));
    setStatus("");
    onMove();
    if (value && solved(next) && !settled.current) {
      settled.current = true;
      onWin(moves + 1, attempts);
    }
  };

  const erase = () => {
    if (frozen || puzzle.givens[cursor]) return;
    remember();
    setValues((current) => {
      const next = current.slice();
      next[cursor] = 0;
      return next;
    });
    setNotes((current) => current.map((set, cell) => (cell === cursor ? new Set<number>() : set)));
    setConflict((current) => current.map((flag, cell) => (cell === cursor ? false : flag)));
    setStatus("");
    onMove();
  };

  const undo = () => {
    if (frozen || history.length === 0) return;
    const previous = history[history.length - 1];
    setValues(previous.values);
    setNotes(previous.notes);
    setHistory((items) => items.slice(0, -1));
    setConflict(new Array<boolean>(count).fill(false));
    setStatus("");
    onMove();
  };

  const check = () => {
    if (frozen || settled.current) return;
    const next = conflictsOf(values);
    setConflict(next);
    if (solved(values)) {
      settled.current = true;
      onWin(moves, attempts);
      return;
    }
    const errors = next.filter(Boolean).length;
    const empty = values.filter((value) => !value).length;
    setStatus(errors > 0 ? `${errors} célula(s) em conflito.` : `Ainda faltam ${empty} células.`);
    onAttempt();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (frozen) return;
    const row = Math.floor(cursor / size);
    const col = cursor % size;
    const moveTo = (nextRow: number, nextCol: number) => {
      const boundedRow = Math.max(0, Math.min(size - 1, nextRow));
      const boundedCol = Math.max(0, Math.min(size - 1, nextCol));
      const next = boundedRow * size + boundedCol;
      setCursor(next);
      cells.current[next]?.focus();
    };
    const handled = () => {
      event.preventDefault();
      event.stopPropagation();
    };
    switch (event.key) {
      case "ArrowUp":
        handled();
        return moveTo(row - 1, col);
      case "ArrowDown":
        handled();
        return moveTo(row + 1, col);
      case "ArrowLeft":
        handled();
        return moveTo(row, col - 1);
      case "ArrowRight":
        handled();
        return moveTo(row, col + 1);
      case "Home":
        handled();
        return moveTo(row, 0);
      case "End":
        handled();
        return moveTo(row, size - 1);
      case "Backspace":
      case "Delete":
        handled();
        return erase();
      case "Enter":
        handled();
        return check();
      case "n":
      case "N":
        handled();
        setMode((current) => (current === "notes" ? "value" : "notes"));
        return;
      case "u":
      case "U":
        handled();
        return undo();
      default: {
        const digit = Number(event.key);
        if (Number.isInteger(digit) && digit >= 1 && digit <= size) {
          handled();
          place(digit);
        }
      }
    }
  };

  const given = (index: number) => puzzle.givens[index] > 0;
  const cell = (index: number) => {
    const value = values[index];
    const isGiven = given(index);
    const row = Math.floor(index / size);
    const col = index % size;
    const candidates = [...notes[index]].sort((a, b) => a - b);
    const label = isGiven
      ? `Linha ${row + 1}, coluna ${col + 1}, fixo ${value}`
      : value
        ? `Linha ${row + 1}, coluna ${col + 1}, valor ${value}`
        : candidates.length > 0
          ? `Linha ${row + 1}, coluna ${col + 1}, vazio, candidatos ${candidates.join(" ")}`
          : `Linha ${row + 1}, coluna ${col + 1}, vazio`;
    const boxRight = puzzle.kind === "sudoku" && (col + 1) % puzzle.boxCols === 0 && col + 1 < size;
    const boxBottom = puzzle.kind === "sudoku" && (row + 1) % puzzle.boxRows === 0 && row + 1 < size;
    return (
      <button
        key={index}
        ref={(node) => {
          cells.current[index] = node;
        }}
        type="button"
        role="gridcell"
        className={`grid-cell${cursor === index ? " is-cursor" : ""}`}
        data-cell={index}
        data-given={isGiven ? "" : undefined}
        data-value={value || undefined}
        data-notes={candidates.length > 0 ? candidates.join(" ") : undefined}
        data-conflict={conflict[index] ? "" : undefined}
        data-box-right={boxRight ? "" : undefined}
        data-box-bottom={boxBottom ? "" : undefined}
        aria-label={`${label}${conflict[index] ? ", em conflito" : ""}`}
        aria-readonly={isGiven || undefined}
        tabIndex={cursor === index ? 0 : -1}
        disabled={frozen}
        onClick={() => select(index)}
      >
        {value ? (
          <span>{value}</span>
        ) : candidates.length > 0 ? (
          <span className="grid-notes" aria-hidden="true">
            {Array.from({ length: size }, (_, number) => number + 1).map((number) => (
              <span key={number}>{candidates.includes(number) ? number : ""}</span>
            ))}
          </span>
        ) : null}
      </button>
    );
  };

  const grid = (
    <div
      className="grid-grid"
      role="grid"
      aria-label={puzzle.kind === "sudoku" ? "Grade do campanário" : "Torres do campanário"}
      style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
      onKeyDown={onKeyDown}
    >
      {Array.from({ length: count }, (_, index) => cell(index))}
    </div>
  );

  const rail = (side: Side, clues: number[]) => (
    <div
      className={`grid-rail grid-rail--${side}`}
      style={
        side === "north" || side === "south"
          ? { gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }
          : { gridTemplateRows: `repeat(${size}, minmax(0, 1fr))` }
      }
    >
      {clues.map((clue, index) => (
        <span
          key={index}
          className="grid-rail__clue"
          role="img"
          aria-label={`Pista do ${SIDE_LABEL[side]}, ${side === "north" || side === "south" ? "coluna" : "linha"} ${index + 1}: ${clue} torres visíveis`}
          data-clue={`${side}-${index}`}
        >
          {clue}
        </span>
      ))}
    </div>
  );

  return (
    <div className="grid-scene" data-board-kind={puzzle.kind}>
      <p className="game-hud" role="status">
        Preenchidas {values.filter((value) => value > 0).length}/{count} · Erros {conflict.filter(Boolean).length}
      </p>
      {puzzle.kind === "skyscrapers" ? (
        <div className="grid-frame">
          {rail("north", puzzle.clues.north)}
          {rail("west", puzzle.clues.west)}
          {grid}
          {rail("east", puzzle.clues.east)}
          {rail("south", puzzle.clues.south)}
        </div>
      ) : (
        grid
      )}
      <div className="grid-pad" role="group" aria-label="Números">
        {Array.from({ length: size }, (_, index) => index + 1).map((value) => (
          <button key={value} type="button" className="btn" data-number={value} disabled={frozen} onClick={() => place(value)}>
            {value}
          </button>
        ))}
        <button type="button" className="btn" disabled={frozen || given(cursor)} onClick={erase}>
          Apagar
        </button>
      </div>
      <div className="game-actions game-actions--board">
        <button
          type="button"
          className={`btn btn--chip${mode === "notes" ? " is-on" : ""}`}
          aria-pressed={mode === "notes"}
          disabled={frozen}
          onClick={() => setMode((current) => (current === "notes" ? "value" : "notes"))}
        >
          Lápis
        </button>
        <button type="button" className="btn" disabled={frozen || history.length === 0} onClick={undo}>
          Desfazer
        </button>
        <button type="button" className="btn btn--primary" disabled={frozen} onClick={check}>
          Conferir
        </button>
      </div>
      <p className="game-status" role="status" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
