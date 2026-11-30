import type { ReactNode } from "react";

import type { MinigameId } from "@vila/shared/game/quests-v2/minigames";

/**
 * One small voxel-postcard per minigame (IMPL-0038 HUD pass). The catalogue needs a face, not only a label:
 * every drawing is the game's own motif on the same winter ground, so the fifteen cards read as one set and
 * still tell memory, music, logic, workshop and nature apart. Decorative only; the card's accessible name is
 * the play action.
 */
const C = {
  pine: "var(--pine)",
  leaf: "var(--leaf)",
  cream: "var(--cream)",
  cream2: "var(--cream-2)",
  red: "var(--red)",
  gold: "var(--gold)",
  gold2: "var(--gold-2)",
  ink: "var(--ink)",
} as const;

const BASE = (
  <>
    <rect width="320" height="132" fill={C.cream2} />
    <path d="M0 92c44-20 76-20 112-6 36 14 72 14 108 0 38-14 72-10 100 6v40H0Z" fill={C.cream} />
    <path d="M0 108c42-10 74-8 108 0 38 9 76 9 112 0 34-8 66-10 100 0v24H0Z" fill={C.gold2} opacity=".35" />
    <g fill={C.leaf} opacity=".55">
      <path d="M16 104 30 58l14 46Z" />
      <path d="M40 106 52 72l12 34Z" />
      <path d="M272 104 286 62l14 42Z" />
      <path d="M294 108 304 80l10 28Z" />
    </g>
    <path d="M-8 18c58 16 104-6 168 6s108 8 168-10" fill="none" stroke={C.pine} strokeWidth="1.5" opacity=".28" />
    <g fill={C.gold}>
      <circle cx="44" cy="22" r="2.5" />
      <circle cx="128" cy="18" r="2.5" />
      <circle cx="214" cy="22" r="2.5" />
      <circle cx="290" cy="18" r="2.5" />
    </g>
    <g fill={C.cream} opacity=".9">
      <circle cx="70" cy="44" r="1.8" />
      <circle cx="244" cy="48" r="1.5" />
      <circle cx="118" cy="72" r="1.4" />
      <circle cx="282" cy="70" r="1.8" />
      <circle cx="28" cy="64" r="1.3" />
    </g>
  </>
);

const MEMORY = (
  <g transform="translate(160 68)">
    {[-58, -20, 18, 56].map((x, index) => (
      <g key={x} transform={`translate(${x} 0) rotate(${(index - 1.5) * 6})`}>
        <rect x="-21" y="-32" width="42" height="56" rx="4" fill={C.cream} stroke={C.pine} strokeWidth="2" />
        <rect x="-16" y="-27" width="32" height="44" rx="2" fill={index % 2 ? C.gold2 : C.cream2} />
        {index === 0 && <path d="m0-16 4 8 9 1-7 6 2 9-8-4-8 4 2-9-7-6 9-1Z" fill={C.gold} />}
        {index === 1 && <path d="M0-18v20M-10-8h20" stroke={C.red} strokeWidth="4" />}
        {index === 2 && <path d="M0-18 9-4 0 12-9-4Z" fill={C.leaf} />}
        {index === 3 && <path d="M-9-8h18v8a9 9 0 0 1-18 0Z" fill={C.red} />}
      </g>
    ))}
  </g>
);

const BELL = (
  <g transform="translate(160 66)">
    <path d="M0-38c-19 0-30 16-30 34v8l-9 8h78l-9-8v-8c0-18-11-34-30-34Z" fill={C.gold} stroke={C.pine} strokeWidth="3" />
    <path d="M0-38v-6" stroke={C.pine} strokeWidth="3" />
    <circle cx="0" cy="17" r="5" fill={C.pine} />
    <path d="M-58-20c-8 8-8 18 0 26M58-20c8 8 8 18 0 26" fill="none" stroke={C.red} strokeWidth="3" strokeLinecap="round" />
    <path d="M-64-34v18M-70-28h12M64-34v18M58-28h12" stroke={C.pine} strokeWidth="2.5" strokeLinecap="round" />
  </g>
);

