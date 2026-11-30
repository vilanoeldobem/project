/** The Latin-square solver: unique generation, deterministic seeds, clues and invalid input. */
import { describe, expect, it } from "vitest";

import {
  generateSkyscrapers,
  generateSudoku,
  gridComplete,
  latinSolutions,
  latinValid,
  skylineClues,
  sudokuConflicts,
  visibility,
} from "./latin";

const SUDOKU = { size: 4, boxRows: 2, boxCols: 2 } as const;

describe("latin puzzles", () => {
  it("generates a unique, complete 4x4 and rejects malformed input", () => {
    const { givens, solution } = generateSudoku(4, "seed-0");
    expect(givens).toHaveLength(16);
    expect(solution).toHaveLength(16);
    expect(gridComplete(solution)).toBe(true);
    expect(latinValid(SUDOKU, solution)).toBe(true);
    expect(latinSolutions(SUDOKU, givens, null, 2)).toHaveLength(1);
    expect(latinSolutions(SUDOKU, [1, 1, 0, 0, ...new Array(12).fill(0)], null, 2)).toEqual([]);
    expect(latinSolutions(SUDOKU, [5, 0, 0, 0, ...new Array(12).fill(0)], null, 2)).toEqual([]);
    expect(latinSolutions(SUDOKU, [1, 2], null, 2)).toEqual([]);
    expect(latinSolutions(SUDOKU, new Array(16).fill(0), { north: [1], south: [1], east: [1], west: [1] }, 2)).toEqual([]);
  });

  it("generates 4x4, 6x6 and 9x9 uniquely and deterministically", () => {
    for (const size of [4, 6, 9] as const) {
      const rules =
        size === 4 ? { size, boxRows: 2 as const, boxCols: 2 as const } : size === 6 ? { size, boxRows: 2 as const, boxCols: 3 as const } : { size, boxRows: 3 as const, boxCols: 3 as const };
      const first = generateSudoku(size, "seed-0");
      expect(generateSudoku(size, "seed-0")).toEqual(first);
      expect(first.givens).toHaveLength(size * size);
      expect(latinSolutions(rules, first.givens, null, 2)).toHaveLength(1);
    }
    const started = performance.now();
    generateSudoku(9, "timed");
    expect(performance.now() - started).toBeLessThan(300);
  });

  it("generates towers with matching clues and unique solutions", () => {
    for (const size of [4, 5, 6] as const) {
      const rules = { size, boxRows: 1 as const, boxCols: 1 as const };
      const first = generateSkyscrapers(size, "seed-0");
      expect(generateSkyscrapers(size, "seed-0")).toEqual(first);
      expect(first.givens).toHaveLength(size * size);
      expect(skylineClues(first.solution, size)).toEqual(first.clues);
      expect(latinSolutions(rules, first.givens, first.clues, 2)).toHaveLength(1);
    }
  });

  it("counts visible records and marks duplicated rows", () => {
    expect(visibility([1, 2, 3, 4])).toBe(4);
    expect(visibility([4, 3, 2, 1])).toBe(1);
    expect(visibility([2, 1, 4, 3])).toBe(2);
    const conflicts = sudokuConflicts(4, 2, 2, [1, 1, 0, 0, ...new Array(12).fill(0)]);
    expect(conflicts.slice(0, 2)).toEqual([true, true]);
    expect(conflicts.slice(2).every((flag) => !flag)).toBe(true);
  });

  it("varies the display across seeds", () => {
    const fingerprints = new Set(Array.from({ length: 12 }, (_, index) => JSON.stringify(generateSudoku(6, `seed-${index}`).givens)));
    expect(fingerprints.size).toBeGreaterThanOrEqual(6);
  });
});
