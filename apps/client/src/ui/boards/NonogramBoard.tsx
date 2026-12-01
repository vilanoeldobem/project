/**
 * Pintura por Números: a real nonogram board. Filled and crossed cells are separate marks, the row/column clues
 * stay visible, the undo history and the check are local, and the fixed footer only pauses, restarts or skips.
 */
import { useRef, useState, type KeyboardEvent } from "react";

import { nonogramSolved } from "../../game/puzzles/nonogram";
import type { NonogramPuzzle } from "../../game/story-games";

type Mark = 0 | 1 | 2;
type Mode = "fill" | "cross";

export function NonogramBoard({
  puzzle,
  frozen,
  moves,
  attempts,
  onMove,
  onAttempt,
  onWin,
}: {
  puzzle: NonogramPuzzle;
  frozen: boolean;
  moves: number;
  attempts: number;
  onMove: () => void;
  onAttempt: () => void;
  onWin: (moves: number, attempts: number) => void;
}) {
  const size = puzzle.size;
  const count = size * size;
  const [marks, setMarks] = useState<Uint8Array>(() => new Uint8Array(count));
  const [history, setHistory] = useState<Uint8Array[]>([]);
  const [cursor, setCursor] = useState(0);
  const [mode, setMode] = useState<Mode>("fill");
  const [status, setStatus] = useState("");
  const settled = useRef(false);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);
  const solution = useRef(new Set(puzzle.solution));

  const filledSet = (board: Uint8Array): Set<number> => {
    const filled = new Set<number>();
    for (let index = 0; index < count; index++) if (board[index] === 1) filled.add(index);
    return filled;
  };
  const solved = (board: Uint8Array): boolean => nonogramSolved(puzzle, filledSet(board));
  const wrongCount = (board: Uint8Array): number => {
    let wrong = 0;
    for (let index = 0; index < count; index++) if (board[index] === 1 && !solution.current.has(index)) wrong++;
    return wrong;
  };

  const remember = () => setHistory((items) => [...items.slice(-99), marks.slice()]);

  const apply = (index: number, nextMode: Mode = mode) => {
    if (frozen || settled.current) return;
    remember();
    const next = marks.slice();
    const current = next[index];
    const value: Mark = nextMode === "fill" ? 1 : 2;
    next[index] = current === value ? 0 : value;
    setMarks(next);
    setStatus("");
    onMove();
    if (solved(next) && !settled.current) {
      settled.current = true;
      onWin(moves + 1, attempts);
    }
  };

  const undo = () => {
    if (frozen || history.length === 0) return;
    setMarks(history[history.length - 1]);
    setHistory((items) => items.slice(0, -1));
    setStatus("");
    onMove();
  };

  const check = () => {
    if (frozen || settled.current) return;
    if (solved(marks)) {
      settled.current = true;
      onWin(moves, attempts);
      return;
    }
    const wrong = wrongCount(marks);
    const remaining = puzzle.solution.length - filledSet(marks).size + wrong;
    setStatus(
      wrong > 0
        ? `${wrong} célula(s) pintadas fora do desenho.`
        : `Ainda faltam ${Math.max(0, remaining)} células para pintar.`
    );
    onAttempt();
  };

  /** Move the cursor between rows to read their clues without painting a cell. */
  const moveRow = (delta: number) => {
    const row = Math.floor(cursor / size);
    const nextRow = Math.max(0, Math.min(size - 1, row + delta));
    const next = nextRow * size + (cursor % size);
    setCursor(next);
    cells.current[next]?.focus();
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
      case " ":
        handled();
        return apply(cursor);
      case "x":
      case "X":
        handled();
        return apply(cursor, "cross");
      case "u":
      case "U":
        handled();
        return undo();
      case "Enter":
        handled();
        return check();
      default:
        return undefined;
    }
  };

  const markLabel = (mark: Mark) => (mark === 1 ? "pintada" : mark === 2 ? "marcada vazia" : "vazia");
  const rowClueText = (row: number) => puzzle.rows[row].join(" ") || "vazia";
  const cell = (index: number) => {
    const row = Math.floor(index / size);
    const col = index % size;
    const mark = marks[index] as Mark;
    const label = `Linha ${row + 1}, coluna ${col + 1}, ${markLabel(mark)}. Pistas da linha: ${rowClueText(row)}. Pistas da coluna: ${puzzle.cols[col].join(" ") || "vazia"}.`;
    return (
      <button
        key={index}
        ref={(node) => {
          cells.current[index] = node;
        }}
        type="button"
        role="gridcell"
        className={`nonogram-cell nonogram-cell--${mark === 1 ? "filled" : mark === 2 ? "crossed" : "empty"}${cursor === index ? " is-cursor" : ""}`}
        data-cell={index}
        data-mark={mark === 1 ? "filled" : mark === 2 ? "crossed" : "empty"}
        aria-label={label}
        tabIndex={cursor === index ? 0 : -1}
        disabled={frozen}
        onClick={() => {
          setCursor(index);
          apply(index);
        }}
      >
        {mark === 1 ? <span aria-hidden="true">■</span> : mark === 2 ? <span aria-hidden="true">×</span> : null}
      </button>
    );
  };

  const columnClues = (
    <div className="nonogram-col-clues" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }} aria-hidden="true">
      {puzzle.cols.map((clue, col) => (
        <span key={col} className="nonogram-clue-stack" data-clue-col={col}>
          {clue.length > 0 ? clue.map((run, index) => <span key={index}>{run}</span>) : <span>0</span>}
        </span>
      ))}
    </div>
  );

  const rowClueRail = (
    <div className="nonogram-row-clues" style={{ gridTemplateRows: `repeat(${size}, minmax(0, 1fr))` }} aria-hidden="true">
      {puzzle.rows.map((clue, row) => (
        <span key={row} className="nonogram-clue-line" data-clue-row={row}>
          {clue.length > 0 ? clue.join(" ") : "0"}
        </span>
      ))}
    </div>
  );

  const board = (
    <div
      className="nonogram-board"
      role="grid"
      aria-label="Tabuleiro da pintura"
      style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
      onKeyDown={onKeyDown}
    >
      {Array.from({ length: count }, (_, index) => cell(index))}
    </div>
  );

  return (
    <div className="nonogram-scene" data-board-kind="nonogram">
      <p className="game-hud" role="status">
        Pintadas {filledSet(marks).size}/{puzzle.solution.length} · Vazias marcadas{" "}
        {Array.from(marks).filter((mark) => mark === 2).length} · {puzzle.motif}
      </p>
      <div className="nonogram-frame">
        {columnClues}
        {rowClueRail}
        {board}
      </div>
      <p className="nonogram-row-hint" role="status" aria-live="polite">
        <button
          type="button"
          className="btn btn--chip"
          aria-label="Linha anterior"
          disabled={frozen || cursor < size}
          onClick={() => moveRow(-1)}
        >
          ◀
        </button>
        <span>Linha {Math.floor(cursor / size) + 1}: {rowClueText(Math.floor(cursor / size))}</span>
        <button
          type="button"
          className="btn btn--chip"
          aria-label="Próxima linha"
          disabled={frozen || cursor >= count - size}
          onClick={() => moveRow(1)}
        >
          ▶
        </button>
      </p>
      <div className="game-actions game-actions--board">
        <button
          type="button"
          className={`btn btn--chip${mode === "fill" ? " is-on" : ""}`}
          aria-pressed={mode === "fill"}
          disabled={frozen}
          onClick={() => setMode("fill")}
        >
          Pintar
        </button>
        <button
          type="button"
          className={`btn btn--chip${mode === "cross" ? " is-on" : ""}`}
          aria-pressed={mode === "cross"}
          disabled={frozen}
          onClick={() => setMode("cross")}
        >
          Marcar vazio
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
