/**
 * The store at arrival and around the game menu (IMPL-0022): the visitor lands in the village with no panel
 * open, the line that says how to walk goes away for good at the first walk, and the menu is a layer of its
 * own that a panel replaces. Runs in Node with a stubbed `localStorage`; the store is re-imported per test
 * because it reads the browser's storage once per page load.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_LOOK } from "@vila/shared/game/cosmetics";
import { COSMETICS_V2, wearIn } from "@vila/shared/game/cosmetics-v2";

import css from "../styles.css?raw";

let storage: Map<string, string>;

/** A fresh page load in the same browser (the storage is kept). */
async function load() {
  vi.resetModules();
  const { useVila, MOVE_HINT_MS, TOAST_MS, ZOOM_MAX, ZOOM_MIN } = await import("./store");
  const { sim } = await import("./sim");
  return { useVila, sim, MOVE_HINT_MS, TOAST_MS, ZOOM_MAX, ZOOM_MIN };
}

beforeEach(() => {
  storage = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, v),
    removeItem: (k: string) => void storage.delete(k),
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("arrival", () => {
  it("lands in the village: no panel and no menu is open, and there is no welcome panel to open", async () => {
    const { useVila } = await load();
    expect(useVila.getState().panel).toEqual({ kind: "none" });
    expect(useVila.getState().menu).toBeNull();
  });

  it("can walk at once: a click plans the walk with nothing to close first", async () => {
    const { useVila, sim } = await load();
    useVila.getState().setTarget({ x: -8, z: 0 });
    expect(useVila.getState().target).toEqual({ x: -8, z: 0 });
    expect(sim.route.active).toBe(true);
  });
});

describe("the line that says how to walk", () => {
  it("shows on a first visit and goes away at the first walk, for good", async () => {
    const first = await load();
    expect(first.useVila.getState().moveHint).toBe(true);
    first.useVila.getState().setTarget({ x: -8, z: 0 });
    expect(first.useVila.getState().moveHint).toBe(false);
    const next = await load();
    expect(next.useVila.getState().moveHint).toBe(false);
  });

  it("keeps nothing about the person: one key that only says the visitor has walked", async () => {
    const { useVila } = await load();
    useVila.getState().setTarget({ x: -8, z: 0 });
    expect([...storage]).toEqual([["vila.moved.v1", "1"]]);
  });

  it("comes back on the next visit when it timed out without a walk", async () => {
    const first = await load();
    first.useVila.getState().dismissMoveHint();
    expect(first.useVila.getState().moveHint).toBe(false);
    expect(storage.size).toBe(0);
    expect((await load()).useVila.getState().moveHint).toBe(true);
  });

  it("is not shown again to a visitor who walked after it had timed out", async () => {
    const first = await load();
    first.useVila.getState().dismissMoveHint(); // 20 s without a walk
    first.useVila.getState().setTarget({ x: -8, z: 0 }); // the first walk, with the line already gone
    expect([...storage]).toEqual([["vila.moved.v1", "1"]]);
    expect((await load()).useVila.getState().moveHint).toBe(false);
  });

  it("writes the key at the first walk only, not at every click on the ground", async () => {
    const writes: string[] = [];
    vi.stubGlobal("localStorage", { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => (writes.push(k), void storage.set(k, v)) });
    const { useVila } = await load();
    for (const x of [-8, -6, -4]) useVila.getState().setTarget({ x, z: 0 });
    expect(writes).toEqual(["vila.moved.v1"]);
    const back = await load();
    back.useVila.getState().setTarget({ x: -8, z: 0 });
    expect(writes).toEqual(["vila.moved.v1"]);
  });

  it("goes away 20 s after the scene is on screen, whatever opened and closed in the meantime", async () => {
    vi.useFakeTimers();
    const { useVila, MOVE_HINT_MS } = await load();
    expect(MOVE_HINT_MS).toBe(20_000);
    vi.advanceTimersByTime(60_000); // the village is still loading: the 20 s have not started
    expect(useVila.getState()).toMatchObject({ moveHint: true, sceneReady: false });
    useVila.getState().sceneUp();
    expect(useVila.getState().sceneReady).toBe(true);
    // The line leaves the screen and comes back with every panel and with the menu: the 20 s are the page's.
    for (let i = 0; i < 3; i++) {
      vi.advanceTimersByTime(3_000);
      useVila.getState().open({ kind: "indicators" });
      vi.advanceTimersByTime(1_500);
      useVila.getState().close();
      useVila.getState().openMenu();
      vi.advanceTimersByTime(1_500);
      useVila.getState().closeMenu();
    }
    vi.advanceTimersByTime(MOVE_HINT_MS - 18_000 - 1);
    expect(useVila.getState().moveHint).toBe(true);
    vi.advanceTimersByTime(1);
    expect(useVila.getState().moveHint).toBe(false);
    expect(storage.size).toBe(0); // timing out is not walking: the line comes back on the next visit
  });

  it("counts the 20 s once: the scene coming up again does not start them over", async () => {
    vi.useFakeTimers();
    const { useVila, MOVE_HINT_MS } = await load();
    useVila.getState().sceneUp();
    vi.advanceTimersByTime(MOVE_HINT_MS - 1_000);
    useVila.getState().sceneUp();
    vi.advanceTimersByTime(1_000);
    expect(useVila.getState().moveHint).toBe(false);
  });

  it("stopping a walk is not a walk", async () => {
    const { useVila } = await load();
    useVila.getState().setTarget(null);
    expect(useVila.getState().moveHint).toBe(true);
  });

  it("still goes away where the storage is unavailable", async () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    });
    const { useVila } = await load();
    expect(useVila.getState().moveHint).toBe(true);
    useVila.getState().setTarget({ x: -8, z: 0 });
    expect(useVila.getState().moveHint).toBe(false);
  });
});