const THREAD = (
  <g>
    <path d="M52 78c24-44 54-40 78-10s54 30 78-12 38-34 62-12" fill="none" stroke={C.red} strokeWidth="3" strokeLinecap="round" />
    <g transform="translate(58 82)">
      <rect x="-12" y="-18" width="24" height="36" rx="4" fill={C.gold} stroke={C.pine} strokeWidth="2" />
      <path d="M-18-12h36M-18 12h36" stroke={C.pine} strokeWidth="2" />
      <path d="M-10 18h20" stroke={C.leaf} strokeWidth="2" />
    </g>
    <g transform="translate(262 46) rotate(35)">
      <path d="M-4-20h8v30h-8Z" fill={C.cream} stroke={C.pine} strokeWidth="2" />
      <path d="M0 10v16" stroke={C.pine} strokeWidth="2" />
      <circle cx="0" cy="28" r="3" fill={C.red} />
    </g>
  </g>
);

const SLED = (
  <g transform="translate(160 74)">
    <path d="M-88 8h176l-16 16H-72Z" fill={C.cream} stroke={C.pine} strokeWidth="3" />
    <path d="M-92 8h-14M88 8h14" stroke={C.pine} strokeWidth="3" strokeLinecap="round" />
    <path d="M-48 8V-16h62V8" fill={C.red} stroke={C.pine} strokeWidth="3" />
    <path d="M14 8V-28h42V8" fill={C.gold} stroke={C.pine} strokeWidth="3" />
    <path d="M-38-16h42M24-28h22" stroke={C.cream} strokeWidth="3" />
    <path d="m58-42 4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1Z" fill={C.gold} />
  </g>
);

const CHOIR = (
  <g transform="translate(160 78)">
    <ellipse cx="0" cy="34" rx="78" ry="9" fill={C.leaf} opacity=".4" />
    {[-46, 0, 46].map((x, index) => (
      <g key={x} transform={`translate(${x} 0)`}>
        <circle cx="0" cy="-30" r="11" fill={index === 1 ? C.gold : C.cream} stroke={C.pine} strokeWidth="2" />
        <path d="M-10-16h20l8 34H-18Z" fill={index === 1 ? C.red : C.pine} />
        <path d="M-8 18v12M8 18v12" stroke={C.pine} strokeWidth="3" strokeLinecap="round" />
      </g>
    ))}
    <path d="M-24-58v18M-30-52h12M36-62v20M30-56h12" stroke={C.red} strokeWidth="3" strokeLinecap="round" />
  </g>
);

const STARS = (
  <g transform="translate(160 68)">
    <rect x="-86" y="-46" width="172" height="92" rx="10" fill={C.pine} />
    <path d="M-66 24 24-30 68 8-26 38Z" fill="none" stroke={C.gold} strokeWidth="1.5" opacity=".7" />
    <g fill={C.gold}>
      <circle cx="-66" cy="24" r="3.5" />
      <circle cx="-12" cy="-6" r="3" />
      <circle cx="24" cy="-30" r="4" />
      <circle cx="54" cy="-14" r="2.5" />
      <circle cx="68" cy="8" r="3.5" />
      <circle cx="-26" cy="38" r="2.5" />
    </g>
    <path d="m24-30 4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1Z" fill={C.cream} transform="translate(0 -8) scale(.6)" />
  </g>
);

const LAKE = (
  <g transform="translate(160 76)">
    <ellipse cx="0" cy="18" rx="112" ry="30" fill={C.leaf} opacity=".45" />
    <ellipse cx="0" cy="16" rx="82" ry="18" fill={C.cream2} opacity=".55" />
    <circle cx="22" cy="-18" r="17" fill={C.cream} />
    <path d="M-24 12c22-8 34-8 54 0s32 8 54 0" fill="none" stroke={C.cream} strokeWidth="3" opacity=".8" />
    <g stroke={C.pine} strokeWidth="2" strokeLinecap="round">
      <path d="M-92 4v22M-98 10h12M-96 18h8M92 2v24M86 8h12M88 16h8" />
    </g>
    <path d="m22-42 3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1Z" fill={C.gold} transform="translate(-22 42) scale(.7)" />
  </g>
);

