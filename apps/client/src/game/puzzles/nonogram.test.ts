/** The nonogram templates and solver: unique clues, a deterministic drawing and invalid input. */
import { describe, expect, it } from "vitest";

import {
  NONOGRAM_TEMPLATES,
  cluesOf,
  generateNonogram,
  nonogramClues,
  nonogramSolutions,
  nonogramSolved,
} from "./nonogram";

describe("nonogram", () => {
  it("has exactly one solution per template", () => {
    for (const template of NONOGRAM_TEMPLATES) {
      const { rows, cols } = nonogramClues(template.size, template.cells);
      expect(nonogramSolutions(template.size, rows, cols, 2), `${template.motif} ${template.size}`).toHaveLength(1);
    }
  }, 30_000);

  it("computes the clues and validates a solution", () => {
    const puzzle = generateNonogram(10, "seed-0");
    expect(puzzle.rows).toHaveLength(10);
    expect(puzzle.cols).toHaveLength(10);
    expect(puzzle.rows).toEqual(nonogramClues(10, new Set(puzzle.solution)).rows);
    expect(nonogramSolved(puzzle, new Set(puzzle.solution))).toBe(true);
    expect(nonogramSolved(puzzle, new Set(puzzle.solution.slice(1)))).toBe(false);
    const extra = new Set(puzzle.solution);
    for (let cell = 0; cell < 100 && extra.size === puzzle.solution.length; cell++) if (!extra.has(cell)) extra.add(cell);
    expect(nonogramSolved(puzzle, extra)).toBe(false);
    expect(cluesOf([true, true, false, true])).toEqual([2, 1]);
    expect(cluesOf([false, false])).toEqual([]);
  });

  it("is deterministic and varies across seeds", () => {
    expect(generateNonogram(15, "seed-0")).toEqual(generateNonogram(15, "seed-0"));
    const fingerprints = new Set(Array.from({ length: 12 }, (_, index) => JSON.stringify(generateNonogram(5, `seed-${index}`))));
    expect(fingerprints.size).toBeGreaterThanOrEqual(6);
    for (const size of [5, 10, 15] as const) {
      for (const seed of ["seed-0", "seed-1", "seed-2"]) {
        const puzzle = generateNonogram(size, seed);
        const solutions = nonogramSolutions(size, puzzle.rows, puzzle.cols, 2);
        expect(solutions).toHaveLength(1);
        expect([...solutions[0]].sort((a, b) => a - b)).toEqual(puzzle.solution);
      }
    }
  });

  it("rejects malformed clues", () => {
    expect(nonogramSolutions(5, [], [], 2)).toEqual([]);
    expect(nonogramSolutions(5, Array.from({ length: 5 }, () => [6]), Array.from({ length: 5 }, () => [1]), 2)).toEqual([]);
    expect(nonogramSolutions(5, Array.from({ length: 5 }, () => [0]), Array.from({ length: 5 }, () => []), 2)).toEqual([]);
  });
});
