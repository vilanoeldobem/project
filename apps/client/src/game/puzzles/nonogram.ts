/**
 * Nonogram ("Pintura por Números"): hand-authored motifs, their row/column clues and a line solver used only by
 * the tests to prove every template has one solution. Generation picks a template and a seeded rotation/mirror;
 * no solver runs in the browser. Pure: no Math.random, no clock.
 */
import { Rng } from "../../scene/gen/rng";

export type NonogramSize = 5 | 10 | 15;

export interface NonogramGenerated {
  rows: number[][];
  cols: number[][];
  solution: number[];
  motif: string;
}

interface RawTemplate {
  size: NonogramSize;
  motif: string;
  rows: readonly string[];
}

const RAW_TEMPLATES: readonly RawTemplate[] = [
  {
    size: 5,
    motif: "Estrela",
    rows: [
      "..#..",
      ".###.",
      "#####",
      ".###.",
      "..#..",
    ],
  },
  {
    size: 5,
    motif: "Sino",
    rows: [
      "..#..",
      ".###.",
      "#####",
      "..#..",
      "..#..",
    ],
  },
  {
    size: 5,
    motif: "Presente",
    rows: [
      "#####",
      "#...#",
      "#####",
      "#...#",
      "#####",
    ],
  },
  {
    size: 5,
    motif: "Vela",
    rows: [
      "..#..",
      ".###.",
      "..#..",
      ".###.",
      ".###.",
    ],
  },
  {
    size: 5,
    motif: "Casa",
    rows: [
      "..#..",
      ".###.",
      "#####",
      "#.#.#",
      "#####",
    ],
  },
  {
    size: 5,
    motif: "Flor",
    rows: [
      ".#.#.",
      "#####",
      ".###.",
      "#####",
      ".#.#.",
    ],
  },
  {
    size: 10,
    motif: "Pinheiro",
    rows: [
      ".....#....",
      ".....#....",
      "....###...",
      "...#####..",
      ".....#....",
      "....###...",
      "...#####..",
      "..#######.",
      ".....#....",
      ".....#....",
    ],
  },
  {
    size: 10,
    motif: "Vela",
    rows: [
      ".....#....",
      "....##....",
      ".....#....",
      "....#.....",
      "...###....",
      "..#...#...",
      "..#...#...",
      "..#...#...",
      "..#####...",
      "..........",
    ],
  },
  {
    size: 10,
    motif: "Casa",
    rows: [
      "....#.....",
      "...###....",
      "..#####...",
      ".#######..",
      ".#.....#..",
      ".#..#..#..",
      ".#..#..#..",
      ".#.....#..",
      ".#####.#..",
      "..........",
    ],
  },
  {
    size: 15,
    motif: "Rena",
    rows: [
      "...............",
      "...#...........",
      "..###..........",
      "..#.#..........",
      "..#..#.........",
      "...#..#........",
      "....####.......",
      "...######......",
      "..########.....",
      "..###..###.....",
      "..########.....",
      "..########.....",
      "...######......",
      "....####.......",
      "...............",
    ],
  },
  {
    size: 15,
    motif: "Boneco de neve",
    rows: [
      "......###......",
      ".....#####.....",
      ".....#.#.#.....",
      ".....#####.....",
      "......###......",
      ".......#.......",
      "....#######....",
      "...##.###.##...",
      "...#########...",
      "...##.###.##...",
      "....#######....",
      ".......#.......",
      "....#######....",
      "...##.###.##...",
      "....#######....",
    ],
  },
  {
    size: 15,
    motif: "Trenó",
    rows: [
      "...............",
      "....##.........",
      "...####........",
      "....##.........",
      "....#####......",
      "...#....##.....",
      "..#......##....",
      "..#.......#....",
      "...#......#....",
      "....#####.#....",
      "...#######.....",
      "..#########....",
      "..##..#..##....",
      "..#...#...#....",
      "..#########....",
    ],
  },
];

