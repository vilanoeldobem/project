/**
 * Balança da Feira: one portion is heavier and the player has a limited number of weighings to find it. The
 * balance only compares totals; the pan tilt is decorative and the outcome is text. Pure and seeded.
 */
import { Rng } from "../../scene/gen/rng";
import type { PackingPattern } from "./packing";

export interface ScaleGood {
  id: string;
  label: string;
  pattern: PackingPattern;
}

export interface ScalePuzzle {
  kind: "scale";
  rule: string;
  hint: string;
  goods: ScaleGood[];
  oddId: string;
  weighings: 2 | 3;
}

export type ScaleOutcome = "left" | "right" | "equal";

const LABELS = [
  "Pão",
  "Maçã",
  "Queijo",
  "Mel",
  "Nozes",
  "Lã",
  "Vela",
  "Fita",
  "Biscoito",
  "Goiaba",
  "Castanha",
  "Canela",
] as const;
const PATTERNS: readonly PackingPattern[] = ["star", "stripe", "dot", "wave", "diamond", "grid", "snow"];

const shuffle = <T>(rng: Rng, items: readonly T[]): T[] => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

export const generateScale = (count: 6 | 9 | 12, seed: string): Pick<ScalePuzzle, "goods" | "oddId"> => {
  const rng = new Rng(seed, "scale");
  const goods = shuffle(rng, LABELS)
    .slice(0, count)
    .map((label, index): ScaleGood => ({ id: `portion-${index + 1}`, label, pattern: PATTERNS[index % PATTERNS.length] }));
  const odd = goods[rng.int(0, goods.length - 1)];
  return { goods, oddId: odd.id };
};

/** null when a side repeats a portion, uses an unknown id or the same portion appears on both sides. */
export const scaleOutcome = (
  puzzle: ScalePuzzle,
  left: readonly string[],
  right: readonly string[]
): ScaleOutcome | null => {
  const goods = new Set(puzzle.goods.map((good) => good.id));
  const seen = new Set<string>();
  for (const id of left) {
    if (!goods.has(id) || seen.has(id)) return null;
    seen.add(id);
  }
  const rightSeen = new Set<string>();
  for (const id of right) {
    if (!goods.has(id) || rightSeen.has(id) || seen.has(id)) return null;
    rightSeen.add(id);
  }
  const weight = (id: string) => (id === puzzle.oddId ? 2 : 1);
  const leftWeight = left.reduce((sum, id) => sum + weight(id), 0);
  const rightWeight = right.reduce((sum, id) => sum + weight(id), 0);
  return leftWeight === rightWeight ? "equal" : leftWeight > rightWeight ? "left" : "right";
};

export const scaleSolved = (puzzle: ScalePuzzle, accusedId: string, weighingsUsed: number): boolean =>
  accusedId === puzzle.oddId && weighingsUsed >= 1 && weighingsUsed <= puzzle.weighings;
