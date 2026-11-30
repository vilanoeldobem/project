/**
 * verify-minigames.mjs — the fifteen-game catalogue, the village anchors, the first-win XP and the summary,
 * in a real Chrome. It needs the client Worker (`pnpm --filter @vila/client dev:worker`, :8799); play XP is
 * guest progress, so no API is required. It skips one game to prove that a skip writes no play event.
 *
 * Usage: node apps/client/scripts/verify-minigames.mjs [url=http://localhost:8799]
 */
import { mkdirSync } from "node:fs";

import { chromium } from "playwright-core";

import { analyticsNoise, frameworkNoise } from "./analytics.mjs";
import { arrive } from "./arrive.mjs";

const url = process.argv[2] ?? "http://localhost:8799";
const out = new URL("../verify-output/", import.meta.url).pathname;
mkdirSync(out, { recursive: true });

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
if ((await cards.count()) !== 15) errors.push(`catalogue: expected 15 cards, got ${await cards.count()}`);
for (const title of ["Jogo da Memória", "Sino Afinado", "Lanternas da Praça", "Balança da Feira", "Mosaico do Coreto"]) {
  if (!(await dialog.textContent())?.includes(title)) errors.push(`catalogue: missing ${title}`);
}
for (const place of ["Oficina de Brinquedos", "Posto do Trenó", "Praça das Luzes", "Feira da Praça"]) {
  if (!(await dialog.textContent())?.includes(place)) errors.push(`catalogue: missing place ${place}`);
}
if (!(await dialog.locator('[data-game-id="lanternas-da-praca"]').count())) errors.push("catalogue: card data-game-id missing");
await page.screenshot({ path: `${out}minigames-1-catalogo.png` });
await closePanel();

const sites = await page.evaluate(() => window.__vila.extra.minigameSites());
if (sites.length !== 15) errors.push(`anchors: expected 15, got ${sites.length}`);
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

// First win: repeat the visible lantern sequence and read the summary.
const catalogue = await openCatalogue();
await catalogue.locator('[data-game-id="lanternas-da-praca"]').getByRole("button", { name: "Jogar" }).click();
let game = page.getByRole("dialog", { name: "Lanternas da Praça" });
await game.waitFor({ timeout: 10000 });
if (!(await game.locator("[data-sequence]").count())) await game.getByRole("button", { name: "Ver a sequência" }).click();
let sequence = await game.locator("[data-sequence] [data-lantern]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-lantern")));
for (const id of sequence) await game.locator(`.game-board--lanterns [data-lantern="${id}"]`).click();
await game.getByRole("button", { name: "Conferir" }).click();
await game.getByText("Muito bem!").waitFor({ timeout: 5000 }).catch(() => errors.push("lanterns: no win summary"));
if (!(await game.textContent())?.includes("+25 XP recebido.")) errors.push("lanterns: the first win did not show +25 XP");
const first = await page.evaluate(() => window.__vila.progress());
if (!first.completed["minigame-lanternas-da-praca"]) errors.push("lanterns: the play mission was not completed");
await page.screenshot({ path: `${out}minigames-2-vitoria.png` });

// Second win: no extra XP, and the summary says the first win is already registered.
const xpBefore = first.xp;
await game.getByRole("button", { name: "Jogar novamente" }).click();
await page.waitForTimeout(300);
if (!(await game.locator("[data-sequence]").count())) await game.getByRole("button", { name: "Ver a sequência" }).click();
sequence = await game.locator("[data-sequence] [data-lantern]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-lantern")));
for (const id of sequence) await game.locator(`.game-board--lanterns [data-lantern="${id}"]`).click();
await game.getByRole("button", { name: "Conferir" }).click();
await game.getByText("A primeira vitória já está registrada.").waitFor({ timeout: 5000 }).catch(() => errors.push("lanterns: no already-received summary"));
const second = await page.evaluate(() => window.__vila.progress());
if (second.xp !== xpBefore) errors.push(`lanterns: second win changed XP ${xpBefore} → ${second.xp}`);
await game.getByRole("button", { name: "Voltar à Vila" }).click();

// A skip writes no play event.
const skipCatalogue = await openCatalogue();
await skipCatalogue.locator('[data-game-id="oficina-dos-presentes"]').getByRole("button", { name: "Jogar" }).click();
const skipped = page.getByRole("dialog", { name: "Oficina dos Presentes" });
await skipped.waitFor({ timeout: 10000 });
for (let i = 0; i < 3; i++) await skipped.getByRole("button", { name: "Conferir" }).click();
await page.screenshot({ path: `${out}minigames-3-pulo.png` });
await skipped.getByRole("button", { name: "Pular minijogo" }).click();
await page.waitForTimeout(300);
const afterSkip = await page.evaluate(() => window.__vila.progress());
if (afterSkip.completed["minigame-oficina-dos-presentes"]) errors.push("skip: a skipped game completed its play mission");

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
if ((await mobileCatalogue.locator(".game-tile").count()) !== 15) errors.push("mobile catalogue: expected 15 tiles");
if ((await mobile.evaluate(() => document.documentElement.scrollWidth)) > 390) errors.push("mobile catalogue: the page scrolls sideways");
await mobile.screenshot({ path: `${out}minigames-4-catalogo-mobile.png` });
await mobileCatalogue.locator('[data-game-id="lanternas-da-praca"]').getByRole("button", { name: "Jogar" }).click();
const mobileGame = mobile.getByRole("dialog", { name: "Lanternas da Praça" });
await mobileGame.waitFor({ timeout: 10000 });
if ((await mobile.evaluate(() => document.documentElement.scrollWidth)) > 390) errors.push("mobile game: the page scrolls sideways");
await mobile.screenshot({ path: `${out}minigames-5-jogo-mobile.png` });

await browser.close();
if (errors.length) {
  for (const error of errors) console.error(`error: ${error}`);
  process.exit(1);
}
console.log("minijogos: 15 jogos, 15 âncoras, primeira vitória +25 XP, resumo repetido e pulo sem XP — ok");
