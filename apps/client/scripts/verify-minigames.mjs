/**
 * verify-minigames.mjs — the eighteen-game catalogue, the village anchors, the first-win XP and the summary,
 * in a real Chrome. It needs the client Worker (`pnpm --filter @vila/client dev:worker`, :8799); play XP is
 * guest progress, so no API is required. It skips one game to prove that a skip writes no play event.
 *
 * Usage: node apps/client/scripts/verify-minigames.mjs [url=http://localhost:8799]
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright-core";

import { analyticsNoise, frameworkNoise } from "./analytics.mjs";
import { arrive } from "./arrive.mjs";

const url = process.argv[2] ?? "http://localhost:8799";
const out = fileURLToPath(new URL("../verify-output/", import.meta.url));
mkdirSync(out, { recursive: true });
const output = (name) => join(out, name);

const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
// The client Worker may run without the local API/presence servers; those connection errors are not this check.
const offline = (text) => /ERR_CONNECTION_REFUSED|WebSocket connection to .* failed|Failed to load resource/.test(text);
page.on("pageerror", (e) => { if (!offline(e.message)) errors.push(e.message); });
page.on("console", (m) => m.type() === "error" && !offline(m.text()) && !analyticsNoise(m.text()) && !frameworkNoise(m.text()) && errors.push(m.text()));

const openCatalogue = async () => {
  await page.getByRole("button", { name: "Jogar", exact: true }).first().click();
  const dialog = page.getByRole("dialog", { name: "Minijogos da Vila" });
  await dialog.waitFor({ timeout: 10000 });
  return dialog;
};
const closePanel = async () => {
  if (await page.getByRole("dialog").count()) await page.keyboard.press("Escape");
  await page.waitForTimeout(150);
};

await page.goto(url, { waitUntil: "load" });
await page.waitForSelector("canvas", { timeout: 30000 });
await arrive(page, errors, "arrival");
await page.waitForTimeout(800);

const dialog = await openCatalogue();
const cards = dialog.locator(".game-grid .game-tile");
if ((await cards.count()) !== 18) errors.push(`catalogue: expected 18 cards, got ${await cards.count()}`);
if ((await dialog.locator(".game-jump button").count()) !== 6) errors.push("catalogue: the category jump is missing its six groups");
for (const title of ["Jogo da Memória", "Sino Afinado", "Lanternas da Praça", "Balança da Feira", "Mosaico do Coreto", "Grade do Campanário", "Torres do Campanário", "Pintura por Números"]) {
  if (!(await dialog.textContent())?.includes(title)) errors.push(`catalogue: missing ${title}`);
}
for (const place of ["Oficina de Brinquedos", "Posto do Trenó", "Praça das Luzes", "Feira da Praça", "Campanário da Praça", "Ateliê de Enfeites"]) {
  if (!(await dialog.textContent())?.includes(place)) errors.push(`catalogue: missing place ${place}`);
}
if (!(await dialog.locator('[data-game-id="lanternas-da-praca"]').count())) errors.push("catalogue: card data-game-id missing");
await page.screenshot({ path: output("minigames-1-catalogo.png") });
await dialog.locator('.game-jump button[data-category="enigmas"]').click();
if (await page.evaluate(() => document.activeElement?.id) !== "game-group-enigmas") errors.push("catalogue: the category jump did not focus the enigmas group");
await page.evaluate(() => { const body = document.querySelector(".panel__body"); if (body) body.scrollTop = 0; });
await closePanel();

const sites = await page.evaluate(() => window.__vila.extra.minigameSites());
if (sites.length !== 18) errors.push(`anchors: expected 18, got ${sites.length}`);
for (const site of sites) {
  await page.evaluate(([x, z]) => window.__vila.extra.teleport(x, z), [site.x, site.z]);
  const settled = await page
    .waitForFunction((gameId) => window.__vila.extra.nearby()?.gameId === gameId, site.gameId, { timeout: 2500 })
    .then(() => true)
    .catch(() => false);
  if (!settled) {
    const near = await page.evaluate(() => window.__vila.extra.nearby());
    errors.push(`anchor ${site.gameId}: nearby is ${JSON.stringify(near)}`);
    continue;
  }
  const label = (await page.locator(".hud__action").textContent().catch(() => "")) ?? "";
  if (!label.includes("Jogar")) errors.push(`anchor ${site.gameId}: action is ${JSON.stringify(label)}`);
}

// First win: repeat the visible lantern sequence and read the summary. The board wins without a "Conferir".
const catalogue = await openCatalogue();
await catalogue.locator('[data-game-id="lanternas-da-praca"]').click();
let game = page.getByRole("dialog", { name: "Lanternas da Praça" });
await game.waitFor({ timeout: 10000 });
if (!(await game.locator("[data-sequence]").count())) await game.getByRole("button", { name: "Ver a sequência" }).click();
let sequence = await game.locator("[data-sequence] [data-lantern]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-lantern")));
for (const id of sequence) await game.locator(`.game-board--lanterns [data-lantern="${id}"]`).click();
await game.getByText("Muito bem!").waitFor({ timeout: 5000 }).catch(() => errors.push("lanterns: no win summary"));
if (!(await game.textContent())?.includes("+25 XP recebido.")) errors.push("lanterns: the first win did not show +25 XP");
const first = await page.evaluate(() => window.__vila.progress());
if (!first.completed["minigame-lanternas-da-praca"]) errors.push("lanterns: the play mission was not completed");
await page.screenshot({ path: output("minigames-2-vitoria.png") });

// Second win: no extra XP, and the summary says the first win is already registered.
const xpBefore = first.xp;
await game.getByRole("button", { name: "Jogar novamente" }).click();
await page.waitForTimeout(300);
if (!(await game.locator("[data-sequence]").count())) await game.getByRole("button", { name: "Ver a sequência" }).click();
sequence = await game.locator("[data-sequence] [data-lantern]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-lantern")));
for (const id of sequence.slice(0, 2)) await game.locator(`.game-board--lanterns [data-lantern="${id}"]`).click();
await page.evaluate(() => {
  const body = document.querySelector(".panel__body");
  const sequence = document.querySelector("[data-sequence]");
  if (body && sequence) body.scrollTop += sequence.getBoundingClientRect().top - body.getBoundingClientRect().top;
});
await page.waitForTimeout(120);
const lanternLayout = await page.evaluate(() => {
  const board = document.querySelector(".lantern-scene");
  const foot = document.querySelector(".panel__foot");
  return board && foot ? { boardBottom: board.getBoundingClientRect().bottom, footTop: foot.getBoundingClientRect().top } : null;
});
if (!lanternLayout || lanternLayout.boardBottom > lanternLayout.footTop + 1) errors.push("lanterns: the fixed footer covers the board");
await page.screenshot({ path: output("minigames-11-lanternas.png") });
await game.getByRole("button", { name: "Apagar última" }).click();
await game.getByRole("button", { name: "Apagar última" }).click();
for (const id of sequence) await game.locator(`.game-board--lanterns [data-lantern="${id}"]`).click();
await game.getByText("A primeira vitória já está registrada.").waitFor({ timeout: 5000 }).catch(() => errors.push("lanterns: no already-received summary"));
const second = await page.evaluate(() => window.__vila.progress());
if (second.xp !== xpBefore) errors.push(`lanterns: second win changed XP ${xpBefore} → ${second.xp}`);
await game.getByRole("button", { name: "Voltar à Vila" }).click();

// A skip writes no play event.
const skipCatalogue = await openCatalogue();
await skipCatalogue.locator('[data-game-id="grade-do-campanario"]').click();
const skipped = page.getByRole("dialog", { name: "Grade do Campanário" });
await skipped.waitFor({ timeout: 10000 });
for (let i = 0; i < 3; i++) await skipped.getByRole("button", { name: "Conferir" }).click();
await page.screenshot({ path: output("minigames-3-pulo.png") });
await skipped.getByRole("button", { name: "Pular minijogo" }).click();
await page.waitForTimeout(300);
const afterSkip = await page.evaluate(() => window.__vila.progress());
if (afterSkip.completed["minigame-grade-do-campanario"]) errors.push("skip: a skipped game completed its play mission");

// The illustrated boards, each with a real control in use rather than a decorative screenshot. Reduced motion
// also makes the software-rendered browser show the settled flip at once instead of a half-drawn transition.
await page.emulateMedia({ reducedMotion: "reduce" });
const memoryCatalogue = await openCatalogue();
await memoryCatalogue.locator('[data-game-id="jogo-da-memoria"]').click();
const memory = page.getByRole("dialog", { name: "Jogo da Memória" });
await memory.waitFor({ timeout: 10000 });
await memory.getByRole("button", { name: "Calma" }).click();
const memoryCards = memory.getByRole("grid").getByRole("button");
await memoryCards.nth(0).click();
await page.waitForTimeout(380);
await page.screenshot({ path: output("minigames-6-memoria.png") });
await memory.getByRole("button", { name: "Fechar" }).click();

const packingCatalogue = await openCatalogue();
await packingCatalogue.locator('[data-game-id="oficina-dos-presentes"]').click();
const packing = page.getByRole("dialog", { name: "Oficina dos Presentes" });
await packing.waitFor({ timeout: 10000 });
const packingLayout = await page.evaluate(() => {
  const board = document.querySelector(".game-board--packing");
  const cell = board?.querySelector(".packing-cell");
  if (!board || !cell) return null;
  return { width: board.getBoundingClientRect().width, cell: cell.getBoundingClientRect().width };
});
if (!packingLayout || packingLayout.width < 300 || packingLayout.cell < 44) {
  errors.push(`packing: the empty board is ${JSON.stringify(packingLayout)}`);
}
await packing.locator("[data-piece]").first().click();
await page.waitForTimeout(260);
await page.screenshot({ path: output("minigames-7-oficina.png") });
await packing.getByRole("button", { name: "Fechar" }).click();

const scaleCatalogue = await openCatalogue();
await scaleCatalogue.locator('[data-game-id="balanca-da-feira"]').click();
const scale = page.getByRole("dialog", { name: "Balança da Feira" });
await scale.waitFor({ timeout: 10000 });
await scale.locator('.game-tray [data-good]').first().click();
await scale.locator('[data-pan="left"]').click();
await page.waitForTimeout(260);
await page.screenshot({ path: output("minigames-8-balanca.png") });

// A wrong final answer closes the round: one weigh, then a known-normal portion.
await scale.locator('.game-tray [data-good]:not([disabled])').first().click();
await scale.locator('[data-pan="right"]').click();
await scale.locator("[data-weigh]").click();
const scaleResult = await scale.locator(".scale-readout").getAttribute("data-result");
if (!["left", "right", "equal"].includes(scaleResult ?? "")) errors.push(`scale: weigh result is ${JSON.stringify(scaleResult)}`);
const normalPan = scaleResult === "left" ? "right" : "left";
const normalGood = await scale.locator(`.scale-pan[data-side="${normalPan}"] [data-good]`).first().getAttribute("data-good");
if (!normalGood) {
  errors.push("scale: no portion in the pan after weighing");
} else {
  await scale.locator(`.scale-pan[data-side="${normalPan}"] [data-good="${normalGood}"]`).click();
  await scale.locator(`.game-tray [data-good="${normalGood}"]`).click();
  const xpBeforeAccuse = await page.evaluate(() => window.__vila.progress().xp);
  await scale.locator("[data-accuse]").click();
  await page.waitForTimeout(100);
  const scaleStatus = (await scale.locator(".scale-scene .game-status").textContent()) ?? "";
  if (!scaleStatus.includes("rodada terminou")) errors.push(`scale: wrong answer status is ${JSON.stringify(scaleStatus)}`);
  if (!(await scale.locator("[data-accuse]").isDisabled())) errors.push("scale: the round still accepts accusations after a wrong answer");
  if (await scale.locator(".game-summary").count()) errors.push("scale: a wrong answer showed a win summary");
  const xpAfterAccuse = await page.evaluate(() => window.__vila.progress().xp);
  if (xpAfterAccuse !== xpBeforeAccuse) errors.push(`scale: a wrong answer changed XP ${xpBeforeAccuse} → ${xpAfterAccuse}`);
}
await scale.getByRole("button", { name: "Fechar" }).click();

const mosaicCatalogue = await openCatalogue();
await mosaicCatalogue.locator('[data-game-id="mosaico-do-coreto"]').click();
const mosaic = page.getByRole("dialog", { name: "Mosaico do Coreto" });
await mosaic.waitFor({ timeout: 10000 });
await mosaic.locator(".mosaic-tile:not([disabled])").first().click();
await page.waitForTimeout(260);
await page.screenshot({ path: output("minigames-9-mosaico.png") });
await mosaic.getByRole("button", { name: "Fechar" }).click();

const gradeCatalogue = await openCatalogue();
await gradeCatalogue.locator('[data-game-id="grade-do-campanario"]').click();
const grade = page.getByRole("dialog", { name: "Grade do Campanário" });
await grade.waitFor({ timeout: 10000 });
await grade.locator("[data-cell]").first().focus();
await page.waitForTimeout(160);
await page.screenshot({ path: output("minigames-12-grade-foco.png") });
await grade.getByRole("button", { name: "Fechar" }).click();

const paintCatalogue = await openCatalogue();
await paintCatalogue.locator('[data-game-id="pintura-por-numeros"]').click();
const paint = page.getByRole("dialog", { name: "Pintura por Números" });
await paint.waitFor({ timeout: 10000 });
await paint.getByRole("button", { name: "Pintar" }).click();
await page.waitForTimeout(160);
await page.screenshot({ path: output("minigames-13-pintura.png") });
await paint.getByRole("button", { name: "Fechar" }).click();

const reducedCatalogue = await openCatalogue();
await reducedCatalogue.locator('[data-game-id="lanternas-da-praca"]').click();
const reduced = page.getByRole("dialog", { name: "Lanternas da Praça" });
await reduced.waitFor({ timeout: 10000 });
await reduced.getByRole("button", { name: "Ver a sequência" }).click();
await page.waitForTimeout(260);
await page.screenshot({ path: output("minigames-14-lanternas-reduzido.png") });
await reduced.getByRole("button", { name: "Fechar" }).click();

// Phone: one column, bottom sheet, no sideways scroll in the catalogue or in a game. Close the desktop page
// first so the software renderer has one canvas at a time.
await page.close();
const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
mobile.on("pageerror", (e) => { if (!offline(e.message)) errors.push(`mobile: ${e.message}`); });
mobile.on("console", (m) => m.type() === "error" && !offline(m.text()) && !analyticsNoise(m.text()) && !frameworkNoise(m.text()) && errors.push(`mobile: ${m.text()}`));
await mobile.goto(url, { waitUntil: "load" });
await mobile.waitForSelector("canvas", { timeout: 30000 });
await arrive(mobile, errors, "mobile");
await mobile.getByRole("button", { name: "Jogar", exact: true }).first().click();
const mobileCatalogue = mobile.getByRole("dialog", { name: "Minijogos da Vila" });
await mobileCatalogue.waitFor({ timeout: 10000 });
if ((await mobileCatalogue.locator(".game-tile").count()) !== 18) errors.push("mobile catalogue: expected 18 tiles");
if ((await mobile.evaluate(() => document.documentElement.scrollWidth)) > 390) errors.push("mobile catalogue: the page scrolls sideways");
await mobile.screenshot({ path: output("minigames-4-catalogo-mobile.png") });
await mobileCatalogue.locator('[data-game-id="lanternas-da-praca"]').click();
const mobileGame = mobile.getByRole("dialog", { name: "Lanternas da Praça" });
await mobileGame.waitFor({ timeout: 10000 });
if ((await mobile.evaluate(() => document.documentElement.scrollWidth)) > 390) errors.push("mobile game: the page scrolls sideways");
await mobileGame.locator(".lantern-scene").evaluate((el) => el.scrollIntoView({ block: "center" }));
await mobile.waitForTimeout(120);
const boardLayout = await mobile.evaluate(() => {
  const board = document.querySelector(".lantern-scene");
  const foot = document.querySelector(".panel__foot");
  if (!board || !foot) return null;
  return { boardBottom: board.getBoundingClientRect().bottom, footTop: foot.getBoundingClientRect().top };
});
if (!boardLayout || boardLayout.boardBottom > boardLayout.footTop + 1) errors.push("mobile game: the fixed footer covers the board");
await mobile.screenshot({ path: output("minigames-5-jogo-mobile.png") });
await mobileGame.getByRole("button", { name: "Fechar" }).click();
await mobile.getByRole("button", { name: "Jogar", exact: true }).first().click();
const mobilePaintCatalogue = mobile.getByRole("dialog", { name: "Minijogos da Vila" });
await mobilePaintCatalogue.waitFor({ timeout: 10000 });
await mobilePaintCatalogue.locator('[data-game-id="pintura-por-numeros"]').click();
const mobilePaint = mobile.getByRole("dialog", { name: "Pintura por Números" });
await mobilePaint.waitFor({ timeout: 10000 });
await mobilePaint.getByRole("button", { name: "Desafio", exact: true }).click();
await mobilePaint.locator(".nonogram-scene").evaluate((el) => el.scrollIntoView({ block: "center" }));
await mobile.waitForTimeout(140);
if ((await mobile.evaluate(() => document.documentElement.scrollWidth)) > 390) errors.push("mobile nonogram: the page scrolls sideways");
const paintLayout = await mobile.evaluate(() => {
  const board = document.querySelector(".nonogram-board");
  const foot = document.querySelector(".panel__foot");
  if (!board || !foot) return null;
  return { boardBottom: board.getBoundingClientRect().bottom, footTop: foot.getBoundingClientRect().top };
});
if (!paintLayout || paintLayout.boardBottom > paintLayout.footTop + 1) errors.push("mobile nonogram: the fixed footer covers the board");
const rowHint = await mobile.evaluate(() => {
  const hint = document.querySelector(".nonogram-row-hint");
  const cell = document.querySelector("[data-cell]");
  if (!hint || !cell) return null;
  return { display: getComputedStyle(hint).display, text: hint.textContent?.trim() ?? "", mark: cell.getAttribute("data-mark") };
});
if (!rowHint || rowHint.display === "none" || !/Linha 1/.test(rowHint.text)) {
  errors.push(`mobile nonogram: row clue is not readable ${JSON.stringify(rowHint)}`);
}
if (rowHint?.mark !== "empty") errors.push(`mobile nonogram: reading a clue painted a cell (${rowHint?.mark})`);
await mobilePaint.getByRole("button", { name: "Próxima linha" }).click();
const nextRowHint = await mobile.evaluate(() => {
  const hint = document.querySelector(".nonogram-row-hint");
  const cell = document.querySelector("[data-cell]");
  if (!hint || !cell) return null;
  return { text: hint.textContent?.trim() ?? "", mark: cell.getAttribute("data-mark") };
});
if (!nextRowHint?.text.includes("Linha 2")) errors.push(`mobile nonogram: selecting a row did not move the clue (${JSON.stringify(nextRowHint)})`);
if (nextRowHint?.mark !== "empty") errors.push("mobile nonogram: selecting a row painted a cell");
await mobile.screenshot({ path: output("minigames-10-pintura-mobile.png") });
await mobilePaint.getByRole("button", { name: "Fechar" }).click();

// The workshop board must keep its cells at phone width, including an empty round.
await mobile.getByRole("button", { name: "Jogar", exact: true }).first().click();
const mobilePackingCatalogue = mobile.getByRole("dialog", { name: "Minijogos da Vila" });
await mobilePackingCatalogue.waitFor({ timeout: 10000 });
await mobilePackingCatalogue.locator('[data-game-id="oficina-dos-presentes"]').click();
const mobilePacking = mobile.getByRole("dialog", { name: "Oficina dos Presentes" });
await mobilePacking.waitFor({ timeout: 10000 });
const mobilePackingSize = () => mobile.evaluate(() => {
  const board = document.querySelector(".game-board--packing");
  const cell = board?.querySelector(".packing-cell");
  if (!board || !cell) return null;
  return { width: board.getBoundingClientRect().width, cell: cell.getBoundingClientRect().width };
});
const emptyPacking = await mobilePackingSize();
if (!emptyPacking || emptyPacking.width < 300 || emptyPacking.cell < 44) {
  errors.push(`mobile packing: the empty board is ${JSON.stringify(emptyPacking)}`);
}
if ((await mobile.evaluate(() => document.documentElement.scrollWidth)) > 390) errors.push("mobile packing: the page scrolls sideways");
await mobilePacking.getByRole("button", { name: "Tentar outra vez" }).click();
await mobile.waitForTimeout(100);
const freshPacking = await mobilePackingSize();
if (!freshPacking || freshPacking.width < 300 || freshPacking.cell < 44) {
  errors.push(`mobile packing: the fresh round is ${JSON.stringify(freshPacking)}`);
}
await mobilePacking.getByRole("button", { name: "Fechar" }).click();

await browser.close();
if (errors.length) {
  for (const error of errors) console.error(`error: ${error}`);
  process.exit(1);
}
console.log("minijogos: 18 jogos, 18 âncoras, primeira vitória +25 XP, resumo repetido, pulo sem XP, tabuleiros dimensionados, pistas no celular e balança encerrada no erro — ok");