const FOOTPRINTS = (
  <g transform="translate(160 74)">
    <path d="M-100 22h200" stroke={C.pine} strokeWidth="10" strokeLinecap="round" opacity=".25" />
    <path d="M-100 22h200" stroke={C.cream} strokeWidth="5" strokeLinecap="round" />
    <g fill={C.pine} opacity=".8">
      <ellipse cx="-54" cy="4" rx="8" ry="12" transform="rotate(-18 -54 4)" />
      <ellipse cx="-30" cy="24" rx="8" ry="12" transform="rotate(-18 -30 24)" />
      <ellipse cx="-6" cy="4" rx="8" ry="12" transform="rotate(-18 -6 4)" />
      <ellipse cx="18" cy="24" rx="8" ry="12" transform="rotate(-18 18 24)" />
      <ellipse cx="42" cy="4" rx="8" ry="12" transform="rotate(-18 42 4)" />
    </g>
    <path d="M-92-4v-22M92-4v-22" stroke={C.gold} strokeWidth="4" strokeLinecap="round" />
  </g>
);

const OVEN = (
  <g transform="translate(160 78)">
    <rect x="-76" y="-48" width="152" height="76" rx="8" fill={C.red} stroke={C.pine} strokeWidth="3" />
    <path d="M-76-20h152M-76 8h152M-38-48v76M38-48v76" stroke={C.cream} strokeWidth="2" opacity=".55" />
    <path d="M-38 20v-28a38 38 0 0 1 76 0v28Z" fill={C.ink} stroke={C.pine} strokeWidth="3" />
    <ellipse cx="0" cy="8" rx="24" ry="10" fill={C.gold} />
    <path d="M-30-58c0-14 10-14 10-26M0-58c0-14 10-14 10-26M30-58c0-14 10-14 10-26" fill="none" stroke={C.cream} strokeWidth="3" strokeLinecap="round" opacity=".7" />
  </g>
);

const GARDEN = (
  <g transform="translate(160 82)">
    <path d="M-86 24h172" stroke={C.leaf} strokeWidth="6" strokeLinecap="round" />
    {[-52, 0, 52].map((x, index) => (
      <g key={x} transform={`translate(${x} 0)`}>
        <path d="M0 22V-20" stroke={C.leaf} strokeWidth="4" strokeLinecap="round" />
        <path d="M0-8c-14 0-18-10-18-18 12 0 18 6 18 18ZM0 2c14 0 18-10 18-18-12 0-18 6-18 18Z" fill={C.leaf} />
        <circle cx="0" cy="-28" r="10" fill={index === 1 ? C.red : C.gold} />
        <circle cx="0" cy="-28" r="4" fill={C.cream} />
      </g>
    ))}
  </g>
);

const GIFTS = (
  <g transform="translate(160 78)">
    <rect x="-72" y="0" width="82" height="42" rx="4" fill={C.red} stroke={C.pine} strokeWidth="2.5" />
    <rect x="-62" y="-42" width="72" height="42" rx="4" fill={C.gold} stroke={C.pine} strokeWidth="2.5" />
    <rect x="18" y="-22" width="54" height="64" rx="4" fill={C.leaf} stroke={C.pine} strokeWidth="2.5" />
    <path d="M-26 0v42M-26-42v42M45-22v64M-36-50h20M-36-34h20M35-30h20M35-14h20" stroke={C.cream} strokeWidth="4" />
    <path d="M-26-42c-12-14 4-24 12-10 8-14 24-4 12 10Z" fill={C.cream} stroke={C.pine} strokeWidth="2" />
  </g>
);

const MAIL = (
  <g transform="translate(160 78)">
    <rect x="-82" y="-30" width="78" height="50" rx="4" fill={C.cream} stroke={C.pine} strokeWidth="2.5" transform="rotate(-8 -43 -5)" />
    <path d="m-78-26 36 28 38-30" fill="none" stroke={C.red} strokeWidth="2.5" />
    <rect x="-5" y="-12" width="72" height="48" rx="4" fill={C.cream2} stroke={C.pine} strokeWidth="2.5" transform="rotate(6 31 12)" />
    <path d="m-1-8 36 26 32-28" fill="none" stroke={C.pine} strokeWidth="2.5" />
    <rect x="72" y="-22" width="22" height="50" rx="4" fill={C.red} stroke={C.pine} strokeWidth="2.5" />
    <path d="M72-22h22M72 0h22" stroke={C.cream} strokeWidth="3" />
    <path d="M40-32h28v18H40Z" fill={C.gold} stroke={C.pine} strokeWidth="2" />
  </g>
);

