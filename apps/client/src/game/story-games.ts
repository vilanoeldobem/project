/**
 * Rules of the fourteen story minigames (PROPOSTA, slice 12; IMPL-0038). Pure data and functions: no React, no store, no
 * timer and no `Math.random`. The two calm mechanics are ordering (a sequence of themed tokens) and matching
 * (each left token belongs to one right token). A seed changes only the display order; the solution is the
 * canonical order/pairs for the game and difficulty. The memory game stays in `ui/MemoryGame.tsx` and is the
 * fifteenth game.
 */
import type { MinigameDifficulty, MinigameId } from "@vila/shared/game/quests-v2/minigames";
import { questStateIn } from "@vila/shared/game/quests-v2/catalog";
import type { Progress } from "@vila/shared/game/progress";
import type { StoryCatalog, StoryInteraction } from "@vila/shared/game/quests-v2/types";
import { STORY_WORLD } from "@vila/shared/game/quests-v2/world";
import { Rng } from "../scene/gen/rng";
import { generateSkyscrapers, generateSudoku } from "./puzzles/latin";
import { generateNonogram } from "./puzzles/nonogram";
import { generatePacking, type PackingGenerated } from "./puzzles/packing";
import { generateScale, type ScalePuzzle } from "./puzzles/scale";

export type StoryGameId = Exclude<MinigameId, "jogo-da-memoria">;
export type Difficulty = MinigameDifficulty;

export type TokenArt =
  | { kind: "bell"; steps: number }
  | { kind: "tone"; steps: number }
  | { kind: "thread"; steps: number }
  | { kind: "route"; steps: number }
  | { kind: "voice"; steps: number }
  | { kind: "constellation"; points: readonly [number, number][] }
  | { kind: "reflection"; tone: number }
  | { kind: "footprint"; size: 1 | 2 | 3 }
  | { kind: "oven"; step: number }
  | { kind: "flower"; season?: 1 | 2 | 3 | 4 }
  | { kind: "letter" }
  | { kind: "house" };

export interface Token {
  id: string;
  label: string;
  art?: TokenArt;
}

export interface OrderPuzzle {
  kind: "order";
  rule: string;
  hint: string;
  tokens: Token[];
  solution: string[];
}

export interface MatchPuzzle {
  kind: "match";
  rule: string;
  hint: string;
  left: Token[];
  right: Token[];
  solution: Record<string, string>;
}

export interface PackingPuzzle extends PackingGenerated {
  kind: "packing";
  rule: string;
  hint: string;
  size: 4 | 5 | 6;
}

export interface DeducePuzzle {
  kind: "deduce";
  rule: string;
  hint: string;
  clues: string[];
  letters: Token[];
  recipients: Token[];
  solution: Record<string, string>;
}

export interface LanternToken {
  id: string;
  label: string;
  tone: 1 | 2 | 3;
}

export interface RecallPuzzle {
  kind: "recall";
  rule: string;
  hint: string;
  lanterns: LanternToken[];
  sequence: string[];
}

export interface MosaicPuzzle {
  kind: "mosaic";
  rule: string;
  hint: string;
  size: 3 | 4 | 5;
  tone: 1 | 2 | 3;
  lit: string[];
  solution: string[];
}

export interface SudokuPuzzle {
  kind: "sudoku";
  rule: string;
  hint: string;
  size: 4 | 6 | 9;
  boxRows: 2 | 3;
  boxCols: 2 | 3;
  /** Row-major, 0 = empty. */
  givens: number[];
  solution: number[];
}

export interface SkyscrapersPuzzle {
  kind: "skyscrapers";
  rule: string;
  hint: string;
  size: 4 | 5 | 6;
  givens: number[];
  solution: number[];
  clues: { north: number[]; south: number[]; east: number[]; west: number[] };
}

export interface NonogramPuzzle {
  kind: "nonogram";
  rule: string;
  hint: string;
  size: 5 | 10 | 15;
  rows: number[][];
  cols: number[][];
  solution: number[];
  motif: string;
}

export type Puzzle =
  | OrderPuzzle
  | MatchPuzzle
  | PackingPuzzle
  | DeducePuzzle
  | RecallPuzzle
  | ScalePuzzle
  | MosaicPuzzle
  | SudokuPuzzle
  | SkyscrapersPuzzle
  | NonogramPuzzle;

export interface StoryGameDefinition {
  id: StoryGameId;
  title: string;
  summary: string;
  instruction: string;
  build: (difficulty: Difficulty, seed: string) => Puzzle;
}

interface MatchPair {
  left: Token;
  right: Token;
}

interface OrderData {
  kind: "order";
  rule: string;
  hint: string;
  tiers: Record<Difficulty, readonly Token[]>;
}

interface MatchData {
  kind: "match";
  rule: string;
  hint: string;
  tiers: Record<Difficulty, readonly MatchPair[]>;
}

interface PackingData {
  kind: "packing";
  rule: string;
  hint: string;
  sizes: Record<Difficulty, 4 | 5 | 6>;
}

