/** Dedicated calm boards for the five village minigames added by IMPL-0038. */
import { useState } from "react";

import type {
  BalancePuzzle,
  BalanceSide,
  CraftPuzzle,
  DeducePuzzle,
  MosaicPuzzle,
  RecallPuzzle,
} from "../game/story-games";
import { TokenGlyph } from "./TokenGlyph";

export function CraftBoard({
  puzzle,
  placements,
  setPlacements,
  selected,
  setSelected,
  frozen,
}: {
  puzzle: CraftPuzzle;
  placements: Record<string, string>;
  setPlacements: (value: Record<string, string> | ((current: Record<string, string>) => Record<string, string>)) => void;
  selected: string | null;
  setSelected: (value: string | null) => void;
  frozen: boolean;
}) {
  const placed = new Set(Object.values(placements));
  const place = (slotId: string) => {
    if (frozen) return;
    if (!selected) {
      setPlacements((current) => {
        const next = { ...current };
        delete next[slotId];
        return next;
      });
      return;
    }
    setPlacements((current) => {
      const next = { ...current };
      for (const [slot, tile] of Object.entries(next)) if (tile === selected) delete next[slot];
      next[slotId] = selected;
      return next;
    });
    setSelected(null);
  };
  return (
    <>
      <div className="game-tray" aria-label="Peças do presente">
        {puzzle.tiles.map((tile) => (
          <button
            key={tile.id}
            className={`game-card${selected === tile.id ? " is-on" : ""}`}
            type="button"
            aria-pressed={selected === tile.id}
            disabled={frozen || placed.has(tile.id)}
            onClick={() => setSelected(selected === tile.id ? null : tile.id)}
          >
            {tile.art && <TokenGlyph art={tile.art} />}
            <span>{tile.label}</span>
          </button>
        ))}
      </div>
      <div
        className="game-board game-board--craft"
        data-board-kind="craft"
        aria-label="Tabuleiro do presente"
        style={{ gridTemplateColumns: `repeat(${puzzle.columns}, minmax(48px, 1fr))` }}
      >
        {Array.from({ length: puzzle.columns * puzzle.columns }, (_, index) => {
          const col = index % puzzle.columns;
          const row = Math.floor(index / puzzle.columns);
          const slot = puzzle.slots.find((entry) => entry.col === col && entry.row === row);
          if (!slot) return <span key={`empty-${index}`} className="game-cell game-cell--empty" aria-hidden="true" />;
          const tile = puzzle.tiles.find((entry) => entry.id === placements[slot.id]);
          return (
            <button
              key={slot.id}
              className={`game-cell${tile ? " is-filled" : ""}`}
              type="button"
              aria-label={tile ? `Espaço com ${tile.label}` : `Espaço com ${slot.solution}`}
              data-slot={slot.id}
              disabled={frozen}
              onClick={() => place(slot.id)}
            >
              {tile?.art ? <TokenGlyph art={tile.art} /> : <TokenGlyph art={{ kind: "tile", shape: slot.solution }} />}
            </button>
          );
        })}
      </div>
      {Object.keys(placements).length === 0 && <p className="note">Toque numa peça e depois no espaço do tabuleiro.</p>}
    </>
  );
}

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
    <>
      <ul className="game-clues" aria-label="Pistas do correio">
        {puzzle.clues.map((clue) => (
          <li key={clue}>{clue}</li>
        ))}
      </ul>
      <div className="game-board" data-board-kind="deduce" aria-label="Cartas">
        {puzzle.letters.map((token) => (
          <button
            key={token.id}
            className={`game-card${selected === token.id ? " is-on" : ""}`}
            type="button"
            aria-pressed={selected === token.id}
            disabled={frozen}
            onClick={() => pick(token.id)}
          >
            {token.art && <TokenGlyph art={token.art} />}
            <span>{token.label}</span>
            {pairs[token.id] ? ` → ${rightById.get(pairs[token.id])?.label ?? ""}` : ""}
          </button>
        ))}
      </div>
      <div className="game-board" aria-label="Destinatários">
        {puzzle.recipients.map((token) => (
          <button
            key={token.id}
            className="game-card"
            type="button"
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
    </>
  );
}

export function RecallBoard({
  puzzle,
  picks,
  setPicks,
  frozen,
}: {
  puzzle: RecallPuzzle;
  picks: string[];
  setPicks: (value: string[] | ((current: string[]) => string[])) => void;
  frozen: boolean;
}) {
  const [shown, setShown] = useState(false);
  const byId = new Map(puzzle.lanterns.map((token) => [token.id, token]));
  return (
    <>
      <div className="actions">
        <button className="btn" type="button" onClick={() => setShown((value) => !value)} disabled={frozen}>
          {shown ? "Esconder a sequência" : "Ver a sequência"}
        </button>
        <button className="btn" type="button" onClick={() => setPicks([])} disabled={frozen || picks.length === 0}>
          Apagar
        </button>
      </div>
      {shown && (
        <ol className="game-sequence" data-sequence aria-label="Sequência das lanternas">
          {puzzle.sequence.map((id) => (
            <li key={id} data-lantern={id}>
              {byId.get(id)?.label}
            </li>
          ))}
        </ol>
      )}
      <div className="game-board game-board--lanterns" data-board-kind="recall" aria-label="Lanternas da praça">
        {puzzle.lanterns.map((token) => (
          <button
            key={token.id}
            className={`game-card game-card--lantern${picks.includes(token.id) ? " is-on" : ""}`}
            type="button"
            data-lantern={token.id}
            disabled={frozen || picks.length >= puzzle.sequence.length}
            aria-pressed={picks.includes(token.id)}
            onClick={() => setPicks((current) => [...current, token.id])}
          >
            {token.art && <TokenGlyph art={token.art} />}
            <span>{token.label}</span>
          </button>
        ))}
      </div>
      <p className="note">
        Escolhidas: {picks.length} de {puzzle.sequence.length}.{" "}
        {picks.length > 0 && `Ordem: ${picks.map((id) => byId.get(id)?.label).join(" · ")}`}
      </p>
    </>
  );
}

export function BalanceBoard({
  puzzle,
  sides,
  setSides,
  frozen,
}: {
  puzzle: BalancePuzzle;
  sides: Record<string, BalanceSide | undefined>;
  setSides: (value: Record<string, BalanceSide | undefined> | ((current: Record<string, BalanceSide | undefined>) => Record<string, BalanceSide | undefined>)) => void;
  frozen: boolean;
}) {
  const total = (side: BalanceSide) =>
    puzzle.goods.filter((good) => sides[good.id] === side).reduce((sum, good) => sum + good.weight, 0);
  const put = (id: string, side: BalanceSide) => {
    if (frozen) return;
    setSides((current) => ({ ...current, [id]: current[id] === side ? undefined : side }));
  };
  return (
    <>
      <div className="game-board game-board--balance" data-board-kind="balance" aria-label="Pratos da balança">
        {(["left", "right"] as const).map((side) => (
          <div key={side} className="game-pan" data-side={side}>
            <h4>{side === "left" ? "Prato esquerdo" : "Prato direito"}</h4>
            <p className="game-pan__weight">{total(side)} de {puzzle.target}</p>
            <ul>
              {puzzle.goods.filter((good) => sides[good.id] === side).map((good) => (
                <li key={good.id}>{good.label} ({good.weight})</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <ul className="game-answer game-answer--rows" aria-label="Porções da feira">
        {puzzle.goods.map((good) => (
          <li key={good.id}>
            <span>
              {good.label} · {good.weight}
            </span>
            {(["left", "right"] as const).map((side) => (
              <button
                key={side}
                className={`btn btn--chip${sides[good.id] === side ? " is-on" : ""}`}
                type="button"
                aria-pressed={sides[good.id] === side}
                disabled={frozen}
                onClick={() => put(good.id, side)}
              >
                {side === "left" ? "Esquerda" : "Direita"}
              </button>
            ))}
          </li>
        ))}
      </ul>
    </>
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
  const toggle = (id: string) => {
    if (frozen || lit.has(id)) return;
    setChosen((current) => current.includes(id) ? current.filter((cell) => cell !== id) : [...current, id]);
  };
  return (
    <div
      className="game-board game-board--mosaic"
      data-board-kind="mosaic"
      data-tone={puzzle.tone}
      aria-label="Mosaico do coreto"
      style={{ gridTemplateColumns: `repeat(${puzzle.size}, minmax(40px, 1fr))` }}
    >
      {Array.from({ length: puzzle.size * puzzle.size }, (_, index) => {
        const row = Math.floor(index / puzzle.size);
        const col = index % puzzle.size;
        const id = `m-${row}-${col}`;
        const fixed = lit.has(id);
        const on = fixed || chosen.includes(id);
        return (
          <button
            key={id}
            className={`game-cell${on ? " is-lit" : ""}`}
            type="button"
            data-cell={id}
            aria-pressed={on}
            aria-label={`${fixed ? "Telha acesa" : "Telha"} ${row + 1}, ${col + 1}`}
            disabled={frozen || fixed}
            onClick={() => toggle(id)}
          />
        );
      })}
    </div>
  );
}
