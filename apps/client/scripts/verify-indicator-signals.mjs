// Exercises the actual panels with a disposable browser profile and in-memory test observations.
// No account, remote API, analytics, or persistent telemetry is used.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const server = await createServer({ root, mode: "workers", logLevel: "error", server: { host: "127.0.0.1", port: 0, hmr: false } });
let browser;
try {
  await server.listen();
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    env: { ...process.env, TMPDIR: "/tmp" },
  });
  const context = await browser.newContext({serviceWorkers: "block"});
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
  assert.equal(games.length, 14);
  const launchGame = async game => {
    await catalog();
    await page.locator(`[data-game-id="${game.id}"]`).click();
    await page.getByRole("dialog", {name: game.title}).waitFor();
  };
  // Any subset of the portions whose weights add up to half the tray. The puzzle itself has no stored answer.
  const half = (goods, target) => {
    const sums = new Map([[0, []]]);
    for (const good of goods) {
      for (const [sum, ids] of [...sums]) {
        const next = sum + good.weight;
        if (next <= target && !sums.has(next)) sums.set(next, [...ids, good.id]);
      }
    }
    return new Set(sums.get(target) ?? []);
  };
  const solve = async puzzle => {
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
      case "craft": {
        const used = new Set();
        for (const slot of puzzle.slots) {
          const tile = puzzle.tiles.find(t => t.art?.kind === "tile" && t.art.shape === slot.solution && !used.has(t.id));
          used.add(tile.id);
          await page.locator(`[data-tile="${tile.id}"]`).click();
          await page.locator(`[data-slot="${slot.id}"]`).click();
        }
        break;
      }
      case "deduce":
        for (const [letterId, recipientId] of Object.entries(puzzle.solution)) {
          await page.locator(`[data-letter="${letterId}"]`).click();
          await page.locator(`[data-recipient="${recipientId}"]`).click();
        }
        break;
      case "recall":
        await button("Ver a sequência").click();
        for (const id of puzzle.sequence) await page.locator(`.game-board--lanterns [data-lantern="${id}"]`).click();
        break;
      case "balance": {
        const left = half(puzzle.goods, puzzle.target);
        for (const good of puzzle.goods) {
          await page.locator(`[data-good="${good.id}"]`).click();
          await page.locator(`[data-pan="${left.has(good.id) ? "left" : "right"}"]`).click();
        }
        break;
      }
      case "mosaic":
        for (const id of puzzle.solution) await page.locator(`[data-cell="${id}"]`).click();
        break;
    }
    await button("Conferir").click();
    await page.getByText("Muito bem!", {exact: true}).waitFor();
    await button("Voltar à Vila").click();
    await page.getByRole("dialog").waitFor({state: "detached"});
  };
  for (const game of games) {
    await launchGame(game);
    await button("Voltar aos minijogos").click();
    await launchGame(game);
    await solve(game.puzzle);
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
