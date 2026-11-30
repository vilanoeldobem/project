/** One small SVG per token art, so every board reads as its own game without colour-only state. */
import type { TokenArt } from "../game/story-games";

const BARS = 5;

export function TokenGlyph({ art }: { art: TokenArt }) {
  const props = {
    width: 44,
    height: 44,
    viewBox: "0 0 48 48",
    "aria-hidden": true,
    focusable: "false",
    className: `glyph glyph--${art.kind}`,
  } as const;
  switch (art.kind) {
    case "bell":
      return (
        <svg {...props}>
          <path d="M24 5c7 0 10 6 10 14v8l4 5H10l4-5v-8c0-8 3-14 10-14Z" fill="currentColor" opacity="0.85" />
          <circle cx="24" cy="35" r="3" fill="currentColor" />
          <rect x="15" y="41" width={Math.min(art.steps, 6) * 3} height="3" rx="1.5" fill="currentColor" />
        </svg>
      );
    case "tone":
      return (
        <svg {...props}>
          {Array.from({ length: BARS }, (_, i) => (
            <rect key={i} x={6 + i * 8} y={40 - (i < art.steps ? (i + 1) * 7 : 4)} width="5" height={i < art.steps ? (i + 1) * 7 : 4} rx="1.5" fill="currentColor" opacity={i < art.steps ? 0.9 : 0.3} />
          ))}
        </svg>
      );
    case "thread":
      return (
        <svg {...props}>
          <rect x="12" y="10" width="18" height="26" rx="4" fill="none" stroke="currentColor" strokeWidth="3" />
          {Array.from({ length: Math.min(art.steps, 6) }, (_, i) => (
            <rect key={i} x={15 + i * 3} y="13" width="1.6" height="20" fill="currentColor" />
          ))}
          <path d="M30 30c8 0 8 10 0 10" fill="none" stroke="currentColor" strokeWidth="2.5" />
        </svg>
      );
    case "route":
      return (
        <svg {...props}>
          <path d="M8 38c8-4 4-14 12-16s8-10 20-12" fill="none" stroke="currentColor" strokeWidth="3" strokeDasharray="5 4" />
          {Array.from({ length: Math.min(art.steps, 6) }, (_, i) => (
            <circle key={i} cx={8 + i * 6} cy={38 - i * 4.4} r="3" fill="currentColor" />
          ))}
        </svg>
      );
    case "voice":
      return (
        <svg {...props}>
          {[0, 1, 2].map((line) => (
            <path key={line} d={`M6 ${16 + line * 8}q6-8 12 0t12 0t12 0`} fill="none" stroke="currentColor" strokeWidth={1 + art.steps * 0.4} opacity={0.55 + line * 0.15} />
          ))}
        </svg>
      );
    case "constellation":
      return (
        <svg {...props}>
          <polyline points={art.points.map(([x, y]) => `${x * 2} ${y * 2}`).join(" ")} fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.7" />
          {art.points.map(([x, y], i) => (
            <circle key={i} cx={x * 2} cy={y * 2} r="3" fill="currentColor" />
          ))}
        </svg>
      );
    case "reflection":
      return (
        <svg {...props}>
          <path d="M24 6a16 16 0 0 1 0 32Z" fill="currentColor" opacity={0.35 + art.tone * 0.15} />
          <path d="M24 6a16 16 0 0 0 0 32Z" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="4 3" />
          <path d="M8 26h32" stroke="currentColor" strokeWidth="2" opacity="0.5" />
        </svg>
      );
    case "footprint":
      return (
        <svg {...props}>
          <ellipse cx="18" cy="24" rx={4 + art.size} ry={6 + art.size} fill="currentColor" opacity="0.85" />
          <ellipse cx="32" cy="30" rx={3 + art.size} ry={4 + art.size} fill="currentColor" opacity="0.55" />
          <circle cx="14" cy={12 + art.size * 2} r="2" fill="currentColor" />
          <circle cx="21" cy={12 + art.size * 2} r="2" fill="currentColor" />
        </svg>
      );
    case "oven":
      return (
        <svg {...props}>
          <path d="M10 40V22a14 14 0 0 1 28 0v18Z" fill="none" stroke="currentColor" strokeWidth="3" />
          <path d="M16 40V24a8 8 0 0 1 16 0v16Z" fill="currentColor" opacity="0.3" />
          <path d="M20 10c0-4 4-4 4-8M26 12c0-4 4-4 4-8" fill="none" stroke="currentColor" strokeWidth="2" />
          <text x="24" y="36" textAnchor="middle" fontSize="12" fill="currentColor">{art.step}</text>
        </svg>
      );
    case "flower":
      return (
        <svg {...props} className={`${props.className}${art.season ? ` glyph--season-${art.season}` : ""}`}>
          {[0, 72, 144, 216, 288].map((angle) => (
            <ellipse key={angle} cx="24" cy="14" rx="5" ry="8" fill="currentColor" transform={`rotate(${angle} 24 24)`} opacity="0.8" />
          ))}
          <circle cx="24" cy="24" r="5" fill="currentColor" />
        </svg>
      );
    case "tile":
      return (
        <svg {...props}>
          <rect x="6" y="6" width="36" height="36" rx="5" fill="none" stroke="currentColor" strokeWidth="2.5" />
          {art.shape === "star" && <path d="m24 12 3.5 7 8 1-6 5.5 1.5 8-7-4-7 4 1.5-8-6-5.5 8-1Z" fill="currentColor" />}
          {art.shape === "bell" && <path d="M24 12c5 0 7 4 7 9v5l3 4H14l3-4v-5c0-5 2-9 7-9Zm0 20a2.5 2.5 0 0 0 5 0" fill="currentColor" />}
          {art.shape === "gift" && <><rect x="12" y="20" width="24" height="16" rx="2" fill="currentColor" /><rect x="22" y="14" width="4" height="24" fill="var(--cream)" /><rect x="12" y="26" width="24" height="3" fill="var(--cream)" /></>}
          {art.shape === "doll" && <><circle cx="24" cy="16" r="6" fill="currentColor" /><rect x="20" y="22" width="8" height="12" rx="3" fill="currentColor" /><rect x="14" y="24" width="5" height="8" rx="2" fill="currentColor" /><rect x="29" y="24" width="5" height="8" rx="2" fill="currentColor" /></>}
          {art.shape === "ribbon" && <path d="M12 14h10l4 8 4-8h8l-8 10 8 10h-8l-4-8-4 8H12l8-10Z" fill="currentColor" />}
        </svg>
      );
    case "letter":
      return (
        <svg {...props}>
          <rect x="7" y="14" width="34" height="22" rx="3" fill="none" stroke="currentColor" strokeWidth="3" />
          <path d="m9 17 15 11 15-11" fill="none" stroke="currentColor" strokeWidth="2.5" />
        </svg>
      );
    case "house":
      return (
        <svg {...props}>
          <path d="m8 22 16-12 16 12" fill="none" stroke="currentColor" strokeWidth="3" />
          <path d="M12 22v16h24V22" fill="none" stroke="currentColor" strokeWidth="3" />
          <rect x="21" y="28" width="6" height="10" fill="currentColor" />
        </svg>
      );
    case "lantern":
      return (
        <svg {...props}>
          <path d="M24 4v6M16 12h16l3 12H13Z" fill="currentColor" opacity="0.85" />
          <rect x="16" y="26" width="16" height="10" rx="2" fill="currentColor" opacity={0.3 + art.tone * 0.15} />
          <path d="M20 40h8" stroke="currentColor" strokeWidth="3" />
        </svg>
      );
    case "portion":
      return (
        <svg {...props}>
          <circle cx="24" cy="26" r={8 + Math.min(art.weight, 5) * 1.4} fill="currentColor" opacity="0.7" />
          <text x="24" y="30" textAnchor="middle" fontSize="11" fill="var(--cream)">{art.weight}</text>
        </svg>
      );
  }
}
