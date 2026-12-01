import { beforeEach, describe, expect, it, vi } from "vitest";

import { levelOf, MISSIONS, type Progress } from "@vila/shared/game/progress";
import { STORY_CATALOG } from "@vila/shared/game/quests-v2/catalog";
import type { StoryCatalog, StoryQuest } from "@vila/shared/game/quests-v2/types";
import { createD1 } from "../test/d1.mjs";
import { handleApi, type Env } from "./api";
import { sha256Hex } from "./crypto";
import { knownEventsFor, planProgress } from "./progress";

type Event = { missionId: string; eventId: string };
const ORIGIN = "https://play.example";
const quest = (eventId: string, missionId = "harness-bells"): Event => ({ missionId, eventId });
const mission = (missionId = "play-memory", eventId = "win"): Event => ({ missionId, eventId });
let db: ReturnType<typeof createD1>;
let env: Env;

const post = (events: Event[], token = "owner-one", accountId = "owner") => handleApi(new Request("https://api.example/progress/events", {
  method: "POST", headers: { Origin: ORIGIN, Cookie: `__Host-vila_session=${token}`, "Content-Type": "application/json" },
  body: JSON.stringify({ accountId, events }),
}), env);
const get = (token = "owner-one") => handleApi(new Request("https://api.example/progress", {
  headers: { Origin: ORIGIN, Cookie: `__Host-vila_session=${token}` },
}), env);
const progress = async (token?: string) => (await (await get(token)).json() as { progress: Progress }).progress;

/** Hold one request before its transaction, while another session commits against the same snapshot. */
function pauseNextBatch() {
  const original = db.batch.bind(db);
  let enter!: () => void, release!: () => void, paused = false;
  const entered = new Promise<void>((resolve) => { enter = resolve; });
  const held = new Promise<void>((resolve) => { release = resolve; });
  db.batch = async (statements) => {
    if (!paused) { paused = true; enter(); await held; }
    return original(statements);
  };
  return { entered, release };
}

beforeEach(async () => {
  db = createD1();
  env = { DB: db, ALLOWED_ORIGINS: ORIGIN, ACCOUNTS_ENABLED: "true" };
  for (const id of ["owner", "other"]) {
    await db.prepare("INSERT INTO users(id,name,nickname,nickname_key,city,email,verified_at) VALUES(?,?,?,?,?,?,?)")
      .bind(id, id, id, id, "Recife", `${id}@example.invalid`, "2026-01-01").run();
  }
  for (const [token, owner] of [["owner-one", "owner"], ["owner-two", "owner"], ["other", "other"]])
    await db.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)")
      .bind(await sha256Hex(token), owner, "2099-01-01").run();
});