const LANTERNS = (
  <g transform="translate(160 64)">
    <path d="M-120-30c40 24 80 24 120 0s80-24 120 0" fill="none" stroke={C.pine} strokeWidth="2" opacity=".5" />
    {[-72, 0, 72].map((x, index) => (
      <g key={x} transform={`translate(${x} 0)`}>
        <path d="M0-30v18" stroke={C.pine} strokeWidth="2" />
        <rect x="-17" y="-12" width="34" height="42" rx="5" fill={index === 1 ? C.red : C.gold} stroke={C.pine} strokeWidth="3" />
        <path d="M-11-2h22v20h-22Z" fill={C.gold2} opacity=".8" />
        <path d="M-8 30v8M8 30v8" stroke={C.pine} strokeWidth="2" />
        <circle cx="0" cy="6" r="28" fill={C.gold} opacity=".12" />
      </g>
    ))}
  </g>
);

const SCALE = (
  <g transform="translate(160 76)">
    <path d="M0 30V-40M-48-40h96" stroke={C.pine} strokeWidth="5" strokeLinecap="round" />
    <path d="M0 30 0 44M-14 44h28" stroke={C.pine} strokeWidth="5" strokeLinecap="round" />
    <path d="M-48-40v20M48-40v20" stroke={C.pine} strokeWidth="2.5" />
    <path d="M-76-20h56l-10 24h-36Z" fill={C.gold} stroke={C.pine} strokeWidth="2.5" />
    <path d="M20-20h56l-10 24H30Z" fill={C.gold} stroke={C.pine} strokeWidth="2.5" />
    <circle cx="-48" cy="-4" r="9" fill={C.red} />
    <circle cx="48" cy="-4" r="5" fill={C.red} />
    <circle cx="26" cy="-4" r="5" fill={C.red} />
  </g>
);

const MOSAIC = (
  <g transform="translate(160 70)">
    <path d="M-86 22 0-44l86 66Z" fill={C.pine} opacity=".18" />
    <g stroke={C.cream} strokeWidth="2">
      {[-56, -28, 0, 28, 56].map((x, index) => (
        <g key={x}>
          <rect x={x - 13} y={-6 + Math.abs(index - 2) * 8} width="26" height="26" fill={[C.red, C.gold, C.leaf, C.gold2, C.red][index]} />
          <rect x={x - 13} y={36 + Math.abs(index - 2) * 8} width="26" height="26" fill={[C.leaf, C.red, C.gold, C.red, C.leaf][index]} />
        </g>
      ))}
    </g>
  </g>
);

const GRADE = (
  <g transform="translate(160 66)">
    <rect x="-58" y="-42" width="116" height="84" rx="9" fill={C.cream} stroke={C.pine} strokeWidth="3" />
    {[-19.3, 19.3].map((x) => (
      <path key={`v${x}`} d={`M${x} -42v84`} stroke={C.pine} strokeWidth="2" opacity=".5" />
    ))}
    {[-14, 14].map((y) => (
      <path key={`h${y}`} d={`M-58 ${y}h116`} stroke={C.pine} strokeWidth="2" opacity=".5" />
    ))}
    <path d="m-38-25 4 8 9 1-7 6 2 9-8-4-8 4 2-9-7-6 9-1Z" fill={C.gold} />
    <path d="M4-30h10v6a5 5 0 0 1-10 0Z" fill={C.red} />
    <path d="M9-36v6" stroke={C.pine} strokeWidth="2.5" strokeLinecap="round" />
    <path d="M20-6h18M20 8h12M20 22h15" stroke={C.leaf} strokeWidth="3" strokeLinecap="round" />
    <path d="m-30 8 4 8 9 1-7 6 2 9-8-4-8 4 2-9-7-6 9-1Z" fill={C.gold2} opacity=".8" />
  </g>
);