interface DeducePair {
  letter: Token;
  recipient: Token;
}

interface DeduceData {
  kind: "deduce";
  rule: string;
  hint: string;
  tiers: Record<Difficulty, { pairs: readonly DeducePair[]; clues: readonly string[] }>;
}

interface RecallData {
  kind: "recall";
  rule: string;
  hint: string;
  tiers: Record<Difficulty, { lanterns: number; steps: number }>;
}

interface ScaleData {
  kind: "scale";
  rule: string;
  hint: string;
  counts: Record<Difficulty, 6 | 9 | 12>;
  weighings: Record<Difficulty, 2 | 3>;
}

interface MosaicData {
  kind: "mosaic";
  rule: string;
  hint: string;
  tiers: Record<Difficulty, { size: 3 | 4 | 5; lit: number }>;
}

interface SudokuData {
  kind: "sudoku";
  rule: string;
  hint: string;
  sizes: Record<Difficulty, 4 | 6 | 9>;
}

interface SkyscrapersData {
  kind: "skyscrapers";
  rule: string;
  hint: string;
  sizes: Record<Difficulty, 4 | 5 | 6>;
}

interface NonogramData {
  kind: "nonogram";
  rule: string;
  hint: string;
  sizes: Record<Difficulty, 5 | 10 | 15>;
}

type GameData =
  | OrderData
  | MatchData
  | PackingData
  | DeduceData
  | RecallData
  | ScaleData
  | MosaicData
  | SudokuData
  | SkyscrapersData
  | NonogramData;

const t = (id: string, label: string): Token => ({ id, label });
const pair = (left: Token, right: Token): MatchPair => ({ left, right });
const dp = (id: string, label: string, to: string, toLabel: string): DeducePair => ({ letter: t(id, label), recipient: t(to, toLabel) });

const META: Record<StoryGameId, Omit<StoryGameDefinition, "build">> = {
  "sino-afinado": {
    id: "sino-afinado",
    title: "Sino Afinado",
    summary: "Ajuste cada sino à nota que a canção pede.",
    instruction: "Toque cada sino e escolha a nota certa no campanário.",
  },
  "fio-do-tempo": {
    id: "fio-do-tempo",
    title: "Fio do Tempo",
    summary: "Ordene os fios do mais antigo ao mais novo.",
    instruction: "Coloque os fios do tempo na ordem, do mais antigo ao mais novo.",
  },
  "treno-na-neve": {
    id: "treno-na-neve",
    title: "Trenó na Neve",
    summary: "Marque o caminho do trenó pela neve.",
    instruction: "Escolha o caminho do trenó, do alto da colina até a estação.",
  },
  "coro-dos-nomes": {
    id: "coro-dos-nomes",
    title: "Coro dos Nomes",
    summary: "Junte as vozes na ordem da canção.",
    instruction: "Coloque as vozes na ordem da canção, da primeira à última.",
  },
  "mapa-das-estrelas": {
    id: "mapa-das-estrelas",
    title: "Mapa das Estrelas",
    summary: "Ligue cada estrela à sua constelação.",
    instruction: "Ligue cada estrela à constelação certa no mapa.",
  },
  "lago-dos-reflexos": {
    id: "lago-dos-reflexos",
    title: "Lago dos Reflexos",
    summary: "Encontre o reflexo de cada coisa no lago.",
    instruction: "Encontre o reflexo de cada coisa no lago.",
  },
  "ponte-das-pegadas": {
    id: "ponte-das-pegadas",
    title: "Ponte das Pegadas",
    summary: "Atravesse a ponte na ordem das pegadas.",
    instruction: "Marque as pegadas na ordem, da menor para a maior.",
  },
  "forno-da-memoria": {
    id: "forno-da-memoria",
    title: "Forno da Memória",
    summary: "Siga a receita do forno sem pressa.",
    instruction: "Siga a receita do forno, do primeiro passo ao último.",
  },
  "jardim-das-estacoes": {
    id: "jardim-das-estacoes",
    title: "Jardim das Estações",
    summary: "Plante cada flor na estação certa.",
    instruction: "Plante cada flor na estação certa do jardim.",
  },
  "oficina-dos-presentes": {
    id: "oficina-dos-presentes",
    title: "Oficina dos Presentes",
    summary: "Gire cada peça e encaixe no contorno do presente.",
    instruction: "Escolha uma peça, gire e toque no contorno do presente.",
  },
  "correio-do-polo": {
    id: "correio-do-polo",
    title: "Correio do Polo",
    summary: "Leve cada carta ao morador certo seguindo as pistas.",
    instruction: "Leia as pistas, escolha uma carta e toque no destinatário.",
  },
  "lanternas-da-praca": {
    id: "lanternas-da-praca",
    title: "Lanternas da Praça",
    summary: "Acenda as lanternas na ordem que a praça mostra.",
    instruction: "Veja a ordem e repita a sequência no mesmo ritmo.",
  },
  "balanca-da-feira": {
    id: "balanca-da-feira",
    title: "Balança da Feira",
    summary: "Descubra qual porção da feira pesa mais usando a balança.",
    instruction: "Coloque as porções nos pratos, pese e aponte a mais pesada.",
  },
  "mosaico-do-coreto": {
    id: "mosaico-do-coreto",
    title: "Mosaico do Coreto",
    summary: "Complete a simetria do mosaico do coreto.",
    instruction: "Acenda as telhas que faltam para o desenho ficar simétrico.",
  },
  "grade-do-campanario": {
    id: "grade-do-campanario",
    title: "Grade do Campanário",
    summary: "Preencha a grade do campanário sem repetir números.",
    instruction: "Toque numa célula e escolha um número no teclado do campanário.",
  },
  "torres-do-campanario": {
    id: "torres-do-campanario",
    title: "Torres do Campanário",
    summary: "Use as pistas para descobrir a altura de cada torre.",
    instruction: "Use as pistas das quatro bordas para posicionar as torres.",
  },
  "pintura-por-numeros": {
    id: "pintura-por-numeros",
    title: "Pintura por Números",
    summary: "Pinte o desenho escondido atrás das pistas.",
    instruction: "Alterne entre pintar e marcar vazio; as pistas ficam nas bordas.",
  },
};