describe("saved progress across sessions", () => {
  it("recovers missions, XP and level through a different session and idempotent resend", async () => {
    const chain = [quest("accept"), quest("bell-pine-north"), quest("bell-pine-east"), quest("turn-in"),
      quest("accept", "route-memory-game"), quest("memory-win", "route-memory-game"), quest("turn-in", "route-memory-game"),
      quest("accept", "charm-for-the-flight"), quest("turn-in", "charm-for-the-flight")];
    expect((await post(chain)).status).toBe(200);
    const saved = await progress("owner-two");
    expect(saved.xp).toBe(100); expect(levelOf(saved.xp)).toBe(2);
    expect(saved.completed["charm-for-the-flight"]).toBe(true);
    expect((await post(chain, "owner-two")).status).toBe(200);
    expect(await progress()).toEqual(saved);
    expect(db.sql("SELECT * FROM progress_events WHERE user_id='owner'")).toHaveLength(chain.length);
  });

  it("returns authoritative progress while omitting an inapplicable quest event", async () => {
    const early = await post([quest("bell-pine-north")]);
    expect(early.status).toBe(200);
    expect(early.headers.get("Cache-Control")).toBe("no-store");
    expect((await progress()).seen).toEqual({});
    expect((await post([quest("accept")])).status).toBe(200);
    expect((await post([quest("bell-pine-north")])).status).toBe(200);
    expect((await progress()).counters["harness-bells"]).toBe(1);
  });

  it("commits valid events in a mixed batch and safely handles an explicit resend", async () => {
    const events = [quest("bell-pine-north"), quest("accept"), mission()];
    expect((await post(events)).status).toBe(200);
    expect((await progress()).seen).toEqual({ "harness-bells:accept": true, "play-memory:win": true });
    expect((await post(events)).status).toBe(200);
    const saved = await progress();
    expect(saved.counters["harness-bells"]).toBe(1); expect(saved.xp).toBe(40);
    expect(db.sql("SELECT * FROM progress_events")).toHaveLength(3);
  });

  it("acknowledges harmless earlier no-ops after the same batch completes their quest", async () => {
    expect((await post([quest("turn-in"), quest("accept"), quest("bell-pine-north"), quest("bell-pine-east"), quest("turn-in")])).status).toBe(200);
    expect((await progress()).xp).toBe(20);
    expect((await post([quest("accept"), quest("bell-pine-north"), quest("turn-in")])).status).toBe(200);
    expect((await progress()).xp).toBe(20);
  });

  it("keeps another account and a stale account assertion isolated", async () => {
    expect((await post([mission()])).status).toBe(200);
    expect((await progress("other")).xp).toBe(0);
    expect((await post([mission()], "other", "owner")).status).toBe(409);
    expect((await progress("other")).xp).toBe(0);
    expect((await get("missing")).status).toBe(401);
  });

  it("counts only new unique stored events at the account limit", async () => {
    for (let i = 0; i < 4999; i++)
      db.sql("INSERT INTO progress_events(user_id,mission_id,event_id) VALUES('owner','legacy',?)", `old-${i}`);
    expect((await post([mission(), mission(), mission()])).status).toBe(200);
    expect(db.sql("SELECT COUNT(*) AS n FROM progress_events WHERE user_id='owner'")[0].n).toBe(5000);
    expect((await post([mission()])).status).toBe(200);
    expect((await post([mission("causes-global-donation", "panel")])).status).toBe(429);
    expect(db.sql("SELECT COUNT(*) AS n FROM progress_events WHERE user_id='owner'")[0].n).toBe(5000);
  });

  it("never moves a delayed duplicate accept after an objective saved by another session", async () => {
    const gate = pauseNextBatch();
    const delayed = post([quest("accept")]);
    await gate.entered;
    try {
      expect((await post([quest("accept")], "owner-two")).status).toBe(200);
      expect((await post([quest("bell-pine-north")], "owner-two")).status).toBe(200);
    } finally { gate.release(); }
    expect((await delayed).status).toBe(200);
    const saved = await progress();
    expect(saved.seen["harness-bells:accept"]).toBe(true);
    expect(saved.seen["harness-bells:bell-pine-north"]).toBe(true);
    expect(saved.counters["harness-bells"]).toBe(1);
    expect(db.sql("SELECT event_id FROM progress_events ORDER BY created_at,rowid").map((r) => r.event_id)).toEqual(["accept", "bell-pine-north"]);
  });

  it("persists two accepts of different chains written concurrently", async () => {
    const gate = pauseNextBatch();
    const delayed = post([quest("accept")]);
    await gate.entered;
    try { expect((await post([quest("accept", "lake-lanterns")], "owner-two")).status).toBe(200); }
    finally { gate.release(); }
    expect((await delayed).status).toBe(200);
    expect(db.sql("SELECT mission_id FROM progress_events ORDER BY mission_id")).toEqual([
      { mission_id: "harness-bells" },
      { mission_id: "lake-lanterns" },
    ]);
    expect((await progress()).seen).toEqual({ "harness-bells:accept": true, "lake-lanterns:accept": true });
  });

  it("revalidates simultaneous distinct objectives and awards completion XP only once", async () => {
    await post([quest("accept")]);
    const gate = pauseNextBatch();
    const delayed = post([quest("bell-pine-north")]);
    await gate.entered;
    try { expect((await post([quest("bell-pine-east")], "owner-two")).status).toBe(200); }
    finally { gate.release(); }
    expect((await delayed).status).toBe(200);
    expect((await progress()).counters["harness-bells"]).toBe(2);
    expect((await post([quest("turn-in")])).status).toBe(200);
    expect((await post([quest("turn-in")], "owner-two")).status).toBe(200);
    expect((await progress()).xp).toBe(20);
  });

  it("appends after accepted progress even when its timestamp is ahead of the current clock", async () => {
    await post([quest("accept")]);
    db.sql("UPDATE progress_events SET created_at='2090-01-01T00:00:00.000Z'");
    expect((await post([quest("bell-pine-north")])).status).toBe(200);
    expect((await progress()).counters["harness-bells"]).toBe(1);
  });

  it("enforces the account cap after a competing request consumes the last slot", async () => {
    for (let i = 0; i < 4999; i++)
      db.sql("INSERT INTO progress_events(user_id,mission_id,event_id) VALUES('owner','legacy',?)", `old-${i}`);
    const gate = pauseNextBatch();
    const delayed = post([mission()]);
    await gate.entered;
    try { expect((await post([mission("causes-global-donation", "panel")], "owner-two")).status).toBe(200); }
    finally { gate.release(); }
    expect((await delayed).status).toBe(429);
    expect(db.sql("SELECT COUNT(*) AS n FROM progress_events WHERE user_id='owner'")[0].n).toBe(5000);
  });

  it("bounds contention retries without acknowledging or writing the losing request", async () => {
    const original = db.batch.bind(db); let attempts = 0;
    db.batch = async (statements) => {
      attempts++;
      db.sql("UPDATE progress_writes SET revision=revision+1 WHERE user_id='owner'");
      return original(statements);
    };
    // Each retry waits a short random time first (20–39 ms, then 40–59 ms), so competing writers do not spin.
    const waits: number[] = [];
    const timer = vi.spyOn(globalThis, "setTimeout").mockImplementation(((run: () => void, ms = 0) => {
      waits.push(ms); queueMicrotask(run); return 0;
    }) as unknown as typeof setTimeout);
    const conflict = await post([mission()]).finally(() => timer.mockRestore());
    expect(conflict.status).toBe(409); expect(await conflict.json()).toEqual({ error: "progress_conflict" });
    expect(attempts).toBe(3); expect(db.sql("SELECT * FROM progress_events")).toHaveLength(0);
    expect(waits).toHaveLength(2);
    expect(waits[0]).toBeGreaterThanOrEqual(20); expect(waits[0]).toBeLessThan(40);
    expect(waits[1]).toBeGreaterThanOrEqual(40); expect(waits[1]).toBeLessThan(60);
    db.batch = original;
    expect((await post([mission()])).status).toBe(200);
    expect((await progress()).xp).toBe(40);
  });

  it("writes nothing when the account is deleted while a request waits to commit", async () => {
    const gate = pauseNextBatch();
    const delayed = post([quest("accept"), mission()]);
    await gate.entered;
    try { db.sql("DELETE FROM users WHERE id='owner'"); }
    finally { gate.release(); }
    expect((await delayed).status).toBe(401);
    expect(db.sql("SELECT * FROM progress_events")).toHaveLength(0);
    expect(db.sql("SELECT * FROM progress_writes")).toHaveLength(0);
  });

  it("rolls back the claim and every event on a database failure, then allows a safe retry", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await db.exec("CREATE TRIGGER fail_progress BEFORE INSERT ON progress_events WHEN NEW.event_id='win' BEGIN SELECT RAISE(FAIL,'test failure'); END");
    try {
      expect((await post([quest("accept"), mission()])).status).toBe(500);
      expect(db.sql("SELECT * FROM progress_events")).toHaveLength(0);
      expect(db.sql("SELECT revision,write_token FROM progress_writes")).toEqual([{ revision: 0, write_token: null }]);
    } finally { log.mockRestore(); }
    await db.exec("DROP TRIGGER fail_progress");
    expect((await post([quest("accept"), mission()])).status).toBe(200);
    expect(db.sql("SELECT * FROM progress_events")).toHaveLength(2);
  });
});