const cellsOf = (size: number, rows: readonly string[]): Set<number> => {
  if (rows.length !== size) throw new Error(`nonogram template with ${rows.length} rows for size ${size}`);
  const cells = new Set<number>();
  rows.forEach((line, row) => {
    if (line.length !== size) throw new Error(`nonogram row ${row} has ${line.length} cells for size ${size}`);
    for (let col = 0; col < size; col++) if (line[col] === "#") cells.add(row * size + col);
  });
  return cells;
};

export interface NonogramTemplate {
  size: NonogramSize;
  motif: string;
  cells: ReadonlySet<number>;
}

/** Read-only templates for the uniqueness test; the UI never reads them. */
export const NONOGRAM_TEMPLATES: readonly NonogramTemplate[] = RAW_TEMPLATES.map((template) => ({
  size: template.size,
  motif: template.motif,
  cells: cellsOf(template.size, template.rows),
}));

export const cluesOf = (line: readonly boolean[]): number[] => {
  const clues: number[] = [];
  let run = 0;
  for (const filled of line) {
    if (filled) run++;
    else if (run) {
      clues.push(run);
      run = 0;
    }
  }
  if (run) clues.push(run);
  return clues;
};

export const nonogramClues = (size: number, cells: ReadonlySet<number>): { rows: number[][]; cols: number[][] } => ({
  rows: Array.from({ length: size }, (_, row) =>
    cluesOf(Array.from({ length: size }, (_, col) => cells.has(row * size + col)))
  ),
  cols: Array.from({ length: size }, (_, col) =>
    cluesOf(Array.from({ length: size }, (_, row) => cells.has(row * size + col)))
  ),
});

const patterns = new Map<string, number[]>();

const linePatterns = (clue: readonly number[], size: number): number[] => {
  const key = `${size}:${clue.join(",")}`;
  const cached = patterns.get(key);
  if (cached) return cached;
  const out: number[] = [];
  const place = (group: number, start: number, mask: number) => {
    if (group === clue.length) {
      out.push(mask);
      return;
    }
    const rest = clue.slice(group).reduce((sum, run) => sum + run, 0) + (clue.length - group - 1);
    for (let at = start; at + rest <= size; at++) {
      let next = mask;
      for (let run = 0; run < clue[group]; run++) next |= 1 << (at + run);
      place(group + 1, at + clue[group] + 1, next);
    }
  };
  place(0, 0, 0);
  patterns.set(key, out);
  return out;
};

const allBits = (size: number) => (1 << size) - 1;

/**
 * Up to `limit` solutions as sets of filled cells. A clue that does not fit, a wrong number of lines or a
 * contradiction yields `[]`. The line propagation and a single branch at the first unknown cell are enough for
 * the fifteen-by-fifteen village motifs.
 */
