/** The packing templates: every silhouette tiles, rotations are stable and invalid placements are refused. */
import { describe, expect, it } from "vitest";

import { PACKING_TEMPLATES, generatePacking, packingSolved, placeCells, rotateCells } from "./packing";

describe("packing", () => {
  it("has nine templates and every authored tiling covers its silhouette", () => {
    expect(PACKING_TEMPLATES).toHaveLength(9);
    const expected: Record<number, number> = { 4: 12, 5: 20, 6: 28 };
    for (const template of PACKING_TEMPLATES) {
      expect(template.target.length, template.motif).toBe(expected[template.size]);
      expect(template.pieces.length, template.motif).toBe(template.size === 4 ? 3 : template.size === 5 ? 5 : 7);
      expect(packingSolved(template, template.size, template.solution), template.motif).toBe(true);
    }
  });

  it("normalizes rotations and keeps the piece area", () => {
    for (const template of PACKING_TEMPLATES) {
      for (const piece of template.pieces) {
        const original = rotateCells(piece.cells, 0);
        for (const rotation of [1, 2, 3] as const) {
          expect(rotateCells(piece.cells, rotation)).toHaveLength(piece.cells.length);
        }
        expect(rotateCells(rotateCells(piece.cells, 1), 3)).toEqual(original);
      }
    }
  });

  it("refuses placements outside the silhouette and detects overlaps", () => {
    const puzzle = generatePacking(5, "seed-0");
    const piece = puzzle.pieces[0];
    expect(placeCells(puzzle, 6, piece, { row: 5, col: 5, rotation: 0 })).toBeNull();
    const outside = Array.from({ length: 25 }, (_, index) => index).find((index) => !puzzle.target.includes(index));
    expect(outside).toBeDefined();
    expect(placeCells(puzzle, 5, piece, { row: Math.floor(outside! / 5), col: outside! % 5, rotation: 0 })).toBeNull();
    const solution = { ...puzzle.solution };
    expect(packingSolved(puzzle, 5, solution)).toBe(true);
    const [first, second] = puzzle.pieces;
    if (first && second) {
      solution[second.id] = solution[first.id];
      expect(packingSolved(puzzle, 5, solution)).toBe(false);
    }
  });

  it("is deterministic and varies across seeds", () => {
    for (const size of [4, 5, 6] as const) {
      expect(generatePacking(size, "seed-0")).toEqual(generatePacking(size, "seed-0"));
      const fingerprints = new Set(
        Array.from({ length: 12 }, (_, index) => JSON.stringify(generatePacking(size, `seed-${index}`)))
      );
      expect(fingerprints.size, `size ${size}`).toBeGreaterThanOrEqual(6);
    }
  });
});