const v2Quest: StoryQuest = {
  id: "v2-test",
  chainId: "v2-chain",
  chainTitle: "V2",
  order: 1,
  track: "explore",
  title: "V2",
  description: "Teste.",
  objectiveType: "collect",
  objectKind: "none",
  target: 1,
  unit: "peça",
  xp: 20,
  giverNpcId: "npc",
  turnInNpcId: "npc",
  dialogue: { offer: "Oferta.", turnIn: "Entrega." },
  objectiveEventIds: ["v2-event"],
  book: 1,
  chapter: 1,
  region: "praca-grande-arvore",
  kind: "main",
  prerequisiteIds: [],
  worldState: "bell-rung",
  theme: "chegada",
  audience: "todos",
  metricTag: "historia-principal",
  accessibility: "coleta",
  reward: null,
};
const v2Catalog: StoryCatalog = { quests: [v2Quest], milestones: [], minigames: [], quickMissions: MISSIONS };

describe("quests-v2 planner", () => {
  it("knows the v2 event ids", () => {
    const known = knownEventsFor(v2Catalog);
    expect(known["v2-test"]).toEqual(new Set(["accept", "turn-in", "v2-event"]));
  });

  it("applies a valid v2 accept", () => {
    const { progress, planned } = planProgress(v2Catalog, [], [{ missionId: "v2-test", eventId: "accept" }]);
    expect(progress.seen["v2-test:accept"]).toBe(true);
    expect(planned.size).toBe(1);
  });

  it("stores a quick mission next to the quest events", () => {
    const { progress, planned } = planProgress(v2Catalog, [], [{ missionId: "play-memory", eventId: "win" }]);
    expect(progress.completed["play-memory"]).toBe(true);
    expect(planned.size).toBe(1);
  });

  it("keeps a dependent quest behind its prerequisite for new events", () => {
    const { progress, planned } = planProgress(STORY_CATALOG, [], [{ missionId: "bough-ribbon", eventId: "accept" }]);
    expect(progress.seen["bough-ribbon:accept"]).toBeUndefined();
    expect(planned.size).toBe(0);
  });

  it("still rejects an unknown v2 event id at the route", async () => {
    expect((await post([{ missionId: "v2-test", eventId: "accept" }])).status).toBe(400);
  });
});

