/**
 * The fifteen village minigames (PROPOSTA; slice 12 and IMPL-0038). One catalogue binds every game to a
 * village place, a host and a category; the XP of a quest never depends on the result. Every game has the same
 * skip contract: no timer, adjustable difficulty, and a skip control after three attempts. The existing memory
 * game keeps its v1 event id, so v1 events do not change.
 *
 * The play track is derived here: each game has one quick mission for its first win (the memory game reuses
 * the existing `play-memory`), and four mastery milestones are settled from counters derived from `Progress`.
 */
import type { Mission, Progress } from "../progress";
import { settleMilestonesIn, type Counters } from "./milestones";
import type { Milestone, StoryCatalog } from "./types";

export type MinigameId =
  | "jogo-da-memoria" | "sino-afinado" | "fio-do-tempo" | "treno-na-neve" | "coro-dos-nomes"
  | "mapa-das-estrelas" | "lago-dos-reflexos" | "ponte-das-pegadas" | "forno-da-memoria" | "jardim-das-estacoes"
  | "oficina-dos-presentes" | "correio-do-polo" | "lanternas-da-praca" | "balanca-da-feira" | "mosaico-do-coreto"
  | "grade-do-campanario" | "torres-do-campanario" | "pintura-por-numeros";

export type MinigameCategory = "memoria" | "musica" | "logica" | "oficina" | "natureza" | "enigmas";

export type MinigameDifficulty = "calma" | "normal" | "desafio";
export const MINIGAME_DIFFICULTIES: readonly MinigameDifficulty[] = ["calma", "normal", "desafio"];

export const MINIGAME_CATEGORY_LABEL: Record<MinigameCategory, string> = {
  memoria: "Memória",
  musica: "Música",
  logica: "Lógica",
  oficina: "Oficina",
  natureza: "Natureza",
  enigmas: "Enigmas",
};

export const MINIGAME_EVENT_IDS = ["win", "win-calma", "win-normal", "win-desafio"] as const;
export type MinigameEventId = (typeof MINIGAME_EVENT_IDS)[number];
const MINIGAME_EVENT_SET: ReadonlySet<string> = new Set(MINIGAME_EVENT_IDS);
export const isMinigameEventId = (eventId: string): eventId is MinigameEventId => MINIGAME_EVENT_SET.has(eventId);

export interface Minigame {
  id: MinigameId;
  title: string;
  /** Event written when the player completes a story interaction of this game; the active quest lists the one it waits for. */
  eventId: string;
  skipAfterAttempts: 3;
  difficulties: readonly ["calma", "normal", "desafio"];
  timed: false;
  /** The place of the village where the game is played: a site id, a shop id or a named scene anchor. */
  locationId: string;
  locationLabel: string;
  hostName: string;
  hostRole: string;
  /** Short pt-BR line saying why the activity exists in that part of the village. */
  flavor: string;
  category: MinigameCategory;
  /** The quick mission that grants the first-win XP once. */
  playMissionId: string;
  playXp: number;
  /** First win on each difficulty after the first win; paid once per game and difficulty. */
  masteryXp?: Partial<Record<MinigameDifficulty, number>>;
}

interface GameOptions {
  eventId?: string;
  playXp?: number;
  masteryXp?: Partial<Record<MinigameDifficulty, number>>;
}

const game = (
  id: MinigameId,
  title: string,
  locationId: string,
  locationLabel: string,
  hostName: string,
  hostRole: string,
  flavor: string,
  category: MinigameCategory,
  options: GameOptions = {}
): Minigame => ({
  id,
  title,
  eventId: options.eventId ?? `${id}-win`,
  skipAfterAttempts: 3,
  difficulties: ["calma", "normal", "desafio"],
  timed: false,
  locationId,
  locationLabel,
  hostName,
  hostRole,
  flavor,
  category,
  playMissionId: id === "jogo-da-memoria" ? "play-memory" : `minigame-${id}`,
  playXp: options.playXp ?? 25,
  masteryXp: options.masteryXp,
});