const TOWERS = (
  <g transform="translate(160 72)">
    {[-66, -33, 0, 33, 66].map((x, index) => {
      const height = [34, 50, 64, 46, 30][index];
      return (
        <g key={x} transform={`translate(${x} 0)`}>
          <rect x="-13" y={-height} width="26" height={height} rx="3" fill={index % 2 ? C.cream : C.gold2} stroke={C.pine} strokeWidth="2.5" />
          <path d={`M-13 ${-height}v${height}`} stroke={C.pine} strokeWidth="2" opacity=".4" />
          <path d={`M-9 ${-height + 8}h18M-9 ${-height + 16}h18`} stroke={C.pine} strokeWidth="1.5" opacity=".45" />
        </g>
      );
    })}
    <path d="M-84-14h168" stroke={C.red} strokeWidth="3" strokeLinecap="round" strokeDasharray="6 5" />
    <path d="m78-20 10 6-10 6" fill="none" stroke={C.red} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
  </g>
);

const PAINTING = (
  <g transform="translate(160 66)">
    <rect x="-58" y="-44" width="116" height="88" rx="9" fill={C.cream} stroke={C.pine} strokeWidth="3" />
    {[-26.4, -8.8, 8.8, 26.4].map((y) => (
      <path key={`h${y}`} d={`M-58 ${y}h116`} stroke={C.pine} strokeWidth="1.4" opacity=".35" />
    ))}
    {[-34.8, -11.6, 11.6, 34.8].map((x) => (
      <path key={`v${x}`} d={`M${x} -44v88`} stroke={C.pine} strokeWidth="1.4" opacity=".35" />
    ))}
    {[
      [-34.8, -44], [-11.6, -44], [11.6, -44],
      [-58, -26.4], [-34.8, -26.4], [-11.6, -26.4], [11.6, -26.4], [34.8, -26.4],
      [-34.8, -8.8], [-11.6, -8.8], [11.6, -8.8],
      [-34.8, 8.8],
    ].map(([x, y]) => (
      <rect key={`${x},${y}`} x={x} y={y} width="23.2" height="17.6" fill={C.leaf} />
    ))}
    <rect x="-11.6" y="-44" width="23.2" height="17.6" fill={C.gold} />
    <g fill={C.red} fontSize="7" fontWeight="900" textAnchor="middle">
      <text x="-46" y="38">2</text>
      <text x="-23" y="38">1</text>
      <text x="0" y="38">3</text>
      <text x="23" y="38">1</text>
      <text x="46" y="38">2</text>
    </g>
  </g>
);

function Motif({ id }: { id: MinigameId }) {
  switch (id) {
    case "jogo-da-memoria": return MEMORY;
    case "sino-afinado": return BELL;
    case "fio-do-tempo": return THREAD;
    case "treno-na-neve": return SLED;
    case "coro-dos-nomes": return CHOIR;
    case "mapa-das-estrelas": return STARS;
    case "lago-dos-reflexos": return LAKE;
    case "ponte-das-pegadas": return FOOTPRINTS;
    case "forno-da-memoria": return OVEN;
    case "jardim-das-estacoes": return GARDEN;
    case "oficina-dos-presentes": return GIFTS;
    case "correio-do-polo": return MAIL;
    case "lanternas-da-praca": return LANTERNS;
    case "balanca-da-feira": return SCALE;
    case "mosaico-do-coreto": return MOSAIC;
    case "grade-do-campanario": return GRADE;
    case "torres-do-campanario": return TOWERS;
    case "pintura-por-numeros": return PAINTING;
  }
}

export function MinigameArt({ id, className }: { id: MinigameId; className?: string }) {
  return (
    <svg
      className={`minigame-art${className ? ` ${className}` : ""}`}
      viewBox="0 0 320 132"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      {BASE}
      <Motif id={id} />
    </svg>
  );
}

export type MemorySymbolId = "gift" | "star" | "bell" | "tree" | "candle" | "cookie" | "sock" | "flower";