describe("minigame play events", () => {
  it("knows the four ids of every play mission", () => {
    const known = knownEventsFor(STORY_CATALOG);
    for (const id of ["win", "win-calma", "win-normal", "win-desafio"]) {
      expect(known["play-memory"].has(id)).toBe(true);
      expect(known["minigame-sino-afinado"].has(id)).toBe(true);
    }
    expect(known["minigame-sino-afinado"].has("win-hard")).toBe(false);
  });

  it("restricts a mastery mission to its own difficulty", () => {
    const known = knownEventsFor(STORY_CATALOG);
    expect(known["minigame-grade-do-campanario-desafio"]).toEqual(new Set(["win-desafio"]));
    expect(known["minigame-grade-do-campanario-normal"]).toEqual(new Set(["win-normal"]));
  });

  it("rejects a divergent mastery event at the route", async () => {
    expect((await post([{ missionId: "minigame-grade-do-campanario-desafio", eventId: "win-normal" }])).status).toBe(400);
    expect(db.sql("SELECT * FROM progress_events")).toHaveLength(0);
    expect((await post([{ missionId: "minigame-grade-do-campanario-desafio", eventId: "win-desafio" }])).status).toBe(200);
    expect((await progress()).xp).toBe(25);
  });

  it("plans the play events, settles the mastery milestones and deduplicates a resend", () => {
    const games = ["sino-afinado", "fio-do-tempo", "treno-na-neve", "coro-dos-nomes", "mapa-das-estrelas"];
    const batch: Event[] = [
      ...games.map((id) => ({ missionId: `minigame-${id}`, eventId: "win" })),
      ...games.map((id) => ({ missionId: `minigame-${id}`, eventId: "win-desafio" })),
    ];
    const first = planProgress(STORY_CATALOG, [], batch);
    expect(first.planned.size).toBe(10);
    expect(first.progress.xp).toBe(5 * 25 + 50 + 100);
    expect(first.progress.completed["minigame-marco-5"]).toBe(true);
    expect(first.progress.completed["minigame-marco-desafio"]).toBe(true);
    const stored = [...first.planned.values()].map((event) => ({ mission_id: event.missionId, event_id: event.eventId }));
    const again = planProgress(STORY_CATALOG, stored, batch);
    expect(again.planned.size).toBe(0);
    expect(again.progress.xp).toBe(first.progress.xp);
  });
});