export const nonogramSolutions = (
  size: number,
  rows: readonly (readonly number[])[],
  cols: readonly (readonly number[])[],
  limit = 2
): Set<number>[] => {
  if (rows.length !== size || cols.length !== size) return [];
  if (rows.some((clue) => clue.some((run) => !Number.isInteger(run) || run < 1))) return [];
  if (cols.some((clue) => clue.some((run) => !Number.isInteger(run) || run < 1))) return [];
  const cells = size * size;
  const known = new Int8Array(cells).fill(-1);
  const results: Set<number>[] = [];
  const target = Math.max(1, limit);
  const compatible = (mask: number, filled: number, empty: number) =>
    (mask & empty) === 0 && (~mask & filled & allBits(size)) === 0;
  const propagate = (): boolean => {
    let changed = true;
    while (changed) {
      changed = false;
      for (let row = 0; row < size; row++) {
        let filled = 0;
        let empty = 0;
        for (let col = 0; col < size; col++) {
          const value = known[row * size + col];
          if (value === 1) filled |= 1 << col;
          else if (value === 0) empty |= 1 << col;
        }
        const options = linePatterns(rows[row], size);
        let forced = allBits(size);
        let union = 0;
        let count = 0;
        for (const mask of options) {
          if (!compatible(mask, filled, empty)) continue;
          count++;
          forced &= mask;
          union |= mask;
        }
        if (count === 0) return false;
        for (let col = 0; col < size; col++) {
          const index = row * size + col;
          if (known[index] !== -1) continue;
          if (forced & (1 << col)) {
            known[index] = 1;
            changed = true;
          } else if ((union & (1 << col)) === 0) {
            known[index] = 0;
            changed = true;
          }
        }
      }
      for (let col = 0; col < size; col++) {
        let filled = 0;
        let empty = 0;
        for (let row = 0; row < size; row++) {
          const value = known[row * size + col];
          if (value === 1) filled |= 1 << row;
          else if (value === 0) empty |= 1 << row;
        }
        const options = linePatterns(cols[col], size);
        let forced = allBits(size);
        let union = 0;
        let count = 0;
        for (const mask of options) {
          if (!compatible(mask, filled, empty)) continue;
          count++;
          forced &= mask;
          union |= mask;
        }
        if (count === 0) return false;
        for (let row = 0; row < size; row++) {
          const index = row * size + col;
          if (known[index] !== -1) continue;
          if (forced & (1 << row)) {
            known[index] = 1;
            changed = true;
          } else if ((union & (1 << row)) === 0) {
            known[index] = 0;
            changed = true;
          }
        }
      }
    }
    return true;
  };
  const search = (): void => {
    if (results.length >= target) return;
    const snapshot = known.slice();
    if (!propagate()) {
      known.set(snapshot);
      return;
    }
    let first = -1;
    for (let index = 0; index < cells; index++) {
      if (known[index] === -1) {
        first = index;
        break;
      }
    }
    if (first === -1) {
      const solution = new Set<number>();
      for (let index = 0; index < cells; index++) if (known[index] === 1) solution.add(index);
      results.push(solution);
      known.set(snapshot);
      return;
    }
    for (const value of [1, 0] as const) {
      known[first] = value;
      search();
      known.set(snapshot);
      if (results.length >= target) return;
    }
  };
  search();
  return results;
};

export const nonogramSolved = (puzzle: NonogramGenerated, filled: ReadonlySet<number>): boolean => {
  const solution = new Set(puzzle.solution);
  for (const cell of filled) if (!solution.has(cell)) return false;
  return puzzle.solution.every((cell) => filled.has(cell));
};

const transform = (
  cells: ReadonlySet<number>,
  size: number,
  rotation: 0 | 1 | 2 | 3,
  mirror: boolean
): Set<number> => {
  let matrix = Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, col) => cells.has(row * size + col))
  );
  if (mirror) matrix = matrix.map((line) => [...line].reverse());
  for (let step = 0; step < rotation; step++) {
    matrix = Array.from({ length: size }, (_, row) =>
      Array.from({ length: size }, (_, col) => matrix[size - 1 - col][row])
    );
  }
  const out = new Set<number>();
  matrix.forEach((line, row) => line.forEach((filled, col) => filled && out.add(row * size + col)));
  return out;
};

export const generateNonogram = (size: NonogramSize, seed: string): NonogramGenerated => {
  const rng = new Rng(seed, "nonogram");
  const options = NONOGRAM_TEMPLATES.filter((template) => template.size === size);
  const template = options[rng.int(0, options.length - 1)];
  const rotation = rng.int(0, 3) as 0 | 1 | 2 | 3;
  const mirror = rng.chance(0.5);
  const cells = transform(template.cells, size, rotation, mirror);
  const clues = nonogramClues(size, cells);
  return { rows: clues.rows, cols: clues.cols, solution: [...cells].sort((a, b) => a - b), motif: template.motif };
};
