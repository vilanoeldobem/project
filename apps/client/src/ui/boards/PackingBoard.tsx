/**
 * Oficina dos Presentes: rotate and fit four-cell pieces into the present silhouette. Tap a piece, rotate it and
 * tap a target cell; tap a placed cell to pick it up. Any complete tiling wins; the undo stack and the check are
 * local, and the fixed footer only pauses, restarts or skips.
 */
import { useRef, useState, type KeyboardEvent } from "react";

import { packingSolved, placeCells, rotateCells, type PackingPattern, type PackingPlacement, type PackingRotation } from "../../game/puzzles/packing";
import type { PackingPuzzle } from "../../game/story-games";

function PieceGlyph({ cells, pattern }: { cells: readonly [number, number][]; pattern: PackingPattern }) {
  const rows = Math.max(...cells.map(([row]) => row)) + 1;
  const cols = Math.max(...cells.map(([, col]) => col)) + 1;
  return (
    <span className="packing-glyph" style={{ gridTemplateColumns: `repeat(${Math.max(rows, cols)}, 1fr)` }} aria-hidden="true">
      {Array.from({ length: Math.max(rows, cols) * Math.max(rows, cols) }, (_, index) => {
        const row = Math.floor(index / Math.max(rows, cols));
        const col = index % Math.max(rows, cols);
        const on = cells.some(([r, c]) => r === row && c === col);
        return <span key={index} className={on ? `packing-mark packing-mark--${pattern}` : "packing-glyph__empty"} />;
      })}
    </span>
  );
}

