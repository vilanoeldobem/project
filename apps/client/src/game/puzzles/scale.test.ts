/** The scale rules: a seeded odd portion, three outcomes and the weighing budget. */
import { describe, expect, it } from "vitest";

import { generateScale, scaleOutcome, scaleSolved, type ScalePuzzle } from "./scale";

const puzzle = (count: 6 | 9 | 12, seed: string, weighings: 2 | 3 = 2): ScalePuzzle => ({
  kind: "scale",
  rule: "",
  hint: "",
  weighings,
  ...generateScale(count, seed),
});

describe("scale", () => {
  it("generates deterministic trays with one odd portion", () => {
    const first = puzzle(9, "seed-0");
    expect(puzzle(9, "seed-0")).toEqual(first);
    expect(first.goods).toHaveLength(9);
    expect(new Set(first.goods.map((good) => good.id)).size).toBe(9);
    expect(new Set(first.goods.map((good) => good.label)).size).toBe(9);
    expect(first.goods.some((good) => good.id === first.oddId)).toBe(true);
    expect(first.goods.every((good) => good.pattern.length > 0)).toBe(true);
  });

  it("compares the odd portion and refuses invalid sides", () => {
    const game = puzzle(6, "seed-0");
    const odd = game.oddId;
    const other = game.goods.find((good) => good.id !== odd)!.id;
    expect(scaleOutcome(game, [odd], [other])).toBe("left");
    expect(scaleOutcome(game, [other], [odd])).toBe("right");
    expect(scaleOutcome(game, [], [])).toBe("equal");
    expect(scaleOutcome(game, [odd], [odd])).toBeNull();
    expect(scaleOutcome(game, ["missing"], [])).toBeNull();
    expect(scaleOutcome(game, [odd, odd], [])).toBeNull();
  });

  it("requires one weighing and the correct portion within the budget", () => {
    const game = puzzle(9, "seed-0", 2);
    const other = game.goods.find((good) => good.id !== game.oddId)!.id;
    expect(scaleSolved(game, game.oddId, 0)).toBe(false);
    expect(scaleSolved(game, game.oddId, 1)).toBe(true);
    expect(scaleSolved(game, other, 1)).toBe(false);
    expect(scaleSolved(game, game.oddId, 3)).toBe(false);
  });

  it("varies the trays across seeds", () => {
    const fingerprints = new Set(
      Array.from({ length: 12 }, (_, index) => JSON.stringify(generateScale(6, `seed-${index}`)))
    );
    expect(fingerprints.size).toBeGreaterThanOrEqual(6);
  });
});
