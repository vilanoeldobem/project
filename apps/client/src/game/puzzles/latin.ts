/**
 * Latin-square puzzles: the campanário grid (Sudoku) and the towers (Skyscrapers). Pure and seeded: no
 * `Math.random`, no clock, no three.js. The solver counts up to `limit` solutions with bitmask candidates and
 * minimum-remaining-values; generation removes givens while exactly one solution remains. Sudoku adds boxes,
 * Skyscrapers adds the four visibility rails.
 */
import { Rng } from "../../scene/gen/rng";

export interface LatinRules {
  size: number;
  /** Box height in rows; 1 means no box rule. */
  boxRows: number;
  /** Box width in columns; 1 means no box rule. */
  boxCols: number;
}

export interface SkylineClues {
  north: number[];
  south: number[];
  east: number[];
  west: number[];
}

const bit = (value: number) => 1 << (value - 1);
const popcount = (mask: number) => {
  let count = 0;
  for (let rest = mask; rest; rest &= rest - 1) count++;
  return count;
};

const boxIndex = (rules: LatinRules, index: number): number => {
  const { size, boxRows, boxCols } = rules;
  const row = Math.floor(index / size);
  const col = index % size;
  return Math.floor(row / boxRows) * Math.ceil(size / boxCols) + Math.floor(col / boxCols);
};

/** How many records a line shows from its near edge. */
export const visibility = (line: readonly number[]): number => {
  let tallest = 0;
  let seen = 0;
  for (const value of line) {
    if (value > tallest) {
      tallest = value;
      seen++;
    }
  }
  return seen;
};

export const skylineClues = (solution: readonly number[], size: number): SkylineClues => {
  const rows = Array.from({ length: size }, (_, row) => solution.slice(row * size, row * size + size));
  const cols = Array.from({ length: size }, (_, col) =>
    Array.from({ length: size }, (_, row) => solution[row * size + col])
  );
  return {
    north: cols.map((line) => visibility(line)),
    south: cols.map((line) => visibility([...line].reverse())),
    west: rows.map((line) => visibility(line)),
    east: rows.map((line) => visibility([...line].reverse())),
  };
};

const cluesSatisfied = (rules: LatinRules, values: readonly number[], clues: SkylineClues | null): boolean => {
  if (!clues) return true;
  const { size } = rules;
  for (let row = 0; row < size; row++) {
    const line = values.slice(row * size, row * size + size);
    if (line.some((value) => !value)) return false;
    if (visibility(line) !== clues.west[row] || visibility([...line].reverse()) !== clues.east[row]) return false;
  }
  for (let col = 0; col < size; col++) {
    const line = Array.from({ length: size }, (_, row) => values[row * size + col]);
    if (line.some((value) => !value)) return false;
    if (visibility(line) !== clues.north[col] || visibility([...line].reverse()) !== clues.south[col]) return false;
  }
  return true;
};

const validGivens = (rules: LatinRules, givens: readonly number[], clues: SkylineClues | null): boolean => {
  const { size } = rules;
  if (givens.length !== size * size) return false;
  for (const value of givens) if (!Number.isInteger(value) || value < 0 || value > size) return false;
  if (clues) {
    for (const rail of [clues.north, clues.south, clues.east, clues.west]) {
      if (rail.length !== size) return false;
      for (const clue of rail) if (!Number.isInteger(clue) || clue < 1 || clue > size) return false;
    }
  }
  return true;
};

/**
 * Up to `limit` solutions of the puzzle, row-major. `givens` uses 0 for an empty cell. An invalid size, a value out
 * of range, a duplicated given or a malformed clue rail yields `[]`. Pass `rng` only to vary the first complete
 * grid during generation; the solution count itself does not depend on the order.
 */