const fio = {
  calma: [
    t("fio-1", "A primeira promessa (ano 1)"),
    t("fio-2", "A carta de Alba (ano 12)"),
    t("fio-3", "O trenó de Baltazar (ano 30)"),
    t("fio-4", "A Longa Noite (ano 50)"),
  ],
  normal: [
    t("fio-1", "A primeira promessa (ano 1)"),
    t("fio-2", "A carta de Alba (ano 12)"),
    t("fio-3", "O trenó de Baltazar (ano 30)"),
    t("fio-4", "A Longa Noite (ano 50)"),
    t("fio-5", "O amanhecer (ano 51)"),
  ],
  desafio: [
    t("fio-1", "A primeira promessa (ano 1)"),
    t("fio-2", "A carta de Alba (ano 12)"),
    t("fio-3", "O trenó de Baltazar (ano 30)"),
    t("fio-4", "A Longa Noite (ano 50)"),
    t("fio-5", "O amanhecer (ano 51)"),
    t("fio-6", "A nova vigília (ano 52)"),
  ],
} as const;

const treno = {
  calma: [
    t("treno-hill", "Alto da colina"),
    t("treno-pine", "Curva do pinheiro"),
    t("treno-bridge", "Ponte de gelo"),
    t("treno-station", "Estação do Trenó"),
  ],
  normal: [
    t("treno-hill", "Alto da colina"),
    t("treno-pine", "Curva do pinheiro"),
    t("treno-bridge", "Ponte de gelo"),
    t("treno-valley", "Vale do Vento Branco"),
    t("treno-station", "Estação do Trenó"),
  ],
  desafio: [
    t("treno-hill", "Alto da colina"),
    t("treno-pine", "Curva do pinheiro"),
    t("treno-bridge", "Ponte de gelo"),
    t("treno-valley", "Vale do Vento Branco"),
    t("treno-plaza", "Praça da Vila"),
    t("treno-station", "Estação do Trenó"),
  ],
} as const;

const coro = {
  calma: [t("voz-guida", "Dona Guida"), t("voz-nina", "Nina"), t("voz-tomas", "Tomás"), t("voz-alba", "Alba")],
  normal: [
    t("voz-guida", "Dona Guida"),
    t("voz-nina", "Nina"),
    t("voz-tomas", "Tomás"),
    t("voz-brasa", "Brasa"),
    t("voz-alba", "Alba"),
  ],
  desafio: [
    t("voz-guida", "Dona Guida"),
    t("voz-nina", "Nina"),
    t("voz-tomas", "Tomás"),
    t("voz-brasa", "Brasa"),
    t("voz-nivaldo", "Seu Nivaldo"),
    t("voz-alba", "Alba"),
  ],
} as const;

const pegadas = {
  calma: [
    t("pegada-passarinho", "Pegada de passarinho"),
    t("pegada-lia", "Pegada de Lia"),
    t("pegada-tomas", "Pegada de Tomás"),
    t("pegada-guardiao", "Pegada do Guardião"),
  ],
  normal: [
    t("pegada-passarinho", "Pegada de passarinho"),
    t("pegada-lia", "Pegada de Lia"),
    t("pegada-pip", "Pegada de Pip"),
    t("pegada-tomas", "Pegada de Tomás"),
    t("pegada-guardiao", "Pegada do Guardião"),
  ],
  desafio: [
    t("pegada-passarinho", "Pegada de passarinho"),
    t("pegada-lia", "Pegada de Lia"),
    t("pegada-pip", "Pegada de Pip"),
    t("pegada-tomas", "Pegada de Tomás"),
    t("pegada-brasa", "Pegada de Brasa"),
    t("pegada-guardiao", "Pegada do Guardião"),
  ],
} as const;

