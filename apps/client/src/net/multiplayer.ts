/**
 * Client presence (IMPL-0008): one WebSocket to a plaza room, own pose out at ≤ 10 Hz when it changed,
 * other visitors in with snapshot interpolation (rendered ~150 ms in the past between two known poses,
 * so motion stays smooth despite jitter). Purely presentational: nothing here affects missions, XP,
 * time or weather. Remote poses live in a mutable map read by the renderer; only the visitor count and
 * the connection status go through zustand.
 */
import { create } from "zustand";

import { DEFAULT_LOOK, type Look, SLOTS } from "@vila/shared/game/cosmetics";

import { sim } from "../game/sim";
import { useVila } from "../game/store";
import { SERVICES } from "../lib/services";
import type { FullSkinRef } from "@vila/shared/game/full-skins";
import {
  ACTIVE_MESSAGE,
  ACTIVE_MS,
  CHAT_CAP,
  CLOSE_FULL,
  CLOSE_IDLE,
  CLOSE_REMOVED,
  decodeServer,
  encodeChat,
  encodeFullSkin,
  encodeLook,
  encodePose,
  MAX_ROOMS,
  type PoseEntry,
  SEND_MS,
  SKIN_CAP,
} from "@vila/shared/net/protocol";

import { useSkins } from "../game/skins";

/** Interpolation delay: ~1.5 server ticks. */
const DELAY_MS = 150;
const HISTORY = 8;
const PING_MS = 20_000;
/** A tab hidden this long hangs up by itself (IMPL-0014); shorter than the room's idle limit on purpose. */
const HIDDEN_PAUSE_MS = 120_000;
/**
 * After an administrator removed this visitor from the room (PROPOSTA, IMPL-0021) the client does not reconnect
 * for this long, whatever the person does; after it, the next real input reconnects, like the idle close. It is
 * the courtesy of an honest client, not a barrier.
 */
export const REMOVED_HOLD_MS = 60_000;

/**
 * Input before this instant does not open a connection (removal by an administrator). It belongs to the page, not
 * to one `connectPresence()`: turning "Outros visitantes" off and on starts a new connection attempt, and that
 * one is held too. Kept in memory only, on purpose: a reload starts over (a courtesy, not a barrier).
 */
let removedUntil = 0;

/** Ends the hold after a removal (tests: each one is a fresh page load). */
export function clearRemovedHold() {
  removedUntil = 0;
}

interface Sample {
  t: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
}

export interface Remote {
  id: number;
  samples: Sample[];
  /** Interpolated render pose (written by `sampleRemotes`). */
  x: number;
  z: number;
  yaw: number;
  speed: number;
  /** Walk-cycle phase, advanced by the distance walked on screen. */
  walk: number;
  /** Cosmetic look (IMPL-0010), full-body skin (IMPL-0040) and their key for grouping merged draws. */
  look: Look;
  skin: FullSkinRef | null;
  lookKey: string;
}

/** One remote's complete wear; a full skin wins over the ten cosmetic slots. */
export interface Wear {
  look: Look;
  skin: FullSkinRef | null;
}

export const lookKey = (l: Look, skin: FullSkinRef | null = null) =>
  SLOTS.map((s) => l[s]).join("|") + (skin ? `#${skin.slug}:${skin.hash}` : "");
const DEFAULT_KEY = lookKey(DEFAULT_LOOK);
const DEFAULT_WEAR: Wear = { look: DEFAULT_LOOK, skin: null };

/**
 * "idle": paused for inactivity (IMPL-0014); the next click, tap or key reconnects. "removed": an administrator
 * removed this visitor from the room (PROPOSTA, IMPL-0021); paused like "idle", after `REMOVED_HOLD_MS`.
 */
export type NetStatus = "off" | "connecting" | "online" | "full" | "offline" | "idle" | "removed";

/**
 * The open connection as the moderation flow sees it (PROPOSTA, IMPL-0021): the room and this visitor's id as the
 * room announced them, and a way to send one message on that very socket. A new connection is a new link.
 */
export interface PresenceLink {
  readonly room: number;
  readonly selfId: number;
  /** False when the socket is no longer open (nothing was sent). Never counts as activity. */
  send: (message: string) => boolean;
}

/** What the moderation flow hears from the room: the answer to a removal request, a visitor leaving, the link going away. */
export type PresenceEvent = { type: "removal"; target: number; ok: boolean } | { type: "left"; id: number } | { type: "closed" };

let link: PresenceLink | null = null;
let nextChatKey = 0;
const listeners = new Set<(e: PresenceEvent) => void>();
const emit = (e: PresenceEvent) => listeners.forEach((listener) => listener(e));

