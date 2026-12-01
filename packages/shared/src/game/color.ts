/**
 * Named colour variations shared by generated content and the premium skin catalogue.
 * A generator or skin never invents a free hex value: new tones are named derivations of `PALETTE`.
 */

/** Scales an sRGB hex colour (k < 1 darker, k > 1 lighter), clamped; returns upper-case #RRGGBB. */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  const [r, g, b] = [ch((n >> 16) & 255), ch((n >> 8) & 255), ch(n & 255)];
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0").toUpperCase()}`;
}