const forno = {
  calma: [
    t("forno-acender", "Acender o forno"),
    t("forno-peneirar", "Peneirar a farinha"),
    t("forno-sovar", "Sovar a massa"),
    t("forno-assar", "Assar o pão"),
  ],
  normal: [
    t("forno-acender", "Acender o forno"),
    t("forno-peneirar", "Peneirar a farinha"),
    t("forno-acucar", "Misturar o açúcar"),
    t("forno-sovar", "Sovar a massa"),
    t("forno-assar", "Assar o pão"),
  ],
  desafio: [
    t("forno-acender", "Acender o forno"),
    t("forno-peneirar", "Peneirar a farinha"),
    t("forno-acucar", "Misturar o açúcar"),
    t("forno-sovar", "Sovar a massa"),
    t("forno-assar", "Assar o pão"),
    t("forno-repartir", "Repartir na feira"),
  ],
} as const;

const sinoPairs = [
  pair(t("sino-1", "Sino de 1 palmo"), t("nota-la", "Lá (agudo)")),
  pair(t("sino-2", "Sino de 2 palmos"), t("nota-sol", "Sol")),
  pair(t("sino-3", "Sino de 3 palmos"), t("nota-fa", "Fá")),
  pair(t("sino-4", "Sino de 4 palmos"), t("nota-mi", "Mi")),
  pair(t("sino-5", "Sino de 5 palmos"), t("nota-re", "Ré")),
  pair(t("sino-6", "Sino de 6 palmos"), t("nota-do", "Dó (grave)")),
] as const;

const lagoPairs = [
  pair(t("lago-lanterna", "Lanterna"), t("reflexo-luz", "Luz tremida")),
  pair(t("lago-sino", "Sino"), t("reflexo-circulo", "Círculo escuro")),
  pair(t("lago-rena", "Rena"), t("reflexo-galhada", "Galhada")),
  pair(t("lago-casa", "Casa"), t("reflexo-janela", "Janela acesa")),
  pair(t("lago-estrela", "Estrela"), t("reflexo-ponto", "Ponto no fundo")),
  pair(t("lago-treno", "Trenó"), t("reflexo-rastro", "Rastro na margem")),
  pair(t("lago-ponte", "Ponte"), t("reflexo-arco", "Arco partido")),
  pair(t("lago-vela", "Vela"), t("reflexo-chama", "Chama invertida")),
] as const;

const mapaPairs = [
  pair(t("estrela-chegada", "Estrela da Chegada"), t("constelacao-porta", "Constelação da Porta")),
  pair(t("estrela-correio", "Estrela do Correio"), t("constelacao-carta", "Constelação da Carta")),
  pair(t("estrela-lago", "Estrela do Lago"), t("constelacao-espelho", "Constelação do Espelho")),
  pair(t("estrela-treno", "Estrela do Trenó"), t("constelacao-treno", "Constelação do Trenó")),
  pair(t("estrela-vigilia", "Estrela da Vigília"), t("constelacao-vela", "Constelação da Vela")),
  pair(t("estrela-amanhecer", "Estrela do Amanhecer"), t("constelacao-sol", "Constelação do Sol")),
  pair(t("estrela-fundacao", "Estrela da Fundação"), t("constelacao-pedra", "Constelação da Pedra")),
  pair(t("estrela-arquivo", "Estrela do Arquivo"), t("constelacao-livro", "Constelação do Livro")),
] as const;

const jardimPairs = [
  pair(t("flor-degelo", "Flor de degelo"), t("estacao-primavera", "Primavera")),
  pair(t("flor-sol", "Flor de sol"), t("estacao-verao", "Verão")),
  pair(t("flor-colheita", "Flor de colheita"), t("estacao-outono", "Outono")),
  pair(t("flor-geada", "Flor de geada"), t("estacao-inverno", "Inverno")),
  pair(t("flor-orvalho", "Flor de orvalho"), t("estacao-primavera", "Primavera")),
  pair(t("flor-sombra", "Flor de sombra"), t("estacao-verao", "Verão")),
  pair(t("flor-vento", "Flor de vento"), t("estacao-outono", "Outono")),
  pair(t("flor-neve", "Flor de neve"), t("estacao-inverno", "Inverno")),
] as const;