const MEMORY_GLYPHS: Record<MemorySymbolId, ReactNode> = {
  gift: (
    <>
      <path d="M9 17h30v22H9zM7 11h34v8H7zM24 11v28" />
      <path d="M24 11c-8-9-15-3-9 3M24 11c8-9 15-3 9 3" />
    </>
  ),
  star: <path d="m24 6 5 10 11 2-8 8 2 12-10-6-10 6 2-12-8-8 11-2Z" />,
  bell: (
    <>
      <path d="M24 7c-7 0-11 6-11 13v5l-4 4h30l-4-4v-5c0-7-4-13-11-13ZM24 7V4" />
      <circle cx="24" cy="33" r="3" />
    </>
  ),
  tree: (
    <>
      <path d="m24 5 9 12h-5l8 10H12l8-10h-5Z" />
      <path d="M24 27v13M19 40h10" />
    </>
  ),
  candle: (
    <>
      <rect x="17" y="17" width="14" height="22" rx="2" />
      <path d="M24 17v-5M24 12c-4-5 4-6 3-10 4 5 1 8-3 10Z" />
      <path d="M15 39h18" />
    </>
  ),
  cookie: (
    <>
      <circle cx="24" cy="24" r="16" />
      <circle cx="18" cy="19" r="1.5" fill="currentColor" />
      <circle cx="29" cy="17" r="1.5" fill="currentColor" />
      <circle cx="31" cy="28" r="1.5" fill="currentColor" />
      <circle cx="20" cy="31" r="1.5" fill="currentColor" />
    </>
  ),
  sock: (
    <>
      <path d="M18 5h13v22c0 9-8 13-14 9s-5-12 1-16" />
      <path d="M18 11h12" />
    </>
  ),
  flower: (
    <>
      <circle cx="24" cy="19" r="6" />
      <circle cx="16" cy="15" r="5" />
      <circle cx="32" cy="15" r="5" />
      <circle cx="19" cy="28" r="5" />
      <circle cx="29" cy="28" r="5" />
      <path d="M24 34v10M24 40c-6 0-8-5-8-8M24 40c6 0 8-5 8-8" />
    </>
  ),
};

export function MemoryGlyph({ name }: { name: MemorySymbolId }) {
  return (
    <svg className="memory-glyph" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        {MEMORY_GLYPHS[name]}
      </g>
    </svg>
  );
}

/** The back of every memory card: one snow-star on the pine felt, never a blank button. */
export function MemoryCardBack() {
  return (
    <svg className="memory-card-back" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity=".72">
        <path d="M24 8v32M10 16l28 16M38 16 10 32" />
        <path d="m24 15 4 4-4 4-4-4ZM24 33l4-4-4-4-4 4Z" opacity=".65" />
      </g>
      <circle cx="24" cy="24" r="4.5" fill="currentColor" opacity=".55" />
    </svg>
  );
}

const LANTERN_BODY = { 1: C.gold, 2: C.red, 3: C.leaf } as const;

/** A hanging lantern for the recall board: the same body in three tones, dark when it is still. */
export function LanternArt({ tone, lit = false, className }: { tone: 1 | 2 | 3; lit?: boolean; className?: string }) {
  return (
    <svg
      className={`lantern-art${lit ? " is-lit" : ""}${className ? ` ${className}` : ""}`}
      viewBox="0 0 64 100"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M32 2v10" stroke={C.pine} strokeWidth="2" strokeLinecap="round" />
      <path d="M20 12h24l6 10H14Z" fill={C.pine} />
      {lit && <circle cx="32" cy="48" r="29" fill={C.gold} opacity=".2" />}
      <rect x="16" y="22" width="32" height="48" rx="7" fill={LANTERN_BODY[tone]} stroke={C.pine} strokeWidth="2.5" />
      <rect x="23" y="30" width="18" height="30" rx="3" fill={lit ? C.gold2 : C.pine} opacity={lit ? 0.95 : 0.5} />
      {lit && (
        <g fill="none" stroke={C.cream} strokeWidth="1.8" strokeLinecap="round" opacity=".9">
          <path d="M32 36v18M26 42h12M27 48h10" />
        </g>
      )}
      <path d="M22 70h20M26 70v8M38 70v8M32 78v10" fill="none" stroke={C.pine} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M24 88h16" fill="none" stroke={C.pine} strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}