export const MINIGAMES: readonly Minigame[] = [
  game(
    "jogo-da-memoria", "Jogo da Memória", "shop-02", "Oficina de Brinquedos",
    "Pip", "Aprendiz de brinquedeiro",
    "Pip guarda as cartas do balcão para quem quiser treinar a memória.",
    "memoria", { eventId: "memory-win", playXp: 40 }
  ),
  game(
    "sino-afinado", "Sino Afinado", "square-01", "Campanário da Praça",
    "Nina", "Sineira",
    "Nina afina os sinos da praça antes do fim da tarde.",
    "musica"
  ),
  game(
    "fio-do-tempo", "Fio do Tempo", "shop-03", "Tear da Alfaiataria",
    "Mestre Anselmo", "Relojoeiro",
    "Mestre Anselmo separa os fios por ano no balcão da alfaiataria.",
    "logica"
  ),
  game(
    "treno-na-neve", "Trenó na Neve", "civic-09", "Posto do Trenó",
    "Baltazar", "Guardião do trenó do Noel",
    "Baltazar conhece cada curva entre a colina e o posto.",
    "logica"
  ),
  game(
    "coro-dos-nomes", "Coro dos Nomes", "park-02", "Coreto do Parque",
    "Lia", "Criança do coro",
    "Lia ensaia as vozes no coreto quando a tarde fica quieta.",
    "musica"
  ),
  game(
    "mapa-das-estrelas", "Mapa das Estrelas", "park-01", "Parque dos Pinheiros",
    "Dona Guida", "Contadora de histórias",
    "Dona Guida aponta as constelações do banco do parque.",
    "logica"
  ),
  game(
    "lago-dos-reflexos", "Lago dos Reflexos", "pond", "Lago dos Reflexos",
    "Aurora", "Vigia do lago",
    "Aurora observa o que a água devolve ao fim do dia.",
    "natureza"
  ),
  game(
    "ponte-das-pegadas", "Ponte das Pegadas", "civic-04", "Pátio da Escola",
    "Duende", "Ajudante do Papai Noel",
    "O duende marca as pegadas do pátio da escola para as crianças seguirem.",
    "natureza"
  ),
  game(
    "forno-da-memoria", "Forno da Memória", "civic-02", "Forno da Cantina",
    "Dona Filó", "Mercadora do mercado oeste",
    "Dona Filó leva a receita do pão da feira para o forno da cantina.",
    "oficina"
  ),
  game(
    "jardim-das-estacoes", "Jardim das Estações", "park-03", "Jardim do Parque",
    "Duende", "Ajudante do Papai Noel",
    "O duende cuida dos canteiros e mostra a flor de cada estação.",
    "natureza"
  ),
  game(
    "oficina-dos-presentes", "Oficina dos Presentes", "shop-01", "Ateliê de Enfeites",
    "Duende", "Ajudante do Papai Noel",
    "No ateliê, o duende monta os presentes por peças.",
    "oficina"
  ),
  game(
    "correio-do-polo", "Correio do Polo", "plaza-post", "Correio do Polo",
    "Tomás", "Carteiro Sem Nome",
    "Tomás separa as cartas da Vila no balcão do correio da praça.",
    "logica"
  ),
  game(
    "lanternas-da-praca", "Lanternas da Praça", "square-02", "Praça das Luzes",
    "Lia", "Criança do coro",
    "Lia acende as lanternas na ordem da canção da praça.",
    "musica"
  ),
  game(
    "balanca-da-feira", "Balança da Feira", "market-east", "Feira da Praça",
    "Dona Filó", "Mercadora do mercado oeste",
    "Dona Filó divide as porções da feira em partes iguais.",
    "logica"
  ),
  game(
    "mosaico-do-coreto", "Mosaico do Coreto", "park-02", "Coreto do Parque",
    "Dona Guida", "Contadora de histórias",
    "Dona Guida completa o mosaico do piso do coreto, telha por telha.",
    "oficina"
  ),
  game(
    "grade-do-campanario", "Grade do Campanário", "square-01", "Campanário da Praça",
    "Mestre Anselmo", "Relojoeiro",
    "Mestre Anselmo risca as grades do campanário para quem gosta de números.",
    "enigmas", { playXp: 30, masteryXp: { calma: 10, normal: 15, desafio: 25 } }
  ),
  game(
    "torres-do-campanario", "Torres do Campanário", "square-01", "Campanário da Praça",
    "Mestre Anselmo", "Relojoeiro",
    "Do alto do campanário, Mestre Anselmo mostra quantas torres a rua deixa ver.",
    "enigmas", { playXp: 30, masteryXp: { calma: 10, normal: 15, desafio: 25 } }
  ),
  game(
    "pintura-por-numeros", "Pintura por Números", "shop-01", "Ateliê de Enfeites",
    "Duende", "Ajudante do Papai Noel",
    "No ateliê, o duende transforma pistas em desenhos de inverno.",
    "enigmas", { playXp: 30, masteryXp: { calma: 10, normal: 15, desafio: 25 } }
  ),
];

const BY_ID = new Map(MINIGAMES.map((entry) => [entry.id, entry]));
export const gameById = (id: MinigameId): Minigame | undefined => BY_ID.get(id);

/** Every play mission's accepted events; a mastery mission accepts only its own difficulty. */
const MISSION_EVENTS = new Map<string, ReadonlySet<string>>();
for (const entry of MINIGAMES) {
  MISSION_EVENTS.set(entry.playMissionId, MINIGAME_EVENT_SET);
  for (const difficulty of MINIGAME_DIFFICULTIES) {
    if (entry.masteryXp?.[difficulty] === undefined) continue;
    MISSION_EVENTS.set(`minigame-${entry.id}-${difficulty}`, new Set([`win-${difficulty}`]));
  }
}
export const minigameMissionEvents = (missionId: string): ReadonlySet<string> | undefined => MISSION_EVENTS.get(missionId);

