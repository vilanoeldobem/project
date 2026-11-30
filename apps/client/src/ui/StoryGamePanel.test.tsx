/** The story game panel: the calm controls, the three-attempt skip gate and no purchase surface. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { GameSummary } from "./GameSummary";
import { StoryGamePanel } from "./StoryGamePanel";

describe("story game panel", () => {
  it("shows the rule, hint, difficulty, pause and the disabled skip", () => {
    const html = renderToStaticMarkup(<StoryGamePanel gameId="sino-afinado" />);
    expect(html).toContain("Sino Afinado");
    expect(html).toContain("Toque cada sino e escolha a nota certa no campanário.");
    expect(html).toContain("Dica:");
    expect(html).toContain("Conferir");
    expect(html).toContain("Tentar outra vez");
    expect(html).toContain("Pausar");
    expect(html).toContain("Calma");
    expect(html).toContain("Normal");
    expect(html).toContain("Desafio");
    expect(html).toContain("Pular após 3");
    expect(html).toContain(">Pular<");
    expect(html).toMatch(/disabled=""/);
    expect(html).not.toMatch(/R\$|comprar|preço|checkout|pagamento/i);
  });

  it("renders the match tokens of the garden game", () => {
    const html = renderToStaticMarkup(<StoryGamePanel gameId="jardim-das-estacoes" />);
    expect(html).toContain("Primavera");
    expect(html).toContain("Verão");
    expect(html).toContain("Flor de degelo");
    expect(html).toContain("Plante cada flor na estação certa do jardim.");
  });
});

describe("new village boards", () => {
  it.each([
    ["oficina-dos-presentes", "craft"],
    ["correio-do-polo", "deduce"],
    ["lanternas-da-praca", "recall"],
    ["balanca-da-feira", "balance"],
    ["mosaico-do-coreto", "mosaic"],
  ] as const)("%s renders its dedicated board and the calm controls", (gameId, kind) => {
    const html = renderToStaticMarkup(<StoryGamePanel gameId={gameId} />);
    expect(html).toContain(`data-board-kind="${kind}"`);
    expect(html).toContain("Conferir");
    expect(html).toContain("Pular após 3");
    expect(html).toContain(">Pular<");
  });
});

describe("illustrated boards", () => {
  it("renders a real control for the lantern, workshop, balance and mosaic", () => {
    const lanterns = renderToStaticMarkup(<StoryGamePanel gameId="lanternas-da-praca" />);
    expect(lanterns).toContain("lantern-art");
    expect(lanterns).toContain("data-lantern=");
    const craft = renderToStaticMarkup(<StoryGamePanel gameId="oficina-dos-presentes" />);
    expect(craft).toContain("data-tile=");
    expect(craft).toContain("data-slot=");
    const balance = renderToStaticMarkup(<StoryGamePanel gameId="balanca-da-feira" />);
    expect(balance).toContain('data-pan="left"');
    expect(balance).toContain('data-pan="right"');
    expect(balance).toContain("data-good=");
    const mosaic = renderToStaticMarkup(<StoryGamePanel gameId="mosaico-do-coreto" />);
    expect(mosaic).toContain("mosaic-tile");
    expect(mosaic).toContain("data-cell=");
  });
});

describe("win summary", () => {
  it("shows the difficulty, the moves and the XP once", () => {
    const html = renderToStaticMarkup(
      <GameSummary title="Lanternas da Praça" difficulty="desafio" moves={12} attempts={2} xp={25} firstWin onAgain={() => {}} onVillage={() => {}} />
    );
    expect(html).toContain("Muito bem!");
    expect(html).toContain("Lanternas da Praça concluído no modo Desafio.");
    expect(html).toContain("Movimentos: 12 · Tentativas: 2");
    expect(html).toContain("+25 XP recebido.");
    expect(html).toContain("Jogar novamente");
    expect(html).toContain("Voltar à Vila");
  });

  it("says the first win was already received", () => {
    const html = renderToStaticMarkup(
      <GameSummary title="Sino Afinado" difficulty="normal" moves={4} attempts={1} xp={0} firstWin={false} onAgain={() => {}} onVillage={() => {}} />
    );
    expect(html).toContain("A primeira vitória já está registrada.");
  });
});
