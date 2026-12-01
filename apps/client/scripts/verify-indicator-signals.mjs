// Exercises the actual panels with a disposable browser profile and in-memory test observations.
// No account, remote API, analytics, or persistent telemetry is used.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const out = fileURLToPath(new URL("../verify-output/", import.meta.url));
mkdirSync(out, { recursive: true });
const server = await createServer({ root, mode: "workers", logLevel: "error", server: { host: "127.0.0.1", port: 0, hmr: false } });
let browser;
try {
  await server.listen();
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    env: { ...process.env, TMPDIR: "/tmp" },
  });
  const context = await browser.newContext({serviceWorkers: "block", viewport: {width: 1440, height: 900}});
  await context.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await context.routeWebSocket("**/*", socket => socket.close());
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => {
    errors.push(error.message);
    console.error(error);
  });
  await page.goto(origin + "/scripts/fixtures/indicator-signals.html");
  const button = name => page.getByRole("button", {name, exact: true});
  const signals = () => page.evaluate(() => window.signalsProbe.calls);
  const catalog = () => page.evaluate(() => window.signalsProbe.catalog());
  const close = () => button("Fechar").click();
  await page.waitForFunction(() => Boolean(window.signalsProbe));

  await page.evaluate(() => window.signalsProbe.presence("online", 1));
  await page.getByRole("status", {name: "2 conexões nesta praça agora"}).waitFor();
  await page.evaluate(() => window.signalsProbe.presence("offline", 0));
  await page.getByRole("status", {name: /conex.* nesta praça/}).waitFor({state: "detached"});

  const games = await page.evaluate(() => window.signalsProbe.games);
  assert.equal(games.length, 17);
  const launchGame = async game => {
    await catalog();
    await page.locator(`[data-game-id="${game.id}"]`).click();
    await page.getByRole("dialog", {name: game.title}).waitFor();
  };
  const solve = async (puzzle, shots = {}) => {
    switch (puzzle.kind) {
      case "order":
        for (const id of puzzle.solution) {
          const token = puzzle.tokens.find(t => t.id === id);
          await button(token.label).click();
        }
        break;
      case "match":
        for (const {id, label} of puzzle.left) {
          await button(label).click();
          const right = puzzle.right.find(t => t.id === puzzle.solution[id]);
          await button(right.label).click();
        }
        break;
      case "deduce":
        for (const [letterId, recipientId] of Object.entries(puzzle.solution)) {
          await page.locator(`[data-letter="${letterId}"]`).click();
          await page.locator(`[data-recipient="${recipientId}"]`).click();
        }
        break;
      case "mosaic":
        for (const id of puzzle.solution) await page.locator(`[data-cell="${id}"]`).click();
        break;
      case "sudoku":
      case "skyscrapers": {
        for (let index = 0; index < puzzle.givens.length; index++) {
          if (puzzle.givens[index]) continue;
          await page.locator(`[data-cell="${index}"]`).click();
          await page.locator(`[data-number="${puzzle.solution[index]}"]`).click();
        }
        break;
      }
      case "nonogram":
        for (const cell of puzzle.solution) await page.locator(`.nonogram-board [data-cell="${cell}"]`).click();
        break;
      case "packing":
        for (const [pieceId, placement] of Object.entries(puzzle.solution)) {
          await page.locator(`[data-piece="${pieceId}"]`).click();
          for (let turn = 0; turn < placement.rotation; turn++) await page.locator("[data-rotate]").click();
          await page.locator(`.game-board--packing [data-cell="${placement.row * puzzle.size + placement.col}"]`).click();
        }
        break;
      case "recall":
        if (!(await page.locator("[data-sequence]").count())) await button("Ver a sequência").click();
        for (const id of puzzle.sequence) {
          await page.locator(`.game-board--lanterns [data-lantern="${id}"]`).click();
        }
        break;
      case "scale": {
        const other = puzzle.goods.find((good) => good.id !== puzzle.oddId).id;
        await page.locator(`.game-tray [data-good="${puzzle.oddId}"]`).click();
        await page.locator('[data-pan="left"]').click();
        await page.locator(`.game-tray [data-good="${other}"]`).click();
        await page.locator('[data-pan="right"]').click();
        await page.locator("[data-weigh]").click();
        await page.locator(`.scale-pan[data-side="left"] [data-good="${puzzle.oddId}"]`).click();
        await page.locator(`.game-tray [data-good="${puzzle.oddId}"]`).click();
        await page.locator("[data-accuse]").click();
        break;
      }
    }
    const summary = page.getByText("Muito bem!", { exact: true });
    if (!(await summary.isVisible().catch(() => false))) {
      const check = button("Conferir");
      if (await check.count()) await check.click();
    }
    await summary.waitFor();
    if (shots.after) await page.screenshot({path: shots.after});
    await button("Voltar à Vila").click();
    await page.getByRole("dialog").waitFor({state: "detached"});
  };
  for (const game of games) {
    await launchGame(game);
    await button("Voltar aos minijogos").click();
    await launchGame(game);
    const shots = game.id === "grade-do-campanario"
      ? {before: join(out, "minigames-16-grade-antes.png"), after: join(out, "minigames-17-grade-vitoria.png")}
      : game.id === "oficina-dos-presentes"
        ? {after: join(out, "minigames-18-oficina-vitoria.png")}
        : {};
    if (shots.before) await page.screenshot({path: shots.before});
    await solve(game.puzzle, shots);
  }
  const free = await signals();
  const playMission = (id) => id === "play-memory" || id.startsWith("minigame-");
  const freeQuest = free.filter(([missionId]) => !playMission(missionId));
  assert.ok(freeQuest.length === 0, `free story games emitted a quest event on return or completion: ${JSON.stringify(freeQuest)}`);
  assert.equal(free.filter(([, eventId]) => eventId === "win").length, games.length);
  await page.evaluate(() => window.signalsProbe.mission());
  await solve(games.find(g => g.id === "treno-na-neve").puzzle);
  assert.deepEqual((await signals()).filter(([missionId]) => !playMission(missionId)), [["b05-r1-07", "play-treno-na-neve"]]);

  await page.evaluate(() => window.signalsProbe.mission());
  for (let attempt = 0; attempt < 3; attempt++) await button("Conferir").click();
  await button("Pular minijogo").click();
  await page.getByRole("dialog").waitFor({state: "detached"});
  assert.deepEqual((await signals()).filter(([missionId]) => !playMission(missionId)), Array(2).fill(["b05-r1-07", "play-treno-na-neve"]));

  for (const occupant of ["A", "A", "B"]) {
    await page.evaluate(id => window.signalsProbe.house(id), occupant);
    await button("Jogar gratuitamente").click();
    await page.getByRole("dialog", {name: "Jogo da Memória"}).waitFor();
    await close();
  }
  const visits = (await signals()).filter(([kind]) => kind === "causes-visit-lot");
  assert.deepEqual(visits, Array(3).fill(["causes-visit-lot", "plaza-01"]));
  assert.deepEqual(await page.evaluate(() => window.signalsProbe.seen().filter(k => k.startsWith("causes-visit-lot:"))), ["causes-visit-lot:plaza-01"]);
  assert.ok(!(await signals()).some(([kind]) => kind === "play-memory"));

  await catalog();
  await page.locator(".game-tile").filter({hasText: "Jogo da Memória"}).first().click();
  await button("Calma").click();
  const cards = page.getByRole("grid").getByRole("button");
  const bySymbol = new Map();
  for (let i = 0; i < 8; i += 2) {
    for (const j of [i, i + 1]) {
      await cards.nth(j).click();
      const symbol = await cards.nth(j).getAttribute("aria-label");
      assert.notEqual(symbol, "Carta virada");
      bySymbol.set(symbol, [...(bySymbol.get(symbol) || []), j]);
    }
    await page.waitForFunction(() => !document.querySelector(".card--up:not(.card--ok)"));
  }
  for (const indexes of bySymbol.values()) {
    assert.equal(indexes.length, 2);
    if ((await cards.nth(indexes[0]).getAttribute("class")).includes("card--ok")) continue;
    for (const index of indexes) await cards.nth(index).click();
    await page.waitForFunction(() => !document.querySelector(".card--up:not(.card--ok)"));
  }
  await page.getByText(/Jogo da Memória concluído/).waitFor();
  assert.deepEqual((await signals()).filter(([kind]) => kind === "play-memory"), [["play-memory", "win"], ["play-memory", "win-calma"]]);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({freeStoryGames: games.length, freeStoryWins: games.length, freeStoryQuestCalls: freeQuest.length,
    questWinAndSkipSignals: (await signals()).filter(([missionId]) => missionId.startsWith("b05-")).slice(-2),
    houseOpens: 3, distinctLotProgressKeys: 1, memoryAbandons: 3, memoryWins: 1,
    onlineHudConnections: 2, offlineHudCountVisible: false}));
} finally {
  await browser?.close();
  await server.close();
}