export function latinSolutions(
  rules: LatinRules,
  givens: readonly number[],
  clues: SkylineClues | null = null,
  limit = 2,
  rng?: Rng
): number[][] {
  const { size } = rules;
  if (!validGivens(rules, givens, clues)) return [];
  const cells = size * size;
  const values = givens.slice();
  const rowMask = new Array<number>(size).fill(0);
  const colMask = new Array<number>(size).fill(0);
  const boxes = Math.ceil(size / rules.boxRows) * Math.ceil(size / rules.boxCols);
  const boxMask = new Array<number>(boxes).fill(0);
  const apply = (index: number, value: number, on: boolean) => {
    const row = Math.floor(index / size);
    const col = index % size;
    const box = boxIndex(rules, index);
    const mask = bit(value);
    if (on) {
      rowMask[row] |= mask;
      colMask[col] |= mask;
      boxMask[box] |= mask;
    } else {
      rowMask[row] &= ~mask;
      colMask[col] &= ~mask;
      boxMask[box] &= ~mask;
    }
  };
  for (let index = 0; index < cells; index++) {
    const value = values[index];
    if (!value) continue;
    const row = Math.floor(index / size);
    const col = index % size;
    const box = boxIndex(rules, index);
    const mask = bit(value);
    if ((rowMask[row] & mask) || (colMask[col] & mask) || (boxMask[box] & mask)) return [];
    apply(index, value, true);
  }
  const candidates = (index: number): number => {
    const row = Math.floor(index / size);
    const col = index % size;
    const box = boxIndex(rules, index);
    return ((1 << size) - 1) & ~(rowMask[row] | colMask[col] | boxMask[box]);
  };
  const solutions: number[][] = [];
  const target = Math.max(1, limit);
  const search = () => {
    if (solutions.length >= target) return;
    let best = -1;
    let bestMask = 0;
    let bestCount = size + 1;
    for (let index = 0; index < cells; index++) {
      if (values[index]) continue;
      const mask = candidates(index);
      const count = popcount(mask);
      if (count === 0) return;
      if (count < bestCount) {
        best = index;
        bestMask = mask;
        bestCount = count;
        if (count === 1) break;
      }
    }
    if (best === -1) {
      if (cluesSatisfied(rules, values, clues)) solutions.push(values.slice());
      return;
    }
    const options: number[] = [];
    for (let value = 1; value <= size; value++) if (bestMask & bit(value)) options.push(value);
    if (rng) for (let i = options.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      [options[i], options[j]] = [options[j], options[i]];
    }
    for (const value of options) {
      values[best] = value;
      apply(best, value, true);
      search();
      apply(best, value, false);
      values[best] = 0;
      if (solutions.length >= target) return;
    }
  };
  search();
  return solutions;
}

export const gridComplete = (values: readonly number[]): boolean => values.every((value) => value > 0);

export const latinValid = (rules: LatinRules, values: readonly number[]): boolean => {
  const { size } = rules;
  if (values.length !== size * size) return false;
  if (values.some((value) => value < 1 || value > size)) return false;
  const groups: number[][] = [];
  for (let row = 0; row < size; row++) groups.push(Array.from({ length: size }, (_, col) => row * size + col));
  for (let col = 0; col < size; col++) groups.push(Array.from({ length: size }, (_, row) => row * size + col));
  if (rules.boxRows > 1 && rules.boxCols > 1) {
    for (let row = 0; row < size; row += rules.boxRows) {
      for (let col = 0; col < size; col += rules.boxCols) {
        const group: number[] = [];
        for (let r = row; r < row + rules.boxRows; r++) {
          for (let c = col; c < col + rules.boxCols; c++) group.push(r * size + c);
        }
        groups.push(group);
      }
    }
  }
  return groups.every((group) => new Set(group.map((index) => values[index])).size === size);
};

const markDuplicates = (group: readonly number[], values: readonly number[], out: boolean[]) => {
  const seen = new Map<number, number[]>();
  for (const index of group) {
    const value = values[index];
    if (!value) continue;
    const list = seen.get(value);
    if (list) list.push(index);
    else seen.set(value, [index]);
  }
  for (const list of seen.values()) if (list.length > 1) for (const index of list) out[index] = true;
};

