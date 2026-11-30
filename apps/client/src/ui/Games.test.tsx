/**
 * The minigame catalogue (P09), server-side: the fifteen games the village really has, their place and host,
 * one action to play, and the honest note that playing is free and no game has a timer.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { GAMES, Games } from "./Games";

const TITLES = [
  "Jogo da Memória",
  "Sino Afinado",
  "Fio do Tempo",
  "Trenó na Neve",
  "Coro dos Nomes",
  "Mapa das Estrelas",
  "Lago dos Reflexos",
  "Ponte das Pegadas",
  "Forno da Memória",
  "Jardim das Estações",
  "Oficina dos Presentes",
  "Correio do Polo",
  "Lanternas da Praça",
  "Balança da Feira",
  "Mosaico do Coreto",
  "Grade do Campanário",
  "Torres do Campanário",
  "Pintura por Números",
];

const PLACES = [
  "Oficina de Brinquedos",
  "Campanário da Praça",
  "Tear da Alfaiataria",
  "Posto do Trenó",
  "Coreto do Parque",
  "Parque dos Pinheiros",
  "Lago dos Reflexos",
  "Pátio da Escola",
  "Forno da Cantina",
  "Jardim do Parque",
  "Ateliê de Enfeites",
  "Correio do Polo",
  "Praça das Luzes",
  "Feira da Praça",
];

describe("the minigame catalogue (P09)", () => {
  it("lists the eighteen real games with their place and action", () => {
    const html = renderToStaticMarkup(<Games />);
    expect(html).toContain('aria-label="Minijogos da Vila"');
    expect(html).toContain('data-board="P09"');
    expect(GAMES).toHaveLength(18);
    for (const title of TITLES) expect(html).toContain(title);
    for (const place of PLACES) expect(html).toContain(place);
    expect(html).toContain("Pip");
    expect(html).toContain("Nina");
    expect(html).toContain("Encontre os pares.");
    expect(html).toContain("Primeira vitória vale +25 XP");
    expect((html.match(/data-game-id="/g) ?? []).length).toBe(18);
    expect((html.match(/class="game-tile__play"/g) ?? []).length).toBe(18);
    expect(html).toContain('aria-label="Ir para uma categoria de minijogos"');
    expect(html).toContain('class="game-jump"');
    expect((html.match(/aria-controls="game-group-/g) ?? []).length).toBe(6);
  });

  it("says playing is free and no game has a timer", () => {
    const html = renderToStaticMarkup(<Games />);
    expect(html).toContain("Jogar nunca é uma doação.");
    expect(html).toContain("Nenhum jogo tem cronômetro");
    expect(html).toContain("pular depois de três tentativas");
    expect(html).toContain("Jogos concluídos");
    expect(html).toContain("Vitórias no Desafio");
    for (const category of ["Memória", "Música", "Lógica", "Oficina", "Natureza", "Enigmas"]) expect(html).toContain(category);
    for (const name of ["Tetris", "Pop It", "Gemini", "Chicken", "Sudoku", "Colorir", "7 Erros"]) expect(html).not.toContain(name);
  });
});