/** The connection that is open and welcomed right now, or null. */
export const presenceLink = (): PresenceLink | null => link;

/** Listens to the room's moderation events; returns the function that stops listening. */
export function onPresenceEvent(listener: (e: PresenceEvent) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** `wears`: distinct looks/skins currently worn by others (one merged group each). */
export const useNet = create<{
  status: NetStatus;
  others: number;
  wears: Record<string, Wear>;
  chatEnabled: boolean;
  chat: { key: number; own: boolean; code: number }[];
}>(() => ({
  status: "off",
  others: 0,
  wears: { [DEFAULT_KEY]: DEFAULT_WEAR },
  chatEnabled: false,
  chat: [],
}));

export function sendChat(code: number): boolean {
  const message = encodeChat(code);
  return Boolean(message && useNet.getState().chatEnabled && link?.send(message));
}

/** Wear that arrived before the first pose of that visitor. */
const pendingWears = new Map<number, Partial<Wear>>();

function refreshWears() {
  const wears: Record<string, Wear> = { [DEFAULT_KEY]: DEFAULT_WEAR };
  for (const r of remotes.values()) wears[r.lookKey] = { look: r.look, skin: r.skin };
  const prev = useNet.getState().wears;
  if (Object.keys(prev).sort().join() !== Object.keys(wears).sort().join()) useNet.setState({ wears });
}

export function setRemoteLook(id: number, look: Look) {
  const r = remotes.get(id);
  if (!r) {
    const pending = pendingWears.get(id) ?? {};
    pendingWears.set(id, { ...pending, look });
    return;
  }
  r.look = look;
  r.lookKey = lookKey(look, r.skin);
  refreshWears();
}

export function setRemoteSkin(id: number, skin: FullSkinRef | null) {
  const r = remotes.get(id);
  if (!r) {
    const pending = pendingWears.get(id) ?? {};
    pendingWears.set(id, { ...pending, skin });
    return;
  }
  r.skin = skin;
  r.lookKey = lookKey(r.look, skin);
  refreshWears();
}

export const remotes = new Map<number, Remote>();

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Server-to-local clock offset: lowest observed (receive − tick), relaxing slowly upwards for drift. */
let offset: number | null = null;

export function ingestSnapshot(poses: PoseEntry[], tick: number, selfId: number | null, now = Date.now()) {
  const o = now - tick;
  offset = offset === null || o < offset ? o : offset + (o - offset) * 0.02;
  for (const [id, x, z, yaw, speed, age] of poses) {
    if (id === selfId) continue;
    let r = remotes.get(id);
    if (!r) {
      const pending = pendingWears.get(id);
      pendingWears.delete(id);
      const look = pending?.look ?? DEFAULT_LOOK;
      const skin = pending?.skin ?? null;
      r = { id, samples: [], x, z, yaw, speed, walk: 0, look, skin, lookKey: lookKey(look, skin) };
      remotes.set(id, r);
      refreshWears();
    }
    r.samples.push({ t: tick - age, x, z, yaw, speed });
    if (r.samples.length > HISTORY) r.samples.shift();
  }
  useNet.setState({ others: remotes.size });
}

/** Moves every remote to its interpolated pose for this frame. */
/** Drops every remote and the clock estimate (disconnect, tests). */
export function resetRemotes() {
  remotes.clear();
  pendingWears.clear();
  useNet.setState({ wears: { [DEFAULT_KEY]: DEFAULT_WEAR } });
  offset = null;
  useNet.setState({ others: 0 });
}

export function sampleRemotes(now = Date.now()) {
  if (offset === null) return;
  const t = now - offset - DELAY_MS;
  for (const r of remotes.values()) {
    const s = r.samples;
    if (s.length === 0) continue;
    let a = s[0], b = s[s.length - 1];
    if (t >= b.t) a = b; // no fresher data: hold the last pose (no extrapolation)
    else if (t <= a.t) b = a;
    else
      for (let i = 1; i < s.length; i++)
        if (s[i].t >= t) {
          a = s[i - 1];
          b = s[i];
          break;
        }
    const k = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1;
    r.x = a.x + (b.x - a.x) * k;
    r.z = a.z + (b.z - a.z) * k;
    r.yaw = a.yaw + wrap(b.yaw - a.yaw) * k;
    r.speed = a.speed + (b.speed - a.speed) * k;
  }
}

/** What to do after the room closed the connection (or it dropped). */
export interface ClosePlan {
  /** Status to show meanwhile. */
  status: NetStatus;
  /** Milliseconds until the next attempt (0 = at once); null = wait for the person's next click, tap or key. */
  delayMs: number | null;
  /** With `delayMs` null: milliseconds during which input does not reconnect either (absent = none). */
  holdMs?: number;
  /** Room to try next and the attempt counter to carry over. */
  room: number;
  tries: number;
}

/**
 * Pure reconnect policy. Idle close (IMPL-0014) → no timer at all: reconnecting by itself would only start
 * another idle period, so the next real input reconnects. Removed by an administrator (PROPOSTA, IMPL-0021) → no
 * timer either, and input is ignored for `REMOVED_HOLD_MS`: it is not a network error and must never loop. Full
 * room → next room at once (after a full round, wait 30 s). Anything else (network drop, deploy, abuse) → same
 * room with exponential backoff, 1 s … 30 s.
 */
export function planAfterClose(code: number, room: number, tries: number): ClosePlan {
  if (code === CLOSE_IDLE) return { status: "idle", delayMs: null, room, tries: 0 };
  if (code === CLOSE_REMOVED) return { status: "removed", delayMs: null, holdMs: REMOVED_HOLD_MS, room, tries: 0 };
  if (code === CLOSE_FULL) {
    const next = (room + 1) % MAX_ROOMS;
    return tries + 1 >= MAX_ROOMS
      ? { status: "full", delayMs: 30_000, room: next, tries: 0 }
      : { status: "connecting", delayMs: 0, room: next, tries: tries + 1 };
  }
  return { status: "offline", delayMs: Math.min(30_000, 1000 * 2 ** Math.min(tries, 5)), room, tries: tries + 1 };
}

/**
 * Connects while `enabled`; returns the disconnect function. Reconnects follow `planAfterClose`. While
 * connected, a click, tap or key with no pose or look sent in the last `ACTIVE_MS` is reported as ["a"], so
 * someone playing a minigame or reading a panel is not taken for idle. A tab hidden for `HIDDEN_PAUSE_MS`
 * hangs up by itself and waits for input like an idle close. After a removal by an administrator the wait for
 * input starts only when `REMOVED_HOLD_MS` have passed, also for a connection asked for meanwhile: it starts
 * paused, in the "removed" state.
 */
export function connectPresence(): () => void {
  let ws: WebSocket | null = null;
  let room = 0;
  let tries = 0;
  let selfId: number | null = null;
  let closed = false;
  /** Waiting for the person's next click, tap or key (idle close, removal, or the tab stayed hidden). */
  let paused = false;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let hideTimer: ReturnType<typeof setTimeout> | null = null;
  let sendTimer: ReturnType<typeof setInterval> | null = null;
  let pingTimer: ReturnType<typeof setInterval> | null = null;
  let last = "";
  /** The room understands ["f", …] (welcome capability), and the full skin last sent. */
  let skinCaps = false;
  let sentSkin = "";
  /** When the room last heard activity from here (pose, look or ["a"]). */
  let toldAt = 0;
  const tell = (msg: string) => {
    ws?.send(msg);
    toldAt = Date.now();
  };
  // Re-send the look and the full skin whenever the person changes one (the room relays it).
  const offLook = useVila.subscribe((s, prev) => {
    if (s.look !== prev.look && ws?.readyState === WebSocket.OPEN) tell(encodeLook(s.look));
    if (s.fullSkinId !== prev.fullSkinId && skinCaps && ws?.readyState === WebSocket.OPEN) {
      const ref = useSkins.getState().fullSkinRef();
      const msg = encodeFullSkin(ref);
      if (msg !== sentSkin) (sentSkin = msg), tell(msg);
    }
  });

  const clear = () => {
    if (sendTimer) clearInterval(sendTimer);
    if (pingTimer) clearInterval(pingTimer);
    sendTimer = pingTimer = null;
    if (link) {
      link = null;
      useNet.setState({ chatEnabled: false, chat: [] });
      emit({ type: "closed" });
    }
    resetRemotes();
  };

  const pause = (status: NetStatus = "idle", holdMs = 0) => {
    paused = true;
    if (holdMs) removedUntil = Date.now() + holdMs;
    if (retry) clearTimeout(retry);
    retry = null;
    useNet.setState({ status });
  };

  // Real input: resumes a paused connection, or tells the room the person is here (at most every ACTIVE_MS).
  const onInput = () => {
    if (closed) return;
    if (paused) {
      if (Date.now() < removedUntil) return;
      paused = false;
      tries = 0;
      open();
    } else if (ws?.readyState === WebSocket.OPEN && Date.now() - toldAt >= ACTIVE_MS) tell(ACTIVE_MESSAGE);
  };

  // Hidden for a while: hang up and wait for input. The old socket is detached first, so its late close
  // event cannot touch a connection opened after it.
  const onHiddenLong = () => {
    hideTimer = null;
    if (closed || paused || !document.hidden) return;
    pause();
    const old = ws;
    ws = null;
    selfId = null;
    clear();
    if (old) {
      old.onopen = old.onmessage = old.onclose = null;
      old.close(1000, "hidden");
    }
  };
  const onVisibility = () => {
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = document.hidden ? setTimeout(onHiddenLong, HIDDEN_PAUSE_MS) : null;
  };

  const open = () => {
    if (closed || paused) return;
    useNet.setState({ status: "connecting" });
    const socket = new WebSocket(`${SERVICES.realtime}/room?i=${room}`);
    ws = socket;
    ws.onmessage = (ev) => {
      if (typeof ev.data !== "string" || ev.data === "pong") return;
      const m = decodeServer(ev.data);
      if (!m) return;
      if (m.t === "w") {
        selfId = m.id;
        tries = 0;
        skinCaps = Boolean(m.caps?.includes(SKIN_CAP));
        if (skinCaps) {
          const msg = encodeFullSkin(useSkins.getState().fullSkinRef());
          sentSkin = msg;
          tell(msg);
        }
        link = {
          room: m.room,
          selfId: m.id,
          // Straight to the socket: a removal request is not activity, so it never goes through `tell`.
          send: (message) => socket === ws && socket.readyState === WebSocket.OPEN && (socket.send(message), true),
        };
        useNet.setState({ status: "online", chatEnabled: Boolean(m.caps?.includes(CHAT_CAP)) });
      } else if (m.t === "s") ingestSnapshot(m.poses, m.tick, selfId);
      else if (m.t === "c" && useNet.getState().chatEnabled) {
        useNet.setState(({ chat }) => ({ chat: [...chat.slice(-19), { key: nextChatKey++, own: m.id === selfId, code: m.code }] }));
      }
      else if (m.t === "k") {
        if (m.id !== selfId) setRemoteLook(m.id, m.look);
      } else if (m.t === "f") {
        if (m.id !== selfId) setRemoteSkin(m.id, m.skin);
      } else if (m.t === "l") {
        remotes.delete(m.id);
        pendingWears.delete(m.id);
        useNet.setState({ others: remotes.size });
        refreshWears();
        emit({ type: "left", id: m.id });
      } else if (m.t === "m") emit({ type: "removal", target: m.target, ok: m.ok });
    };
    ws.onopen = () => {
      last = "";
      skinCaps = false;
      sentSkin = "";
      tell(encodeLook(useVila.getState().look));
      sendTimer = setInterval(() => {
        const p = sim.pose;
        const msg = encodePose({ x: p.x, z: p.z, yaw: p.yaw, speed: p.speed < 0.05 ? 0 : p.speed });
        if (msg !== last && ws?.readyState === WebSocket.OPEN) {
          tell(msg);
          last = msg;
        }
      }, SEND_MS);
      // Keep-alive only: the room answers it without waking up and never counts it as activity.
      pingTimer = setInterval(() => ws?.readyState === WebSocket.OPEN && ws.send("ping"), PING_MS);
    };
    ws.onclose = (ev) => {
      clear();
      selfId = null;
      if (closed) return;
      const plan = planAfterClose(ev.code, room, tries);
      room = plan.room;
      tries = plan.tries;
      if (plan.delayMs === null) return pause(plan.status, plan.holdMs);
      if (plan.delayMs === 0) return open();
      useNet.setState({ status: plan.status });
      retry = setTimeout(open, plan.delayMs);
    };
  };

  window.addEventListener("pointerdown", onInput, true);
  window.addEventListener("keydown", onInput, true);
  document.addEventListener("visibilitychange", onVisibility);
  // Removed a moment ago: this connection starts where the last one stopped, held and saying so.
  if (Date.now() < removedUntil) pause("removed");
  else open();
  onVisibility();
  return () => {
    closed = true;
    offLook();
    window.removeEventListener("pointerdown", onInput, true);
    window.removeEventListener("keydown", onInput, true);
    document.removeEventListener("visibilitychange", onVisibility);
    if (retry) clearTimeout(retry);
    if (hideTimer) clearTimeout(hideTimer);
    clear();
    ws?.close(1000, "bye");
    useNet.setState({ status: "off" });
  };
}