export function PackingBoard({
  puzzle,
  frozen,
  moves,
  attempts,
  onMove,
  onAttempt,
  onWin,
}: {
  puzzle: PackingPuzzle;
  frozen: boolean;
  moves: number;
  attempts: number;
  onMove: () => void;
  onAttempt: () => void;
  onWin: (moves: number, attempts: number) => void;
}) {
  const size = puzzle.size;
  const count = size * size;
  const [placements, setPlacements] = useState<Record<string, PackingPlacement | undefined>>({});
  const [rotations, setRotations] = useState<Record<string, PackingRotation>>({});
  const [order, setOrder] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [cursor, setCursor] = useState(() => puzzle.target[0] ?? 0);
  const [status, setStatus] = useState("");
  const settled = useRef(false);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);
  const target = new Set(puzzle.target);
  const byId = new Map(puzzle.pieces.map((piece) => [piece.id, piece]));

  const covered = new Map<number, string>();
  for (const piece of puzzle.pieces) {
    const placement = placements[piece.id];
    if (!placement) continue;
    const indices = placeCells(puzzle, size, piece, placement);
    if (indices) for (const index of indices) covered.set(index, piece.id);
  }
  const placedCount = puzzle.pieces.filter((piece) => placements[piece.id]).length;
  const selectedPiece = selected ? byId.get(selected) : undefined;
  const selectedRotation = selected ? rotations[selected] ?? 0 : 0;

  const rememberMove = () => onMove();

  const place = (index: number) => {
    if (frozen || settled.current || !selectedPiece) return;
    if (!target.has(index)) {
      setStatus("Esta célula está fora do contorno do presente.");
      return;
    }
    const placement: PackingPlacement = { row: Math.floor(index / size), col: index % size, rotation: selectedRotation };
    const indices = placeCells(puzzle, size, selectedPiece, placement);
    if (!indices) {
      setStatus("Essa peça não cabe aí.");
      return;
    }
    if (indices.some((cell) => covered.has(cell))) {
      setStatus("Já há uma peça nesse lugar.");
      return;
    }
    const next = { ...placements, [selectedPiece.id]: placement };
    setPlacements(next);
    setOrder((items) => [...items, selectedPiece.id]);
    setSelected(null);
    setStatus("");
    rememberMove();
    if (packingSolved(puzzle, size, next) && !settled.current) {
      settled.current = true;
      onWin(moves + 1, attempts);
    }
  };

  const pickUp = (pieceId: string) => {
    if (frozen || settled.current) return;
    setPlacements((current) => ({ ...current, [pieceId]: undefined }));
    setOrder((items) => items.filter((id) => id !== pieceId));
    setSelected(pieceId);
    setStatus("");
    rememberMove();
  };

  const cellAction = (index: number) => {
    if (frozen || settled.current) return;
    setCursor(index);
    const pieceId = covered.get(index);
    if (pieceId) {
      pickUp(pieceId);
      return;
    }
    if (selected) place(index);
    else if (!target.has(index)) setStatus("Esta célula está fora do contorno do presente.");
  };

  const rotate = () => {
    if (frozen || !selected) return;
    setRotations((current) => ({ ...current, [selected]: (((current[selected] ?? 0) + 1) % 4) as PackingRotation }));
    setStatus("");
  };

  const undo = () => {
    if (frozen || order.length === 0) return;
    const pieceId = order[order.length - 1];
    pickUp(pieceId);
  };

  const check = () => {
    if (frozen || settled.current) return;
    if (packingSolved(puzzle, size, placements)) {
      settled.current = true;
      onWin(moves, attempts);
      return;
    }
    const remaining = puzzle.target.length - covered.size;
    setStatus(`Ainda faltam ${Math.max(0, remaining)} células para cobrir.`);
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
      case "Enter":
      case " ":
        handled();
        return cellAction(cursor);
      case "Backspace":
      case "Delete": {
        handled();
        const pieceId = covered.get(cursor);
        if (pieceId) pickUp(pieceId);
        return;
      }
      case "r":
      case "R":
        handled();
        return rotate();
      default:
        return undefined;
    }
  };

  const patternOf = (index: number): PackingPattern | undefined => {
    const pieceId = covered.get(index);
    return pieceId ? byId.get(pieceId)?.pattern : undefined;
  };

  return (
    <div className="packing-scene" data-board-kind="packing">
      <p className="game-hud" role="status">
        Peças {placedCount}/{puzzle.pieces.length} · Células {covered.size}/{puzzle.target.length}
      </p>
      <div className="packing-studio">
        <div className="game-tray game-tray--pieces" aria-label="Peças do presente">
          {puzzle.pieces.map((piece) => {
            const placed = Boolean(placements[piece.id]);
            const rotation = rotations[piece.id] ?? 0;
            return (
              <button
                key={piece.id}
                type="button"
                className={`game-card game-piece${selected === piece.id ? " is-on" : ""}`}
                data-piece={piece.id}
                data-pattern={piece.pattern}
                aria-pressed={selected === piece.id}
                aria-label={`${piece.label}, padrão ${piece.pattern}, ${piece.cells.length} células${placed ? ", no tabuleiro" : ""}`}
                disabled={frozen || placed}
                onClick={() => {
                  setSelected(selected === piece.id ? null : piece.id);
                  setStatus("");
                }}
              >
                <PieceGlyph cells={rotateCells(piece.cells, rotation)} pattern={piece.pattern} />
                <span>{piece.label}</span>
              </button>
            );
          })}
        </div>
        <div
          className="game-board game-board--packing"
          role="grid"
          aria-label="Contorno do presente"
          style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
          onKeyDown={onKeyDown}
        >
          {Array.from({ length: count }, (_, index) => {
            const isTarget = target.has(index);
            const pieceId = covered.get(index);
            const pattern = patternOf(index);
            const row = Math.floor(index / size);
            const col = index % size;
            const label = !isTarget
              ? `Linha ${row + 1}, coluna ${col + 1}, fora do contorno`
              : pieceId
                ? `Linha ${row + 1}, coluna ${col + 1}, peça ${byId.get(pieceId)?.label ?? ""}`
                : `Linha ${row + 1}, coluna ${col + 1}, vazia`;
            return (
              <button
                key={index}
                ref={(node) => {
                  cells.current[index] = node;
                }}
                type="button"
                role="gridcell"
                className={`packing-cell${isTarget ? "" : " packing-cell--outside"}${pieceId ? " packing-cell--filled" : ""}${cursor === index ? " is-cursor" : ""}`}
                data-cell={index}
                data-target={isTarget ? "" : undefined}
                data-placed={pieceId ?? undefined}
                aria-label={label}
                aria-disabled={!isTarget || undefined}
                tabIndex={cursor === index ? 0 : -1}
                disabled={frozen}
                onClick={() => cellAction(index)}
              >
                {pattern && <span className={`packing-mark packing-mark--${pattern}`} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>
      <div className="game-actions game-actions--board">
        <button type="button" className="btn" data-rotate disabled={frozen || !selected} onClick={rotate}>
          Girar peça
        </button>
        <button type="button" className="btn" disabled={frozen || order.length === 0} onClick={undo}>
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