/** Cells that repeat a value in their row, column or box; givens included. */
export const sudokuConflicts = (
  size: number,
  boxRows: number,
  boxCols: number,
  values: readonly number[]
): boolean[] => {
  const out = new Array<boolean>(size * size).fill(false);
  for (let row = 0; row < size; row++) {
    markDuplicates(Array.from({ length: size }, (_, col) => row * size + col), values, out);
  }
  for (let col = 0; col < size; col++) {
    markDuplicates(Array.from({ length: size }, (_, row) => row * size + col), values, out);
  }
  if (boxRows > 1 && boxCols > 1) {
    for (let row = 0; row < size; row += boxRows) {
      for (let col = 0; col < size; col += boxCols) {
        const group: number[] = [];
        for (let r = row; r < row + boxRows; r++) {
          for (let c = col; c < col + boxCols; c++) group.push(r * size + c);
        }
        markDuplicates(group, values, out);
      }
    }
  }
  return out;
};

/** Duplicated rows/columns and, once a row or column is full, a visibility clue it does not meet. */
export const skyscraperConflicts = (
  size: number,
  clues: SkylineClues,
  values: readonly number[]
): boolean[] => {
  const out = new Array<boolean>(size * size).fill(false);
  for (let row = 0; row < size; row++) {
    markDuplicates(Array.from({ length: size }, (_, col) => row * size + col), values, out);
  }
  for (let col = 0; col < size; col++) {
    markDuplicates(Array.from({ length: size }, (_, row) => row * size + col), values, out);
  }
  for (let row = 0; row < size; row++) {
    const line = values.slice(row * size, row * size + size);
    if (line.some((value) => !value)) continue;
    if (visibility(line) !== clues.west[row] || visibility([...line].reverse()) !== clues.east[row]) {
      for (let col = 0; col < size; col++) out[row * size + col] = true;
    }
  }
  for (let col = 0; col < size; col++) {
    const line = Array.from({ length: size }, (_, row) => values[row * size + col]);
    if (line.some((value) => !value)) continue;
    if (visibility(line) !== clues.north[col] || visibility([...line].reverse()) !== clues.south[col]) {
      for (let row = 0; row < size; row++) out[row * size + col] = true;
    }
  }
  return out;
};

const shuffle = <T>(rng: Rng, items: readonly T[]): T[] => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

const generateLatin = (
  rules: LatinRules,
  seed: string,
  targetGivens: number,
  withClues: boolean
): { givens: number[]; solution: number[]; clues: SkylineClues | null } => {
  const rng = new Rng(seed, "latin");
  const first = latinSolutions(rules, new Array<number>(rules.size * rules.size).fill(0), null, 1, rng)[0];
  if (!first) throw new Error("latin generation failed");
  const clues = withClues ? skylineClues(first, rules.size) : null;
  const givens = first.slice();
  let remaining = givens.length;
  const order = shuffle(rng, Array.from({ length: givens.length }, (_, index) => index));
  for (const index of order) {
    if (remaining <= targetGivens) break;
    const previous = givens[index];
    if (!previous) continue;
    givens[index] = 0;
    if (latinSolutions(rules, givens, clues, 2).length === 1) remaining--;
    else givens[index] = previous;
  }
  return { givens, solution: first, clues };
};

export interface SudokuGenerated {
  givens: number[];
  solution: number[];
  boxRows: 2 | 3;
  boxCols: 2 | 3;
}

export const generateSudoku = (size: 4 | 6 | 9, seed: string): SudokuGenerated => {
  const rules: LatinRules =
    size === 4 ? { size, boxRows: 2, boxCols: 2 } : size === 6 ? { size, boxRows: 2, boxCols: 3 } : { size, boxRows: 3, boxCols: 3 };
  const target = size === 4 ? 6 : size === 6 ? 16 : 40;
  const { givens, solution } = generateLatin(rules, seed, target, false);
  return { givens, solution, boxRows: rules.boxRows as 2 | 3, boxCols: rules.boxCols as 2 | 3 };
};

export interface SkyscrapersGenerated {
  givens: number[];
  solution: number[];
  clues: SkylineClues;
}

export const generateSkyscrapers = (size: 4 | 5 | 6, seed: string): SkyscrapersGenerated => {
  const rules: LatinRules = { size, boxRows: 1, boxCols: 1 };
  const target = size === 4 ? 4 : size === 5 ? 8 : 12;
  const { givens, solution, clues } = generateLatin(rules, seed, target, true);
  return { givens, solution, clues: clues! };
};
