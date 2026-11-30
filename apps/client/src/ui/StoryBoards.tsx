/** Dedicated calm boards for the five village minigames added by IMPL-0038. */
import { useState, type CSSProperties } from "react";

import type {
  BalancePuzzle,
  BalanceSide,
  CraftPuzzle,
  DeducePuzzle,
  MosaicPuzzle,
  RecallPuzzle,
  TileShape,
} from "../game/story-games";
import { Icon } from "./icons";
import { LanternArt } from "./MinigameArt";
import { TokenGlyph } from "./TokenGlyph";

const SHAPE_LABEL: Record<TileShape, string> = {
  star: "Estrela",
  bell: "Sino",
  gift: "Presente",
  doll: "Boneco",
  ribbon: "Fita",
};

export function CraftBoard({
  puzzle,
  placements,
  setPlacements,
  selected,
  setSelected,
  frozen,
  attempts,
}: {
  puzzle: CraftPuzzle;
  placements: Record<string, string>;
  setPlacements: (value: Record<string, string> | ((current: Record<string, string>) => Record<string, string>)) => void;
  selected: string | null;
  setSelected: (value: string | null) => void;
  frozen: boolean;
  attempts: number;
}) {
  const placed = new Set(Object.values(placements));
  const selectedTile = puzzle.tiles.find((tile) => tile.id === selected);
  const selectedShape = selectedTile?.art?.kind === "tile" ? selectedTile.art.shape : null;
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
    <div className="craft-studio">
      <div className="game-tray game-tray--pieces" aria-label="Peças do presente">
        {puzzle.tiles.map((tile) => (
          <button
            key={tile.id}
            className={`game-card game-piece${selected === tile.id ? " is-on" : ""}`}
            type="button"
            data-tile={tile.id}
            aria-pressed={selected === tile.id}
            aria-label={`${tile.label}${selected === tile.id ? ", escolhida" : ""}`}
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
          const wrong = attempts > 0 && Boolean(tile) && tile?.art?.kind === "tile" && tile.art.shape !== slot.solution;
          const preview = Boolean(selectedShape) && !tile && selectedShape === slot.solution;
          const label = tile ? `Espaço com ${tile.label}${wrong ? ", peça errada" : ""}` : `Espaço para ${SHAPE_LABEL[slot.solution]}${preview ? ", combina com a peça escolhida" : ""}`;
          return (
            <button
              key={slot.id}
              className={`game-cell${tile ? " is-filled" : ""}${preview ? " is-preview" : ""}${wrong ? " is-wrong" : ""}`}
              type="button"
              aria-label={label}
              data-slot={slot.id}
              disabled={frozen}
              onClick={() => place(slot.id)}
            >
              {tile?.art ? <TokenGlyph art={tile.art} /> : <TokenGlyph art={{ kind: "tile", shape: slot.solution }} />}
              {wrong && <span className="game-cell__wrong" aria-hidden="true">!</span>}
            </button>
          );
        })}
      </div>
      {Object.keys(placements).length === 0 && <p className="note">Toque numa peça e depois no espaço do tabuleiro.</p>}
    </div>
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
  const tone = (id: string) => {
    const art = byId.get(id)?.art;
    return (art?.kind === "lantern" ? Math.min(3, Math.max(1, art.tone)) : 1) as 1 | 2 | 3;
  };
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
        <ol className="game-sequence game-sequence--lanterns" data-sequence aria-label="Sequência das lanternas">
          {puzzle.sequence.map((id, index) => (
            <li key={id} data-lantern={id}>
              <span className="game-sequence__n" aria-hidden="true">{index + 1}</span>
              <LanternArt tone={tone(id)} lit className="game-sequence__art" />
              <span className="game-sequence__label">{byId.get(id)?.label}</span>
            </li>
          ))}
        </ol>
      )}
      <p className="note" aria-live="polite">
        Escolhidas: {picks.length} de {puzzle.sequence.length}.{" "}
        {picks.length > 0 && `Ordem: ${picks.map((id) => byId.get(id)?.label).join(" · ")}`}
      </p>
      <div className="lantern-scene">
        <span className="lantern-rope" aria-hidden="true" />
        <div className="game-board game-board--lanterns" data-board-kind="recall" aria-label="Lanternas da praça">
          {puzzle.lanterns.map((token) => {
            const position = picks.indexOf(token.id);
            const lit = position >= 0;
            return (
              <button
                key={token.id}
                className={`game-card game-card--lantern lantern${lit ? " is-lit" : ""}`}
                type="button"
                data-lantern={token.id}
                disabled={frozen || picks.length >= puzzle.sequence.length}
                aria-pressed={lit}
                aria-label={`${token.label}${lit ? `, acesa na posição ${position + 1}` : ", apagada"}`}
                onClick={() => setPicks((current) => [...current, token.id])}
              >
                <span className="lantern__wire" aria-hidden="true" />
                <LanternArt tone={tone(token.id)} lit={lit} className="lantern__art" />
                <span className="lantern__label" aria-hidden="true">{token.label}</span>
                {lit && <span className="lantern__order" aria-hidden="true">{position + 1}</span>}
              </button>
            );
          })}
        </div>
      </div>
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
  const [selected, setSelected] = useState<string | null>(null);
  const total = (side: BalanceSide) =>
    puzzle.goods.filter((good) => sides[good.id] === side).reduce((sum, good) => sum + good.weight, 0);
  const selectedGood = puzzle.goods.find((good) => good.id === selected);
  const diff = total("left") - total("right");
  const put = (id: string) => {
    if (frozen) return;
    setSides((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  };
  const place = (side: BalanceSide) => {
    if (frozen || !selectedGood) return;
    setSides((current) => {
      const next = { ...current };
      if (next[selectedGood.id] === side) delete next[selectedGood.id];
      else next[selectedGood.id] = side;
      return next;
    });
    setSelected(null);
  };
  const sideLabel = (side: BalanceSide) => side === "left" ? "esquerdo" : "direito";
  return (
    <div className="balance-scene" data-board-kind="balance">
      <div
        className="game-board game-board--balance"
        aria-label="Pratos da balança"
        style={{
          "--tilt": `${Math.max(-7, Math.min(7, diff * 0.9))}deg`,
          "--left-drop": `${Math.max(-8, Math.min(8, diff * 0.6))}px`,
          "--right-drop": `${Math.max(-8, Math.min(8, -diff * 0.6))}px`,
        } as CSSProperties}
      >
        {(["left", "right"] as const).map((side) => {
          const items = puzzle.goods.filter((good) => sides[good.id] === side);
          return (
            <section key={side} className="game-pan" data-side={side} aria-label={`Prato ${sideLabel(side)}`}>
              <h4>Prato {sideLabel(side)}</h4>
              <p className="game-pan__weight"><strong>{total(side)}</strong> <span>de {puzzle.target}</span></p>
              <ul className="game-pan__items" aria-label={`Porções no prato ${sideLabel(side)}`}>
                {items.map((good) => (
                  <li key={good.id}>
                    <button
                      className="game-pan__item"
                      type="button"
                      data-placed={good.id}
                      disabled={frozen}
                      aria-label={`Tirar ${good.label} do prato ${sideLabel(side)}`}
                      onClick={() => put(good.id)}
                    >
                      {good.art && <TokenGlyph art={good.art} />}
                      <span>{good.label}</span>
                      <small>{good.weight}</small>
                    </button>
                  </li>
                ))}
              </ul>
              <button
                className="game-pan__drop"
                type="button"
                data-pan={side}
                disabled={frozen || !selectedGood}
                aria-label={selectedGood ? `Colocar ${selectedGood.label} no prato ${sideLabel(side)}` : `Escolha uma porção para o prato ${sideLabel(side)}`}
                onClick={() => place(side)}
              >
                <Icon name="arrow" className="game-icon" />
                {selectedGood ? "Colocar aqui" : "Escolha uma porção"}
              </button>
            </section>
          );
        })}
      </div>
      <p className="balance-readout" role="status">
        {diff === 0
          ? "Os dois pratos estão com o mesmo peso."
          : `O prato ${diff > 0 ? "esquerdo" : "direito"} pesa ${Math.abs(diff)} a mais.`}
      </p>
      <div className="game-tray game-tray--goods" aria-label="Porções da feira">
        {puzzle.goods.map((good) => (
          <button
            key={good.id}
            className={`game-card game-good${selected === good.id ? " is-on" : ""}`}
            type="button"
            data-good={good.id}
            aria-pressed={selected === good.id}
            aria-label={`${good.label}, ${good.weight}${selected === good.id ? ", escolhida" : ""}`}
            disabled={frozen}
            onClick={() => setSelected(selected === good.id ? null : good.id)}
          >
            {good.art && <TokenGlyph art={good.art} />}
            <span>{good.label}</span>
            <small>{good.weight}</small>
          </button>
        ))}
      </div>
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