const DATA: Record<StoryGameId, GameData> = {
  "sino-afinado": {
    kind: "match",
    rule: "Quanto maior o sino, mais grave a nota.",
    hint: "Comece pelo sino maior: ele pede a nota mais grave.",
    tiers: {
      calma: sinoPairs.slice(0, 4),
      normal: sinoPairs.slice(0, 5),
      desafio: sinoPairs,
    },
  },
  "fio-do-tempo": {
    kind: "order",
    rule: "Ordene os fios do mais antigo ao mais novo.",
    hint: "O ano 1 abre o fio.",
    tiers: fio,
  },
  "treno-na-neve": {
    kind: "order",
    rule: "Ordene o caminho do alto da colina até a estação.",
    hint: "A colina é o começo; a estação é o fim.",
    tiers: treno,
  },
  "coro-dos-nomes": {
    kind: "order",
    rule: "A canção começa em Dona Guida e termina em Alba. Ordene as vozes do meio.",
    hint: "Dona Guida abre a canção e Alba fecha.",
    tiers: coro,
  },
  "mapa-das-estrelas": {
    kind: "match",
    rule: "Cada estrela pertence à constelação que leva o seu nome.",
    hint: "A constelação tem o mesmo nome da estrela.",
    tiers: {
      calma: mapaPairs.slice(0, 4),
      normal: mapaPairs.slice(0, 6),
      desafio: mapaPairs,
    },
  },
  "lago-dos-reflexos": {
    kind: "match",
    rule: "Cada coisa do lago tem um reflexo. Encontre o par de cada uma.",
    hint: "A lanterna reflete uma luz que treme.",
    tiers: {
      calma: lagoPairs.slice(0, 4),
      normal: lagoPairs.slice(0, 6),
      desafio: lagoPairs,
    },
  },
  "ponte-das-pegadas": {
    kind: "order",
    rule: "Ordene as pegadas da menor para a maior.",
    hint: "O passarinho deixa a menor pegada.",
    tiers: pegadas,
  },
  "forno-da-memoria": {
    kind: "order",
    rule: "Siga a receita do forno, do primeiro passo ao último.",
    hint: "Acender o forno vem antes de tudo.",
    tiers: forno,
  },
  "jardim-das-estacoes": {
    kind: "match",
    rule: "Cada flor abre numa estação. Leve cada flor ao seu canteiro.",
    hint: "A primavera recebe a flor de degelo.",
    tiers: {
      calma: jardimPairs.slice(0, 4),
      normal: jardimPairs.slice(0, 6),
      desafio: jardimPairs,
    },
  },
  "oficina-dos-presentes": {
    kind: "packing",
    rule: "Gire cada peça e encaixe no contorno do presente, sem sobrepor.",
    hint: "Cada peça só cabe no contorno; gire antes de encaixar.",
    sizes: { calma: 4, normal: 5, desafio: 6 },
  },
  "correio-do-polo": {
    kind: "deduce",
    rule: "Cada carta tem um destinatário. As pistas bastam.",
    hint: "Comece pela carta que só um morador pode receber.",
    tiers: {
      calma: {
        pairs: [
          dp("carta-fita", "Carta com fita verde", "dest-guida", "Dona Guida"),
          dp("carta-treno", "Carta com selo de trenó", "dest-nivaldo", "Seu Nivaldo"),
          dp("carta-pao", "Carta com cheiro de pão", "dest-filo", "Dona Filó"),
        ],
        clues: [
          "A carta com fita verde é para quem conta histórias.",
          "A carta com selo de trenó é para quem entrega as cartas.",
        ],
      },
      normal: {
        pairs: [
          dp("carta-fita", "Carta com fita verde", "dest-guida", "Dona Guida"),
          dp("carta-treno", "Carta com selo de trenó", "dest-nivaldo", "Seu Nivaldo"),
          dp("carta-pao", "Carta com cheiro de pão", "dest-filo", "Dona Filó"),
          dp("carta-relogio", "Carta com ponteiro de relógio", "dest-anselmo", "Mestre Anselmo"),
        ],
        clues: [
          "A carta com fita verde é para quem conta histórias.",
          "A carta com selo de trenó é para quem entrega as cartas.",
          "A carta com ponteiro de relógio é de quem conserta relógios.",
        ],
      },
      desafio: {
        pairs: [
          dp("carta-fita", "Carta com fita verde", "dest-guida", "Dona Guida"),
          dp("carta-treno", "Carta com selo de trenó", "dest-nivaldo", "Seu Nivaldo"),
          dp("carta-pao", "Carta com cheiro de pão", "dest-filo", "Dona Filó"),
          dp("carta-relogio", "Carta com ponteiro de relógio", "dest-anselmo", "Mestre Anselmo"),
          dp("carta-sininho", "Carta com sininho", "dest-nina", "Nina"),
        ],
        clues: [
          "A carta com fita verde é para quem conta histórias.",
          "A carta com selo de trenó é para quem entrega as cartas.",
          "A carta com ponteiro de relógio é de quem conserta relógios.",
          "O sininho é de quem afina os sinos.",
        ],
      },
    },
  },
  "lanternas-da-praca": {
    kind: "recall",
    rule: "Repita a sequência de luzes, uma a uma. Um erro acende a lanterna certa e recomeça a rodada.",
    hint: "Você pode rever a sequência quando quiser.",
    tiers: {
      calma: { lanterns: 3, steps: 4 },
      normal: { lanterns: 5, steps: 6 },
      desafio: { lanterns: 9, steps: 8 },
    },
  },
  "balanca-da-feira": {
    kind: "scale",
    rule: "Uma porção da feira pesa mais. Use a balança para descobrir qual, em poucas pesagens.",
    hint: "Divida as porções em grupos iguais e compare os grupos.",
    counts: { calma: 6, normal: 9, desafio: 12 },
    weighings: { calma: 2, normal: 2, desafio: 3 },
  },
  "mosaico-do-coreto": {
    kind: "mosaic",
    rule: "O mosaico é simétrico dos dois lados.",
    hint: "Cada telha acesa tem uma telha igual do outro lado.",
    tiers: {
      calma: { size: 3, lit: 2 },
      normal: { size: 4, lit: 4 },
      desafio: { size: 5, lit: 6 },
    },
  },
  "grade-do-campanario": {
    kind: "sudoku",
    rule: "Preencha a grade sem repetir número em cada linha, coluna e quadrado.",
    hint: "Comece pela linha ou coluna com menos espaços vazios.",
    sizes: { calma: 4, normal: 6, desafio: 9 },
  },
  "torres-do-campanario": {
    kind: "skyscrapers",
    rule: "Cada linha e coluna tem torres de 1 a N, sem repetir. As pistas dizem quantas torres você vê de cada lado.",
    hint: "Uma pista 1 esconde a torre mais alta naquela ponta.",
    sizes: { calma: 4, normal: 5, desafio: 6 },
  },
  "pintura-por-numeros": {
    kind: "nonogram",
    rule: "Pinte as células que completam as pistas de cada linha e coluna.",
    hint: "Some as pistas e os espaços obrigatórios antes de pintar.",
    sizes: { calma: 5, normal: 10, desafio: 15 },
  },
};