describe("a passing notice (toast)", () => {
  it("is removed when its time is up, by the HUD that drew it, instead of staying as an invisible node", async () => {
    const { useVila } = await load();
    useVila.getState().notify("Esse link expirou ou já foi usado. Peça um novo em Entrar.");
    const { id, text } = useVila.getState().toast!;
    expect(text).toBe("Esse link expirou ou já foi usado. Peça um novo em Entrar.");
    useVila.getState().dismissToast(id);
    expect(useVila.getState().toast).toBeNull();
  });

  it("is not cut short by the time of the notice it replaced", async () => {
    const { useVila } = await load();
    useVila.getState().notify("first");
    const first = useVila.getState().toast!.id;
    useVila.getState().notify("second");
    useVila.getState().dismissToast(first); // the time of the first one is up
    expect(useVila.getState().toast?.text).toBe("second");
    useVila.getState().dismissToast(useVila.getState().toast!.id);
    expect(useVila.getState().toast).toBeNull();
  });

  it("fades for exactly the time the HUD keeps it", async () => {
    const { TOAST_MS } = await load();
    expect(/\.toast \{[^}]*animation: toast ([\d.]+)s /.exec(css)?.[1]).toBe(String(TOAST_MS / 1000));
  });

  it("is drawn without the animation under reduced motion, instead of ending at once on its invisible last frame", () => {
    const reduced = /@media \(prefers-reduced-motion: reduce\) \{(.*?)\n\}/s.exec(css)?.[1] ?? "";
    // Reduced motion is scoped: no wildcard that would take the toast straight to `opacity: 0`.
    expect(reduced).toContain(".toast { animation: none; }");
    expect(reduced).toContain("transition: none");
    expect(reduced).not.toContain("!important");
    expect(css).toMatch(/@keyframes toast \{[^@]*100% \{ opacity: 0; \}/);
  });
});

describe("what is near the avatar", () => {
  it("is written only when the target changes: the frame loop calls it 60 times a second", async () => {
    const { useVila } = await load();
    let writes = 0;
    const stop = useVila.subscribe(() => writes++);
    const { setNearby } = useVila.getState();
    for (let frame = 0; frame < 3; frame++) setNearby(null);
    expect(writes).toBe(0);
    // A fresh object per call, as a test would pass it: the comparison is by kind and id, not by identity.
    for (let frame = 0; frame < 3; frame++) setNearby({ kind: "shop", shopId: "shop-02" });
    expect(writes).toBe(1);
    for (let frame = 0; frame < 3; frame++) setNearby({ kind: "shop", shopId: "shop-03" });
    expect(writes).toBe(2);
    for (let frame = 0; frame < 3; frame++) setNearby({ kind: "billboard", billboardId: "billboard-03" });
    expect(writes).toBe(3);
    for (let frame = 0; frame < 3; frame++) setNearby({ kind: "plot", plotId: "economy-07" });
    for (let frame = 0; frame < 3; frame++) setNearby({ kind: "plot", plotId: "economy-08" });
    expect(writes).toBe(5);
    for (let frame = 0; frame < 3; frame++) setNearby({ kind: "tree" });
    expect(writes).toBe(6);
    for (let frame = 0; frame < 3; frame++) setNearby(null);
    stop();
    expect(writes).toBe(7);
  });

  it("is one target at a time: a place of the expanded village is a kind of it, not a second state", async () => {
    const { useVila } = await load();
    expect(useVila.getState()).not.toHaveProperty("place");
    expect(useVila.getState()).not.toHaveProperty("setPlace");
  });

  it("tells every kind apart by its own id", async () => {
    const { sameNearby } = await import("./store");
    const all = [
      null,
      { kind: "tree" },
      { kind: "donation-panel" },
      { kind: "lot", lotId: "plaza-01" },
      { kind: "lot", lotId: "plaza-12" },
      { kind: "npc", npcId: "storyteller" },
      { kind: "npc", npcId: "postmaster" },
      { kind: "quest", interactionId: "mailbox-open" },
      { kind: "quest", interactionId: "sled-ride" },
      { kind: "plot", plotId: "premium-01" },
      { kind: "plot", plotId: "economy-64" },
      { kind: "shop", shopId: "shop-01" },
      { kind: "shop", shopId: "shop-04" },
      { kind: "billboard", billboardId: "billboard-01" },
      { kind: "billboard", billboardId: "billboard-04" },
      { kind: "minigame", gameId: "jogo-da-memoria" },
      { kind: "minigame", gameId: "lago-dos-reflexos" },
    ] as const;
    for (const [i, a] of all.entries()) for (const [j, b] of all.entries()) expect([i, j, sameNearby(a, b ? { ...b } : b)]).toEqual([i, j, i === j]);
  });
});

describe("game menu state", () => {
  it("opens on its list, moves between its views and closes", async () => {
    const { useVila } = await load();
    useVila.getState().openMenu();
    expect(useVila.getState().menu).toBe("root");
    useVila.getState().showMenu("controls");
    expect(useVila.getState().menu).toBe("controls");
    useVila.getState().closeMenu();
    expect(useVila.getState().menu).toBeNull();
    useVila.getState().showMenu("help"); // a view of a closed menu opens nothing
    expect(useVila.getState().menu).toBeNull();
  });

  it("is not a panel: opening it leaves the panel, the walk and the camera as they were", async () => {
    const { useVila } = await load();
    useVila.getState().setTarget({ x: -8, z: 0 });
    const before = useVila.getState();
    useVila.getState().openMenu();
    const after = useVila.getState();
    expect(after.panel).toBe(before.panel);
    expect(after.target).toBe(before.target);
    expect([after.zoom, after.skyView]).toEqual([before.zoom, before.skyView]);
  });

  it("does not open over a panel, and a panel that opens takes its place", async () => {
    const { useVila } = await load();
    useVila.getState().open({ kind: "explore" });
    useVila.getState().openMenu();
    expect(useVila.getState().menu).toBeNull();
    useVila.getState().close();
    useVila.getState().openMenu();
    useVila.getState().open({ kind: "account" }); // e.g. a sign-in link of a blocked account
    expect(useVila.getState()).toMatchObject({ menu: null, panel: { kind: "account" } });
  });
});

describe("zoom without buttons", () => {
  it("takes the factor of a key or of the wheel, within the limits, and remembers it in this browser", async () => {
    const { useVila, ZOOM_MAX, ZOOM_MIN } = await load();
    expect(useVila.getState().zoom).toBe(1);
    useVila.getState().zoomBy(1 / 1.15);
    expect(useVila.getState().zoom).toBeCloseTo(1 / 1.15);
    expect(Number(storage.get("vila.zoom.v1"))).toBeCloseTo(1 / 1.15);
    for (let i = 0; i < 20; i++) useVila.getState().zoomBy(1 / 1.15);
    expect(useVila.getState().zoom).toBe(ZOOM_MIN);
    for (let i = 0; i < 20; i++) useVila.getState().zoomBy(1.15);
    expect(useVila.getState().zoom).toBe(ZOOM_MAX);
    expect((await load()).useVila.getState().zoom).toBe(ZOOM_MAX);
  });
});

describe("the avatar look (P08, IMPL-0027)", () => {
  const progress = (completed: Record<string, true>, xp = 0) => JSON.stringify({ xp, counters: {}, completed, seen: {} });

  it("migrates the four-slot look to the ten slots and removes the old key", async () => {
    storage.set("vila.progress.v2", progress({ "explore-gifts": true, "play-memory": true }, 110));
    storage.set(
      "vila.look.v1",
      JSON.stringify({ hat: "hat-beanie", scarf: "scarf-stripes", sweater: "sweater-snowflake", palette: "palette-night" })
    );
    const { useVila } = await load();
    expect(useVila.getState().look.helmet).toBe("helmet-beanie");
    expect(useVila.getState().look.blouse).toBe("blouse-snowflake");
    expect(useVila.getState().look.dress).toBe("dress-none");
    expect(storage.has("vila.look.v2")).toBe(true);
    expect(storage.has("vila.look.v1")).toBe(false);
  });

  it("falls back to the defaults when the stored look names a paid item", async () => {
    storage.set("vila.look.v2", JSON.stringify({ ...DEFAULT_LOOK, helmet: "helmet-crown" }));
    const { useVila } = await load();
    expect(useVila.getState().look).toEqual(DEFAULT_LOOK);
  });

  it("restores a saved piece only when the active progress allows it, including after re-entry", async () => {
    storage.set("vila.look.v1", JSON.stringify({ hat: "hat-holly" }));
    const earned = { xp: 20, counters: {}, completed: { "causes-visit-lot": true as const }, seen: {} };
    const { useVila } = await load();
    expect(useVila.getState().look.helmet).toBe(DEFAULT_LOOK.helmet);
    useVila.getState().adoptProgress(earned, "member-a");
    expect(useVila.getState().look.helmet).toBe("helmet-holly");
    const { useVila: reloaded } = await load();
    reloaded.getState().adoptProgress(earned, "member-a");
    expect(reloaded.getState().look.helmet).toBe("helmet-holly");
    reloaded.getState().restoreGuest();
    expect(reloaded.getState().look.helmet).toBe(DEFAULT_LOOK.helmet);
    reloaded.getState().adoptProgress({ ...earned, completed: {}, xp: 0 }, "member-b");
    expect(reloaded.getState().look.helmet).toBe(DEFAULT_LOOK.helmet);
    reloaded.getState().adoptProgress(earned, "member-a");
    expect(reloaded.getState().look.helmet).toBe("helmet-holly");
    reloaded.getState().setLook({ helmet: DEFAULT_LOOK.helmet });
    reloaded.getState().restoreGuest();
    reloaded.getState().adoptProgress(earned, "member-a");
    expect(reloaded.getState().look.helmet).toBe(DEFAULT_LOOK.helmet);
  });

  it("keeps the selected piece in this session when storage is unavailable", async () => {
    vi.stubGlobal("localStorage", undefined);
    const { useVila } = await load();
    const earned = { xp: 20, counters: {}, completed: { "causes-visit-lot": true as const }, seen: {} };
    useVila.getState().adoptProgress(earned, "member");
    useVila.getState().setLook({ helmet: "helmet-holly" });
    useVila.getState().restoreGuest();
    expect(useVila.getState().look.helmet).toBe(DEFAULT_LOOK.helmet);
    useVila.getState().adoptProgress(earned, "member");
    expect(useVila.getState().look.helmet).toBe("helmet-holly");
  });

  it("equips a free item, writes v2, and lets a blouse take the dress off", async () => {
    storage.set("vila.progress.v2", progress({ "explore-gifts": true }));
    const { useVila } = await load();
    useVila.getState().setLook(wearIn(COSMETICS_V2, useVila.getState().look, "dress-red"));
    expect(useVila.getState().look.dress).toBe("dress-red");
    expect(useVila.getState().look.blouse).toBe("blouse-plain");
    expect(JSON.parse(storage.get("vila.look.v2")!).dress).toBe("dress-red");
    useVila.getState().setLook(wearIn(COSMETICS_V2, useVila.getState().look, "blouse-stripes"));
    expect(useVila.getState().look.dress).toBe("dress-none");
    expect(useVila.getState().look.blouse).toBe("blouse-stripes");
  });

  it("summarises a wave of new items in the mission notice", async () => {
    const { useVila } = await load();
    useVila.getState().record("explore-gifts", "a");
    useVila.getState().record("explore-gifts", "b");
    expect(useVila.getState().toast?.text).toMatch(/Novo visual: .+ e mais 17$/);
  });
});