const BY_TITLE = new Map(MINIGAMES.map((entry) => [entry.title, entry]));
const ALIASES: Readonly<Record<string, MinigameId>> = {
  "sing-brasa-calm": "coro-dos-nomes",
  "sing-brasa-again": "coro-dos-nomes",
  "sing-lake-echo": "coro-dos-nomes",
};

/**
 * The game a story interaction offers: the label after "Jogar " names the shared title, and the three
 * "sing-*" interactions of Book IV name the Coro only in their dialogue, so they have explicit aliases.
 */
export function minigameForInteraction(interaction: { id: string; label?: string }): Minigame | undefined {
  const alias = ALIASES[interaction.id];
  if (alias) return BY_ID.get(alias);
  const label = interaction.label ?? "";
  return label.startsWith("Jogar ") ? BY_TITLE.get(label.slice(6)) : undefined;
}

const MASTERY_LABEL: Record<MinigameDifficulty, string> = { calma: "Calma", normal: "Normal", desafio: "Desafio" };

/**
 * The play missions: one first-win mission per game that does not reuse `play-memory`, then one mastery mission
 * per new game and difficulty. `MINIGAME_EVENT_IDS` is the only event set; the mastery mission records the same
 * `win-<difficulty>` event under its own id, so XP is paid once and the existing games never change.
 */
export const MINIGAME_PLAY_MISSIONS: readonly Mission[] = [
  ...MINIGAMES
    .filter((entry) => entry.playMissionId !== "play-memory")
    .map((entry): Mission => ({
      id: entry.playMissionId,
      track: "play",
      title: `Complete uma partida de ${entry.title}`,
      target: 1,
      unit: "partida",
      xp: entry.playXp,
    })),
  ...MINIGAMES.flatMap((entry): Mission[] =>
    (Object.entries(entry.masteryXp ?? {}) as [MinigameDifficulty, number][]).map(([difficulty, xp]) => ({
      id: `minigame-${entry.id}-${difficulty}`,
      track: "play",
      title: `Vença ${entry.title} no modo ${MASTERY_LABEL[difficulty]}`,
      target: 1,
      unit: "vitória",
      xp,
    }))
  ),
];

const PLAY_MISSION_IDS = new Set<string>([
  ...MINIGAMES.map((entry) => entry.playMissionId),
  ...MINIGAME_PLAY_MISSIONS.map((mission) => mission.id),
]);
export const isMinigamePlayMission = (missionId: string): boolean => PLAY_MISSION_IDS.has(missionId);

/** Four mastery milestones; their counters are derived from the progress, never stored by a separate caller. */
export const MINIGAME_MILESTONES: readonly Milestone[] = [
  {
    id: "minigame-marco-5", book: 0, chainId: "minigames", order: 1,
    title: "Cinco jogos diferentes", counterKey: "minigame-wins", threshold: 5,
    xp: 50, reward: null, region: null,
  },
  {
    id: "minigame-marco-10", book: 0, chainId: "minigames", order: 2,
    title: "Dez jogos diferentes", counterKey: "minigame-wins", threshold: 10,
    xp: 75, reward: null, region: null,
  },
  {
    id: "minigame-marco-15", book: 0, chainId: "minigames", order: 3,
    title: "Quinze jogos diferentes", counterKey: "minigame-wins", threshold: 15,
    xp: 120, reward: { kind: "cosmetic", cosmeticId: "special-minigame-lights" }, region: null,
  },
  {
    id: "minigame-marco-desafio", book: 0, chainId: "minigames", order: 4,
    title: "Cinco vitórias no Desafio", counterKey: "minigame-challenge-wins", threshold: 5,
    xp: 100, reward: { kind: "cosmetic", cosmeticId: "back-minigame-sash" }, region: null,
  },
  {
    id: "minigame-marco-18", book: 0, chainId: "minigames", order: 5,
    title: "Os dezoito jogos da Vila", counterKey: "minigame-wins", threshold: 18,
    xp: 150, reward: null, region: null,
  },
  {
    id: "minigame-marco-desafio-10", book: 0, chainId: "minigames", order: 6,
    title: "Dez jogos vencidos no Desafio", counterKey: "minigame-challenge-wins", threshold: 10,
    xp: 100, reward: null, region: null,
  },
];

/** Counters read from `Progress`: distinct first wins and distinct challenge (desafio) wins. */
export const minigameCounters = (p: Progress): Counters => {
  let wins = 0, challenge = 0;
  for (const entry of MINIGAMES) {
    if (p.completed[entry.playMissionId]) wins++;
    if (p.seen[`${entry.playMissionId}:win-desafio`]) challenge++;
  }
  return { "minigame-wins": wins, "minigame-challenge-wins": challenge };
};

/** Settles the minigame milestones that the current progress has reached; pure and idempotent. */
export const settleMinigameMilestonesIn = (catalog: StoryCatalog, p: Progress): Progress =>
  settleMilestonesIn(catalog, minigameCounters(p), p).progress;