const GAME_IDS: readonly StoryGameId[] = [
  "sino-afinado",
  "fio-do-tempo",
  "treno-na-neve",
  "coro-dos-nomes",
  "mapa-das-estrelas",
  "lago-dos-reflexos",
  "ponte-das-pegadas",
  "forno-da-memoria",
  "jardim-das-estacoes",
  "oficina-dos-presentes",
  "correio-do-polo",
  "lanternas-da-praca",
  "balanca-da-feira",
  "mosaico-do-coreto",
  "grade-do-campanario",
  "torres-do-campanario",
  "pintura-por-numeros",
];

const shuffle = <T>(rng: Rng, items: readonly T[]): T[] => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

const uniqueRight = (pairs: readonly MatchPair[]): Token[] => {
  const seen = new Map<string, Token>();
  for (const pair of pairs) if (!seen.has(pair.right.id)) seen.set(pair.right.id, pair.right);
  return [...seen.values()];
};

/** Four-point constellation sketches drawn on a 24 × 24 grid, cycled by pair. */
const CONSTELLATIONS: readonly (readonly [number, number][])[] = [
  [[4, 18], [10, 8], [18, 12], [20, 4]],
  [[5, 5], [12, 15], [18, 9], [22, 18]],
  [[3, 12], [9, 4], [15, 12], [21, 6]],
  [[6, 20], [8, 10], [16, 16], [20, 8]],
  [[2, 6], [10, 10], [16, 4], [22, 14]],
  [[7, 3], [13, 11], [19, 7], [23, 20]],
  [[4, 14], [10, 20], [16, 10], [21, 2]],
  [[2, 18], [8, 6], [14, 14], [22, 10]],
];

const orderArt = (id: StoryGameId, index: number): TokenArt | undefined => {
  switch (id) {
    case "fio-do-tempo":
      return { kind: "thread", steps: index + 1 };
    case "treno-na-neve":
      return { kind: "route", steps: index + 1 };
    case "coro-dos-nomes":
      return { kind: "voice", steps: index + 1 };
    case "ponte-das-pegadas":
      return { kind: "footprint", size: (Math.min(index, 2) + 1) as 1 | 2 | 3 };
    case "forno-da-memoria":
      return { kind: "oven", step: index + 1 };
    default:
      return undefined;
  }
};

const matchArt = (id: StoryGameId, index: number, side: "left" | "right"): TokenArt | undefined => {
  switch (id) {
    case "sino-afinado":
      return side === "left" ? { kind: "bell", steps: index + 1 } : { kind: "tone", steps: 6 - index };
    case "lago-dos-reflexos":
      return { kind: "reflection", tone: (index % 4) + 1 };
    case "mapa-das-estrelas":
      return { kind: "constellation", points: CONSTELLATIONS[index % CONSTELLATIONS.length] };
    case "jardim-das-estacoes":
      return side === "left" ? { kind: "flower" } : { kind: "flower", season: ((index % 4) + 1) as 1 | 2 | 3 | 4 };
    default:
      return undefined;
  }
};

const buildOrder = (id: StoryGameId, data: OrderData, difficulty: Difficulty, seed: string): OrderPuzzle => {
  const rng = new Rng(`${id}|${difficulty}|${seed}`, "story-game");
  const canonical = data.tiers[difficulty];
  const solution = canonical.map((token) => token.id);
  const indexOf = new Map(canonical.map((token, index) => [token.id, index]));
  const tokens = canonical.map((token) => {
    const art = orderArt(id, indexOf.get(token.id) ?? 0);
    return art ? { ...token, art } : token;
  });
  return { kind: "order", rule: data.rule, hint: data.hint, tokens: shuffle(rng, tokens), solution };
};

