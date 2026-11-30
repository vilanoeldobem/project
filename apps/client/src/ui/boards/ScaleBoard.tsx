/**
 * Balança da Feira: one portion is heavier. Place portions on the two pans, weigh them within the budget and point
 * at the heavier one. The result is text, the tilt is decorative, and the player can always restart.
 */
import { useRef, useState, type CSSProperties } from "react";

import { cue } from "../../game/minigame-play";
import { scaleOutcome, scaleSolved, type ScaleGood, type ScaleOutcome, type ScalePuzzle } from "../../game/puzzles/scale";

function Parcel({ good }: { good: ScaleGood }) {
  return (
    <svg className={`scale-parcel scale-parcel--${good.pattern}`} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <path d="M8 12h16l2 16H6Z" fill="currentColor" opacity=".9" />
      <path d="M11 12c0-6 10-6 10 0" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M16 6v22M7 17h18" stroke="var(--cream)" strokeWidth="2" opacity=".75" />
    </svg>
  );
}

type Side = "left" | "right";

export function ScaleBoard({
  puzzle,
  frozen,
  moves,
  attempts,
  onMove,
  onAttempt,
  onWin,
}: {
  puzzle: ScalePuzzle;
  frozen: boolean;
  moves: number;
  attempts: number;
  onMove: () => void;
  onAttempt: () => void;
  onWin: (moves: number, attempts: number) => void;
}) {
  const [sides, setSides] = useState<Record<string, Side | undefined>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [weighings, setWeighings] = useState(0);
  const [result, setResult] = useState<ScaleOutcome | null>(null);
  const [status, setStatus] = useState("");
  const settled = useRef(false);

  const sideOf = (side: Side) => puzzle.goods.filter((good) => sides[good.id] === side);
  const total = (side: Side) => sideOf(side).length;
  const selectedGood = selected ? puzzle.goods.find((good) => good.id === selected) : undefined;
  const readout = result === "left"
    ? "O prato esquerdo pesa mais."
    : result === "right"
      ? "O prato direito pesa mais."
      : result === "equal"
        ? "Os pratos estão iguais."
        : "Coloque as porções e pese.";

  const place = (side: Side) => {
    if (frozen || !selectedGood) return;
    setSides((current) => ({ ...current, [selectedGood.id]: side }));
    setSelected(null);
    setResult(null);
    setStatus("");
    onMove();
  };

  const returnGood = (id: string) => {
    if (frozen) return;
    setSides((current) => ({ ...current, [id]: undefined }));
    setResult(null);
    setStatus("");
    onMove();
  };

  const weigh = () => {
    if (frozen || settled.current || weighings >= puzzle.weighings) return;
    const left = sideOf("left").map((good) => good.id);
    const right = sideOf("right").map((good) => good.id);
    if (left.length === 0 && right.length === 0) {
      setStatus("Coloque ao menos uma porção num prato.");
      return;
    }
    const outcome = scaleOutcome(puzzle, left, right);
    if (!outcome) {
      setStatus("Não foi possível pesar essas porções.");
      return;
    }
    cue("step");
    setResult(outcome);
    setStatus("");
    setWeighings((value) => value + 1);
    onMove();
  };

  const accuse = () => {
    if (frozen || settled.current) return;
    if (!selectedGood) {
      setStatus("Escolha a porção que você acha mais pesada.");
      return;
    }
    if (weighings < 1) {
      setStatus("Pese ao menos uma vez antes de apontar.");
      return;
    }
    if (scaleSolved(puzzle, selectedGood.id, weighings)) {
      cue("win");
      settled.current = true;
      onWin(moves + 1, attempts);
      return;
    }
    cue("step");
    onAttempt();
    setStatus(
      weighings >= puzzle.weighings
        ? "Não é esta porção. As pesagens terminaram; recomece quando quiser."
        : "Não é esta porção. A balança continua disponível."
    );
  };

  const pan = (side: Side) => {
    const items = sideOf(side);
    return (
      <section className="scale-pan" data-side={side} aria-label={`Prato ${side === "left" ? "esquerdo" : "direito"}`}>
        <h4>Prato {side === "left" ? "esquerdo" : "direito"}</h4>
        <p className="scale-pan__count">{total(side)} porção(ões)</p>
        <ul className="scale-pan__items" aria-label={`Porções no prato ${side === "left" ? "esquerdo" : "direito"}`}>
          {items.map((good) => (
            <li key={good.id}>
              <button
                type="button"
                className="scale-item"
                data-good={good.id}
                data-place={side}
                aria-label={`Tirar ${good.label} do prato ${side === "left" ? "esquerdo" : "direito"}`}
                disabled={frozen}
                onClick={() => returnGood(good.id)}
              >
                <Parcel good={good} />
                <span>{good.label}</span>
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="btn scale-drop"
          data-pan={side}
          disabled={frozen || !selectedGood}
          aria-label={selectedGood ? `Colocar ${selectedGood.label} no prato ${side === "left" ? "esquerdo" : "direito"}` : `Escolha uma porção para o prato ${side === "left" ? "esquerdo" : "direito"}`}
          onClick={() => place(side)}
        >
          {selectedGood ? `Colocar ${selectedGood.label}` : "Escolha uma porção"}
        </button>
      </section>
    );
  };

  return (
    <div className="scale-scene" data-board-kind="scale">
      <p className="game-hud" role="status">
        Pesagens {weighings}/{puzzle.weighings}
      </p>
      <div
        className="scale-board"
        style={
          {
            "--tilt": result === "left" ? "-4deg" : result === "right" ? "4deg" : "0deg",
          } as CSSProperties
        }
      >
        {pan("left")}
        {pan("right")}
      </div>
      <p className="scale-readout" data-result={result ?? "none"} role="status" aria-live="polite">
        {readout}
      </p>
      <div className="game-tray game-tray--goods" aria-label="Porções da feira">
        {puzzle.goods.map((good) => (
          <button
            key={good.id}
            type="button"
            className={`game-card game-good${selected === good.id ? " is-on" : ""}`}
            data-good={good.id}
            data-place="tray"
            aria-pressed={selected === good.id}
            aria-label={`${good.label}${selected === good.id ? ", escolhida" : ""}`}
            disabled={frozen || Boolean(sides[good.id])}
            onClick={() => setSelected(selected === good.id ? null : good.id)}
          >
            <Parcel good={good} />
            <span>{good.label}</span>
          </button>
        ))}
      </div>
      <div className="game-actions game-actions--board">
        <button
          type="button"
          className={`btn${weighings < puzzle.weighings ? " btn--primary" : ""}`}
          data-weigh
          disabled={frozen || weighings >= puzzle.weighings || (total("left") === 0 && total("right") === 0)}
          onClick={weigh}
        >
          Pesar
        </button>
        <button
          type="button"
          className={`btn${weighings >= puzzle.weighings ? " btn--primary" : ""}`}
          data-accuse
          disabled={frozen || !selectedGood || weighings < 1}
          onClick={accuse}
        >
          Apontar a mais pesada
        </button>
      </div>
      <p className="game-status" role="status" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
