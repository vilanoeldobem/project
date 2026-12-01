/** Dedicated calm boards for the five village minigames added by IMPL-0038. */
import type {
  DeducePuzzle,
  MosaicPuzzle,
} from "../game/story-games";
import { Icon } from "./icons";
import { TokenGlyph } from "./TokenGlyph";

export function DeduceBoard({
  puzzle,
  pairs,
  setPairs,
  selected,
  setSelected,
  frozen,
}: {
  puzzle: DeducePuzzle;
  pairs: Record<string, string>;
  setPairs: (value: Record<string, string> | ((current: Record<string, string>) => Record<string, string>)) => void;
  selected: string | null;
  setSelected: (value: string | null) => void;
  frozen: boolean;
}) {
  const rightById = new Map(puzzle.recipients.map((token) => [token.id, token]));
  const leftById = new Map(puzzle.letters.map((token) => [token.id, token]));
  const pick = (id: string) => {
    if (frozen) return;
    setSelected(id);
    setPairs((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  };
  return (
    <div className="deduce-scene" data-board-kind="deduce">
      <ul className="game-clues" aria-label="Pistas do correio">
        {puzzle.clues.map((clue) => (
          <li key={clue}>{clue}</li>
        ))}
      </ul>
      <div className="deduce-stop">
        <div className="game-board game-board--letters" aria-label="Cartas">
          <h4 className="game-board__title">Cartas</h4>
          {puzzle.letters.map((token) => (
            <button
              key={token.id}
              className={`game-card game-letter${selected === token.id ? " is-on" : ""}`}
              type="button"
              data-letter={token.id}
              aria-pressed={selected === token.id}
              aria-label={`${token.label}${selected === token.id ? ", escolhida" : ""}`}
              disabled={frozen}
              onClick={() => pick(token.id)}
            >
              {token.art && <TokenGlyph art={token.art} />}
              <span>{token.label}</span>
              {pairs[token.id] ? ` → ${rightById.get(pairs[token.id])?.label ?? ""}` : ""}
            </button>
          ))}
        </div>
        <div className="game-board game-board--houses" aria-label="Destinatários">
          <h4 className="game-board__title">Casas</h4>
          {puzzle.recipients.map((token) => (
            <button
              key={token.id}
              className="game-card game-house"
              type="button"
              data-recipient={token.id}
              aria-label={`Entregar em ${token.label}`}
              disabled={frozen || !selected}
              onClick={() => {
                if (!selected) return;
                setPairs((current) => ({ ...current, [selected]: token.id }));
                setSelected(null);
              }}
            >
              {token.art && <TokenGlyph art={token.art} />}
              <span>{token.label}</span>
            </button>
          ))}
        </div>
      </div>
      {Object.keys(pairs).length === 0 && <p className="note">Toque numa carta e depois no destinatário.</p>}
      <ul className="game-answer" aria-label="Suas entregas">
        {Object.entries(pairs).map(([leftId, rightId]) => (
          <li key={leftId}>
            <span>
              {leftById.get(leftId)?.label} → {rightById.get(rightId)?.label}
            </span>
            <button
              className="btn"
              type="button"
              disabled={frozen}
              onClick={() =>
                setPairs((current) => {
                  const next = { ...current };
                  delete next[leftId];
                  return next;
                })
              }
            >
              Desfazer {leftById.get(leftId)?.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function MosaicBoard({
  puzzle,
  chosen,
  setChosen,
  frozen,
}: {
  puzzle: MosaicPuzzle;
  chosen: string[];
  setChosen: (value: string[] | ((current: string[]) => string[])) => void;
  frozen: boolean;
}) {
  const lit = new Set(puzzle.lit);
  const mirror = (id: string) => {
    const [, row, col] = id.split("-").map(Number);
    return `m-${row}-${puzzle.size - 1 - col}`;
  };
  const previews = new Set(
    chosen
      .map(mirror)
      .filter((id) => !lit.has(id) && !chosen.includes(id))
  );
  const toggle = (id: string) => {
    if (frozen || lit.has(id)) return;
    setChosen((current) => current.includes(id) ? current.filter((cell) => cell !== id) : [...current, id]);
  };
  return (
    <div className="mosaic-scene">
      <div
        className="game-board game-board--mosaic"
        data-board-kind="mosaic"
        data-tone={puzzle.tone}
        aria-label="Mosaico do coreto"
        style={{ gridTemplateColumns: `repeat(${puzzle.size}, minmax(44px, 1fr))` }}
      >
        {Array.from({ length: puzzle.size * puzzle.size }, (_, index) => {
          const row = Math.floor(index / puzzle.size);
          const col = index % puzzle.size;
          const id = `m-${row}-${col}`;
          const fixed = lit.has(id);
          const on = fixed || chosen.includes(id);
          const preview = previews.has(id);
          return (
            <button
              key={id}
              className={`game-cell mosaic-tile${on ? " is-lit" : ""}${preview ? " is-preview" : ""}`}
              type="button"
              data-cell={id}
              aria-pressed={on}
              aria-label={`${fixed ? "Telha acesa" : on ? "Telha acesa por você" : "Telha"} ${row + 1}, ${col + 1}${preview ? ", o espelho acende aqui" : ""}`}
              disabled={frozen || fixed}
              onClick={() => toggle(id)}
            >
              {on && <span className="mosaic-tile__mark" aria-hidden="true"><Icon name="star" className="game-icon" /></span>}
            </button>
          );
        })}
      </div>
      <p className="note mosaic-note">O risco no meio é o espelho: cada telha acesa pede uma igual do outro lado.</p>
    </div>
  );
}