const buildMatch = (id: StoryGameId, data: MatchData, difficulty: Difficulty, seed: string): MatchPuzzle => {
  const rng = new Rng(`${id}|${difficulty}|${seed}`, "story-game");
  const pairs = data.tiers[difficulty];
  const pairOf = new Map(pairs.map((pair, index) => [pair.left.id, index]));
  const rightPair = new Map<string, number>();
  pairs.forEach((pair, index) => { if (!rightPair.has(pair.right.id)) rightPair.set(pair.right.id, index); });
  const withArt = (token: Token, side: "left" | "right"): Token => {
    const art = matchArt(id, (side === "left" ? pairOf.get(token.id) : rightPair.get(token.id)) ?? 0, side);
    return art ? { ...token, art } : token;
  };
  return {
    kind: "match",
    rule: data.rule,
    hint: data.hint,
    left: shuffle(rng, pairs.map((pair) => withArt(pair.left, "left"))),
    right: shuffle(rng, uniqueRight(pairs).map((token) => withArt(token, "right"))),
    solution: Object.fromEntries(pairs.map((pair) => [pair.left.id, pair.right.id])),
  };
};

const buildPacking = (id: StoryGameId, data: PackingData, difficulty: Difficulty, seed: string): PackingPuzzle => {
  const size = data.sizes[difficulty];
  return { kind: "packing", rule: data.rule, hint: data.hint, size, ...generatePacking(size, `${id}|${difficulty}|${seed}`) };
};

const buildDeduce = (id: StoryGameId, data: DeduceData, difficulty: Difficulty, seed: string): DeducePuzzle => {
  const rng = new Rng(`${id}|${difficulty}|${seed}`, "story-game");
  const tier = data.tiers[difficulty];
  return {
    kind: "deduce",
    rule: data.rule,
    hint: data.hint,
    clues: [...tier.clues],
    letters: shuffle(rng, tier.pairs.map((pair) => ({ ...pair.letter, art: { kind: "letter" } as const }))),
    recipients: shuffle(rng, [...new Map(tier.pairs.map((pair) => [pair.recipient.id, pair.recipient])).values()]
      .map((token) => ({ ...token, art: { kind: "house" } as const }))),
    solution: Object.fromEntries(tier.pairs.map((pair) => [pair.letter.id, pair.recipient.id])),
  };
};

const buildRecall = (id: StoryGameId, data: RecallData, difficulty: Difficulty, seed: string): RecallPuzzle => {
  const rng = new Rng(`${id}|${difficulty}|${seed}`, "story-game");
  const tier = data.tiers[difficulty];
  const lanterns = Array.from({ length: tier.lanterns }, (_, index): LanternToken => ({
    id: `lantern-${index + 1}`,
    label: `Lanterna ${index + 1}`,
    tone: ((index % 3) + 1) as 1 | 2 | 3,
  }));
  const sequence = Array.from({ length: tier.steps }, () => rng.pick(lanterns).id);
  return { kind: "recall", rule: data.rule, hint: data.hint, lanterns, sequence };
};

const buildScale = (id: StoryGameId, data: ScaleData, difficulty: Difficulty, seed: string): ScalePuzzle => {
  return {
    kind: "scale",
    rule: data.rule,
    hint: data.hint,
    weighings: data.weighings[difficulty],
    ...generateScale(data.counts[difficulty], `${id}|${difficulty}|${seed}`),
  };
};

const buildMosaic = (id: StoryGameId, data: MosaicData, difficulty: Difficulty, seed: string): MosaicPuzzle => {
  const rng = new Rng(`${id}|${difficulty}|${seed}`, "story-game");
  const { size, lit: litCount } = data.tiers[difficulty];
  const left: string[] = [];
  for (let row = 0; row < size; row++) for (let col = 0; col < Math.floor(size / 2); col++) left.push(`m-${row}-${col}`);
  const lit = shuffle(rng, left).slice(0, Math.min(litCount, left.length));
  const solution = lit.map((id) => {
    const [, row, col] = id.split("-").map(Number);
    return `m-${row}-${size - 1 - col}`;
  });
  return { kind: "mosaic", rule: data.rule, hint: data.hint, size, tone: rng.int(1, 3) as 1 | 2 | 3, lit, solution };
};

const buildSudoku = (data: SudokuData, difficulty: Difficulty, seed: string): SudokuPuzzle => {
  const size = data.sizes[difficulty];
  return { kind: "sudoku", rule: data.rule, hint: data.hint, size, ...generateSudoku(size, seed) };
};

