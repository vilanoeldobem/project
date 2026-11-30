/** Post-win summary shared by the story games and the Memory game (IMPL-0038). No timer, no pressure. */
import type { Difficulty } from "../game/story-games";

const DIFFICULTY_LABEL: Record<Difficulty, string> = { calma: "Calma", normal: "Normal", desafio: "Desafio" };

export function GameSummary({
  title,
  difficulty,
  moves,
  attempts,
  xp,
  firstWin,
  onAgain,
  onVillage,
}: {
  title: string;
  difficulty: Difficulty;
  moves: number;
  attempts: number;
  xp: number;
  firstWin: boolean;
  onAgain: () => void;
  onVillage: () => void;
}) {
  const reward = xp > 0
    ? `+${xp} XP recebido.`
    : !firstWin
      ? "A primeira vitória já está registrada."
      : "A recompensa de primeira vitória fica no Caderno para confirmar.";
  return (
    <section className="game-summary" role="status" aria-live="polite">
      <div className="game-summary__text">
        <h3>Muito bem!</h3>
        <p>
          {title} concluído no modo {DIFFICULTY_LABEL[difficulty]}.
        </p>
        <p className="game-summary__moves">
          Movimentos: {moves} · Tentativas: {attempts}
        </p>
        <p className="game-summary__reward">{reward}</p>
      </div>
      <div className="actions game-summary__actions">
        <button className="btn btn--primary" type="button" onClick={onAgain}>
          Jogar novamente
        </button>
        <button className="btn" type="button" onClick={onVillage}>
          Voltar à Vila
        </button>
      </div>
    </section>
  );
}
