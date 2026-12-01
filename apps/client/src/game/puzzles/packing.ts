/**
 * Oficina dos Presentes: a seeded polyomino fitting puzzle. Each template is a connected silhouette cut into
 * four-cell pieces; generation picks a template and shuffles the tray. The solution is any tiling that covers the
 * silhouette without overlap. Pure: no Math.random, no clock.
 */
import { Rng } from "../../scene/gen/rng";

export type PackingPattern = "star" | "stripe" | "dot" | "wave" | "diamond" | "grid" | "snow";
export type PackingSize = 4 | 5 | 6;
export type PackingRotation = 0 | 1 | 2 | 3;

export interface PackingPlacement {
  row: number;
  col: number;
  rotation: PackingRotation;
}

export interface PackingPiece {
  id: string;
  label: string;
  pattern: PackingPattern;
  /** Normalized to its own top-left corner, sorted row-major. */
  cells: readonly [number, number][];
}

export interface PackingGenerated {
  target: number[];
  pieces: PackingPiece[];
  solution: Record<string, PackingPlacement>;
}

export interface PackingTemplate extends PackingGenerated {
  size: PackingSize;
  motif: string;
}

const PATTERNS: readonly PackingPattern[] = ["star", "stripe", "dot", "wave", "diamond", "grid", "snow"];

type Cell = [number, number];

const block = (row: number, col: number): Cell[] => [
  [row, col],
  [row, col + 1],
  [row + 1, col],
  [row + 1, col + 1],
];

const row = (rowIndex: number, col: number): Cell[] => [
  [rowIndex, col],
  [rowIndex, col + 1],
  [rowIndex, col + 2],
  [rowIndex, col + 3],
];

const col = (colIndex: number, rowStart: number): Cell[] => [
  [rowStart, colIndex],
  [rowStart + 1, colIndex],
  [rowStart + 2, colIndex],
  [rowStart + 3, colIndex],
];

interface RawTemplate {
  size: PackingSize;
  motif: string;
  pieces: Cell[][];
}

const RAW_TEMPLATES: readonly RawTemplate[] = [
  {
    size: 4,
    motif: "Presente",
    pieces: [row(0, 0), row(1, 0), row(2, 0)],
  },
  {
    size: 4,
    motif: "Sino",
    pieces: [
      [[0, 1], [0, 2], [1, 1], [1, 2]],
      [[1, 0], [2, 0], [2, 1], [3, 1]],
      [[1, 3], [2, 2], [2, 3], [3, 2]],
    ],
  },
  {
    size: 4,
    motif: "Estrela",
    pieces: [block(0, 0), block(0, 2), row(2, 0)],
  },
  {
    size: 5,
    motif: "Pinheiro",
    pieces: [block(0, 0), block(0, 2), block(2, 0), block(2, 2), col(4, 0)],
  },
  {
    size: 5,
    motif: "Vela",
    pieces: [col(0, 0), block(0, 1), block(0, 3), block(2, 1), block(2, 3)],
  },
  {
    size: 5,
    motif: "Casa",
    pieces: [block(0, 0), block(0, 2), block(2, 0), block(2, 2), col(4, 0)],
  },
  {
    size: 6,
    motif: "Trenó",
    pieces: [block(0, 0), block(0, 2), block(0, 4), block(2, 0), block(2, 2), block(2, 4), row(4, 0)],
  },
  {
    size: 6,
    motif: "Rena",
    pieces: [row(0, 0), block(1, 0), block(1, 2), block(1, 4), block(3, 0), block(3, 2), block(3, 4)],
  },
  {
    size: 6,
    motif: "Boneco de neve",
    pieces: [block(0, 0), block(0, 2), block(0, 4), block(2, 0), block(2, 2), block(2, 4), row(4, 2)],
  },
];


const normalize = (cells: readonly Cell[]): Cell[] => {
  const minRow = Math.min(...cells.map(([rowIndex]) => rowIndex));
  const minCol = Math.min(...cells.map(([, colIndex]) => colIndex));
  return cells
    .map(([rowIndex, colIndex]): Cell => [rowIndex - minRow, colIndex - minCol])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
};

const fromRaw = (raw: RawTemplate): PackingTemplate => {
  const target = new Set<number>();
  const pieces: PackingPiece[] = [];
  const solution: Record<string, PackingPlacement> = {};
  raw.pieces.forEach((cells, index) => {
    const id = `piece-${index + 1}`;
    const minRow = Math.min(...cells.map(([rowIndex]) => rowIndex));
    const minCol = Math.min(...cells.map(([, colIndex]) => colIndex));
    for (const [rowIndex, colIndex] of cells) target.add(rowIndex * raw.size + colIndex);
    pieces.push({
      id,
      label: `Peça ${index + 1}`,
      pattern: PATTERNS[index % PATTERNS.length],
      cells: normalize(cells),
    });
    solution[id] = { row: minRow, col: minCol, rotation: 0 };
  });
  return { size: raw.size, motif: raw.motif, target: [...target].sort((a, b) => a - b), pieces, solution };
};

/** Read-only templates for the tiling test; the UI never reads them. */
export const PACKING_TEMPLATES: readonly PackingTemplate[] = RAW_TEMPLATES.map(fromRaw);

const shuffle = <T>(rng: Rng, items: readonly T[]): T[] => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

export const generatePacking = (size: PackingSize, seed: string): PackingGenerated => {
  const rng = new Rng(seed, "packing");
  const options = PACKING_TEMPLATES.filter((template) => template.size === size);
  const template = options[rng.int(0, options.length - 1)];
  return { target: template.target, pieces: shuffle(rng, template.pieces), solution: template.solution };
};

export const rotateCells = (cells: readonly Cell[], rotation: PackingRotation): Cell[] => {
  let out: Cell[] = cells.map(([rowIndex, colIndex]) => [rowIndex, colIndex]);
  for (let step = 0; step < rotation; step++) {
    out = out.map(([rowIndex, colIndex]): Cell => [colIndex, -rowIndex]);
  }
  return normalize(out);
};

/** Absolute target cells of a placement, or null when the piece leaves the silhouette or the board. */
export const placeCells = (
  puzzle: PackingGenerated,
  size: number,
  piece: PackingPiece,
  placement: PackingPlacement
): number[] | null => {
  const target = new Set(puzzle.target);
  const cells = rotateCells(piece.cells, placement.rotation);
  const out: number[] = [];
  for (const [rowIndex, colIndex] of cells) {
    const absoluteRow = placement.row + rowIndex;
    const absoluteCol = placement.col + colIndex;
    if (absoluteRow < 0 || absoluteRow >= size || absoluteCol < 0 || absoluteCol >= size) return null;
    const index = absoluteRow * size + absoluteCol;
    if (!target.has(index)) return null;
    out.push(index);
  }
  return out;
};

export const packingSolved = (
  puzzle: PackingGenerated,
  size: number,
  placements: Readonly<Record<string, PackingPlacement | undefined>>
): boolean => {
  const covered = new Set<number>();
  for (const piece of puzzle.pieces) {
    const placement = placements[piece.id];
    if (!placement) return false;
    const cells = placeCells(puzzle, size, piece, placement);
    if (!cells) return false;
    for (const cell of cells) {
      if (covered.has(cell)) return false;
      covered.add(cell);
    }
  }
  return covered.size === puzzle.target.length;
};