const buildSkyscrapers = (data: SkyscrapersData, difficulty: Difficulty, seed: string): SkyscrapersPuzzle => {
  const size = data.sizes[difficulty];
  return { kind: "skyscrapers", rule: data.rule, hint: data.hint, size, ...generateSkyscrapers(size, seed) };
};

const buildNonogram = (data: NonogramData, difficulty: Difficulty, seed: string): NonogramPuzzle => {
  const size = data.sizes[difficulty];
  return { kind: "nonogram", rule: data.rule, hint: data.hint, size, ...generateNonogram(size, seed) };
};

export const STORY_GAMES: readonly StoryGameDefinition[] = GAME_IDS.map((id) => {
  const meta = META[id];
  const data = DATA[id];
  return {
    ...meta,
    build: (difficulty, seed) => {
      switch (data.kind) {
        case "order":
          return buildOrder(id, data, difficulty, seed);
        case "match":
          return buildMatch(id, data, difficulty, seed);
        case "packing":
          return buildPacking(id, data, difficulty, seed);
        case "deduce":
          return buildDeduce(id, data, difficulty, seed);
        case "recall":
          return buildRecall(id, data, difficulty, seed);
        case "scale":
          return buildScale(id, data, difficulty, seed);
        case "mosaic":
          return buildMosaic(id, data, difficulty, seed);
        case "sudoku":
          return buildSudoku(data, difficulty, `${id}|${difficulty}|${seed}`);
        case "skyscrapers":
          return buildSkyscrapers(data, difficulty, `${id}|${difficulty}|${seed}`);
        case "nonogram":
          return buildNonogram(data, difficulty, `${id}|${difficulty}|${seed}`);
      }
    },
  };
});

export const storyGame = (id: StoryGameId): StoryGameDefinition | undefined =>
  STORY_GAMES.find((game) => game.id === id);

/**
 * The interaction of an open quest when duplicate ids exist (`coro-dos-nomes` appears four times). With quests
 * in parallel, the first candidate whose quest is active and whose event is unseen wins; a candidate of a quest
 * that is not open is the fallback, so a panel can still open for it.
 */
export function storyInteractionFor(
  id: string,
  catalog: StoryCatalog,
  progress: Progress
): StoryInteraction | undefined {
  const candidates = STORY_WORLD.interactions.filter((interaction) => interaction.id === id);
  return (
    candidates.find(
      (interaction) =>
        questStateIn(catalog, progress, interaction.questId) === "active" &&
        !progress.seen[`${interaction.questId}:${interaction.id}`]
    ) ?? candidates[0]
  );
}

export const canSkip = (attempts: number): boolean => attempts >= 3;

export const orderCorrect = (puzzle: OrderPuzzle, picks: readonly string[]): boolean =>
  picks.length === puzzle.solution.length && puzzle.solution.every((id, index) => picks[index] === id);

export const orderScore = (puzzle: OrderPuzzle, picks: readonly string[]): number => {
  const length = Math.min(picks.length, puzzle.solution.length);
  let score = 0;
  for (let i = 0; i < length; i++) if (picks[i] === puzzle.solution[i]) score++;
  return score;
};

export const matchCorrect = (puzzle: MatchPuzzle, pairs: Readonly<Record<string, string>>): boolean =>
  puzzle.left.every((token) => pairs[token.id] === puzzle.solution[token.id]);

export const matchScore = (puzzle: MatchPuzzle, pairs: Readonly<Record<string, string>>): number =>
  puzzle.left.filter((token) => pairs[token.id] === puzzle.solution[token.id]).length;


export const deduceCorrect = (puzzle: DeducePuzzle, pairs: Readonly<Record<string, string>>): boolean =>
  puzzle.letters.every((token) => pairs[token.id] === puzzle.solution[token.id]);

export const deduceScore = (puzzle: DeducePuzzle, pairs: Readonly<Record<string, string>>): number =>
  puzzle.letters.filter((token) => pairs[token.id] === puzzle.solution[token.id]).length;

export const recallCorrect = (puzzle: RecallPuzzle, picks: readonly string[]): boolean =>
  picks.length === puzzle.sequence.length && puzzle.sequence.every((id, index) => picks[index] === id);

export const recallScore = (puzzle: RecallPuzzle, picks: readonly string[]): number => {
  const length = Math.min(picks.length, puzzle.sequence.length);
  let score = 0;
  for (let i = 0; i < length; i++) if (picks[i] === puzzle.sequence[i]) score++;
  return score;
};

export const mosaicCorrect = (puzzle: MosaicPuzzle, chosen: readonly string[]): boolean => {
  const on = new Set([...puzzle.lit, ...chosen]);
  if (!puzzle.solution.every((id) => on.has(id))) return false;
  for (const id of chosen) {
    const [, row, col] = id.split("-").map(Number);
    if (!on.has(`m-${row}-${puzzle.size - 1 - col}`)) return false;
  }
  return true;
};

export const mosaicScore = (puzzle: MosaicPuzzle, chosen: readonly string[]): number =>
  puzzle.solution.filter((id) => chosen.includes(id)).length;
