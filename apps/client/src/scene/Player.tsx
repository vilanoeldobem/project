import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { CircleGeometry, type Group, type Mesh, MeshBasicMaterial, ShaderMaterial, Vector3 } from "three";

import { U } from "./environment/materials";
import { probe } from "../game/devtools";
import { events } from "../game/events";
import { HEIGHT_SCALE } from "@vila/shared/game/appearance";
import { MOTION, STEP } from "@vila/shared/game/motion";
import { createNavField, planRoute, stepWalk } from "@vila/shared/game/navigation";
import { QUESTS, questProgress, questState } from "@vila/shared/game/quests";
import { npcOpenIn, openBooksIn, questProgressIn, questStateIn, STORY_CATALOG } from "@vila/shared/game/quests-v2/catalog";
import { STORY_WORLD } from "@vila/shared/game/quests-v2/world";
import { sim, walkRoute } from "../game/sim";
import { pickNearby, STORY_NEARBY } from "../game/nearby";
import { lifeNear } from "../game/village-life";
import { type Nearby, useVila } from "../game/store";
import { attachZoomGestures } from "../lib/zoom-gestures";
import { GIFTS, INTERACT_DISTANCE, QUEST_SPAWNS, surfaceAt, TREE_RADIUS } from "@vila/shared/game/world";
import { usePreset } from "../environment/settings";
import { avatarRig, type AvatarAttachment, type Voxel, walkLift, walkSwing } from "./models";
import { avatarHidden, clearSkyOffset, type Offset, seeThroughShown } from "./occlusion";
import { housesOf, sceneBuildings, sceneColliders, sceneOccluders } from "./sceneColliders";
import { Voxels } from "./Voxels";
import { SkinEffects } from "./SkinEffects";
import { useSkins } from "../game/skins";

/** Top-down diagonal camera (study; final angle is card G12). */
const CAMERA_OFFSET = new Vector3(0, 24, 21);
/**
 * "Look at the sky" view (PROPOSAL): low behind the avatar, looking up over the village. The first offset is
 * that view; the others rise over the roofs and are used only where a building stands on the first one's view
 * (a residential street: `clearSkyOffset`), so the sky is seen from every street.
 */
const SKY_OFFSETS: readonly Offset[] = [
  { x: 0, y: 2.6, z: 10 },
  { x: 0, y: 5.5, z: 10 },
  { x: 0, y: 8.5, z: 10 },
  { x: 0, y: 11.5, z: 10 },
  { x: 0, y: 14.5, z: 7 },
];
const SKY_LOOK = { x: 0, y: 30, z: -40 } as const;
/** The camera leads the avatar slightly in the walking direction (seconds of velocity). */
const LOOK_AHEAD = 0.22;
const GIFT_RADIUS = 1.4;
/**
 * See-through tint of the avatar (IMPL-0024): the camera looks north from above, so a chalet south of a street
 * hides whoever walks behind it. While the camera cannot see the avatar's chest or its head (`avatarHidden`:
 * a real line from the camera to each, against the chalets, the shops, the tree and the pines), the avatar is
 * drawn once more over everything, in its own colours and half transparent, so it stays readable as itself.
 * Never shown in the open, and not when only the feet are behind something. It appears at once and stays for
 * a quarter of a second after the avatar is seen again (`seeThroughShown`), so the gaps of a row do not blink.
 */
const SEE_THROUGH = new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.72, depthTest: false, depthWrite: false, fog: false });
/** The avatar moved this far (u) since the last look: look again. */
const LOOK_AGAIN = 0.2;
/**
 * …or the camera moved at all (it eases to its place for a second after the avatar stops, and the answer must
 * be the one for where it comes to rest). One look costs about 10 to 16 µs (measured in the review, in Chrome).
 */
const CAMERA_MOVED = 0.01;

const blobVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const blobFragment = /* glsl */ `
uniform float uOpacity;
varying vec2 vUv;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float a = (1.0 - smoothstep(0.25, 1.0, d)) * uOpacity;
  gl_FragColor = vec4(0.12, 0.16, 0.24, a);
}
`;

/**
 * The avatar: click/tap target → route around the colliders (`navigation.ts`, planned once per click) →
 * fixed-step simulation (`motion.ts`, 60 Hz) → interpolated render pose → walk animation, contact shadow and
 * camera. Gameplay facts (footsteps, gifts) go out on the event bus. `published` = ids of the lots with a
 * published chalet, joined by commas: with the quests flag it decides the colliders (`sceneColliders`).
 */
export function Player({ published }: { published: string }) {
  const root = useRef<Group>(null);
  const rig = useRef<Group>(null);
  const torso = useRef<Group>(null);
  const head = useRef<Group>(null);
  const limbs = useRef<Array<Group | null>>([]);
  const attachments = useRef<Array<Group | null>>([]);
  const blob = useRef<Mesh>(null);
  const clock = useRef({ acc: 0, px: sim.body.x, pz: sim.body.z, pyaw: sim.body.yaw, walk: 0, lean: 0, speed: 0 });
  const look = useMemo(() => new Vector3(), []);
  const aim = useMemo(() => new Vector3(sim.pose.x, 1, sim.pose.z), []);
  const goal = useMemo(() => new Vector3(), []);
  const ahead = useMemo(() => new Vector3(), []);
  const camera = useThree((s) => s.camera);
  const canvas = useThree((s) => s.gl.domElement);
  // Portrait (phones): pull the camera back so the same plaza width fits.
  const fit = useThree((s) => Math.min(1.8, Math.max(1, 1.3 / (s.size.width / s.size.height))));
  const avatarLook = useVila((s) => s.look);
  const appearance = useVila((s) => s.appearance);
  const fullSkinId = useVila((s) => s.fullSkinId);
  const fullSkin = useSkins((s) => (fullSkinId ? s.definitionOf(fullSkinId) : null));
  const progress = useVila((s) => s.progress);
  // Only the cast of a book the story has reached is drawn (IMPL-0037); the v1 anchors are always there.
  const storyNpcs = useMemo(() => {
    const books = openBooksIn(STORY_CATALOG, progress);
    return new Set(STORY_WORLD.npcs.filter((npc) => npcOpenIn(npc, books)).map((npc) => npc.id));
  }, [progress]);
  const parts = useMemo(() => avatarRig(avatarLook, appearance, fullSkin), [avatarLook, appearance, fullSkin]);
  const { shadows } = usePreset();
  // Quest NPCs and the lectern block the avatar: quests are always on (IMPL-0037).
  const houses = useMemo(() => housesOf(published), [published]);
  const colliders = useMemo(() => sceneColliders(houses, true, true, storyNpcs), [houses, storyNpcs]);
  // What can hide the avatar from the camera. A new set is looked at afresh (`x: Infinity`).
  const occluders = useMemo(() => sceneOccluders(houses), [houses]);
  // The sky camera minds the buildings only: the tree and the pines belong in its picture.
  const buildings = useMemo(() => sceneBuildings(houses), [houses]);
  const outline = useRef<Array<Group | null>>([]);
  // `at`: the last instant the avatar was hidden (ms on the frame clock), for the hold of the drawing.
  const hidden = useRef({ x: Infinity, z: Infinity, cx: 0, cy: 0, cz: 0, on: false, at: -Infinity });
  const sky = useRef<{ x: number; z: number; offset: Offset }>({ x: Infinity, z: Infinity, offset: SKY_OFFSETS[0] });
  useEffect(() => {
    hidden.current.x = Infinity;
    sky.current.x = Infinity;
  }, [occluders]);
  const near = useRef<Nearby>(null);
  // The navigation field follows the collider set (rebuilt only when a house or the quests flag changes).
  const field = useMemo(() => createNavField(colliders), [colliders]);
  useEffect(() => {
    sim.nav = field;
    const { body, route } = sim;
    if (route.active) {
      // The scenery changed under a walk in progress: plan it again and move the marker with it.
      planRoute(field, route, body.x, body.z, route.x, route.z);
      useVila.setState({ target: { x: route.x, z: route.z } });
    }
    return () => void (sim.nav === field && (sim.nav = null));
  }, [field]);
  const blobMaterial = useMemo(
    () => new ShaderMaterial({ vertexShader: blobVertex, fragmentShader: blobFragment, transparent: true, depthWrite: false, uniforms: { uOpacity: { value: 0.3 } } }),
    []
  );
  const blobGeometry = useMemo(() => new CircleGeometry(0.55, 20).rotateX(-Math.PI / 2), []);
  useEffect(() => () => (blobMaterial.dispose(), blobGeometry.dispose()), [blobMaterial, blobGeometry]);

  // Dev hooks only (`game/devtools.ts`): where a point of the world is on the screen, for the verify scripts.
  useEffect(() => {
    const v = new Vector3();
    probe.project = (x, y, z) => {
      v.set(x, y, z).project(camera);
      const r = canvas.getBoundingClientRect();
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
    };
    return () => void (probe.project = null);
  }, [camera, canvas]);

  // Zoom: mouse wheel and two-finger pinch on the canvas (`lib/zoom-gestures.ts`), only while nothing is open
  // over the village. The scene is ready from here on: the line that says how to walk starts counting.
  useEffect(() => {
    const vila = () => useVila.getState();
    vila().sceneUp();
    return attachZoomGestures(canvas, window, {
      idle: () => vila().panel.kind === "none" && vila().menu === null,
      zoomBy: (factor) => vila().zoomBy(factor),
      stopWalk: () => vila().setTarget(null),
    });
  }, [canvas]);

  useFrame(({ clock: three }, frameDt) => {
    const g = root.current;
    if (!g) return;
    const s = useVila.getState();
    const c = clock.current;
    const b = sim.body;

    // ---- simulation: fixed steps, independent of the display refresh rate. An open panel pauses the walk;
    // the game menu does not (`walkRoute`).
    const route = walkRoute(s);
    c.acc += Math.min(frameDt, 0.1);
    while (c.acc >= STEP) {
      c.acc -= STEP;
      c.px = b.x;
      c.pz = b.z;
      c.pyaw = b.yaw;
      const r = stepWalk(b, route, field, colliders);
      if (r.targetDone) s.setTarget(null);
      if (r.step) {
        events.emit({ type: "step", x: b.x, z: b.z, yaw: b.yaw, left: b.leftFoot, surface: surfaceAt(b.x, b.z), speed: Math.hypot(b.vx, b.vz) });
      }
      // Gifts: collected by proximity ("explore" track). Remaining gifts vanish once the mission is done.
      const progress = useVila.getState().progress;
      if (!progress.completed["explore-gifts"] && !s.missionClaims["explore-gifts"]) {
        for (const gift of GIFTS) {
          if (progress.seen[`explore-gifts:${gift.id}`]) continue;
          if (Math.hypot(gift.x - b.x, gift.z - b.z) >= GIFT_RADIUS) continue;
          events.emit({ type: "gift", x: gift.x, z: gift.z });
          s.record("explore-gifts", gift.id);
        }
      }
      // Quest pickups and the tree visit (PROPOSTA quests-v1): only while their quest is active.
      {
        for (const spawn of QUEST_SPAWNS) {
          if (progress.seen[`${spawn.questId}:${spawn.id}`] || questState(progress, spawn.questId) !== "active") continue;
          if (Math.hypot(spawn.x - b.x, spawn.z - b.z) >= GIFT_RADIUS) continue;
          events.emit({ type: "gift", x: spawn.x, z: spawn.z });
          s.record(spawn.questId, spawn.id);
          const { count, target } = questProgress(useVila.getState().progress, spawn.questId);
          s.notify(`${QUESTS.find((q) => q.id === spawn.questId)?.objectName ?? "Item"} recolhido (${count}/${target})`);
        }
        if (
          questState(progress, "tree-promise-visit") === "active" &&
          !progress.seen["tree-promise-visit:tree"] &&
          Math.hypot(b.x, b.z) < TREE_RADIUS + INTERACT_DISTANCE
        ) {
          s.record("tree-promise-visit", "tree");
          s.notify("Você visitou a grande árvore · Volte a Dona Guida.");
        }
      }
      {
        for (const spawn of STORY_WORLD.spawns) {
          if (progress.seen[`${spawn.questId}:${spawn.id}`] || questStateIn(STORY_CATALOG, progress, spawn.questId) !== "active") continue;
          if (Math.hypot(spawn.x - b.x, spawn.z - b.z) >= GIFT_RADIUS) continue;
          events.emit({ type: "gift", x: spawn.x, z: spawn.z });
          s.record(spawn.questId, spawn.id);
          const { count, target } = questProgressIn(STORY_CATALOG, useVila.getState().progress, spawn.questId);
          s.notify(`${STORY_CATALOG.quests.find((q) => q.id === spawn.questId)?.objectName ?? "Item"} recolhido (${count}/${target})`);
        }
      }
    }

    // ---- render pose: interpolate between the last two steps (smooth at any refresh rate).
    const alpha = c.acc / STEP;
    const pose = sim.pose;
    pose.x = c.px + (b.x - c.px) * alpha;
    pose.z = c.pz + (b.z - c.pz) * alpha;
    pose.yaw = c.pyaw + (b.yaw - c.pyaw) * alpha;
    pose.speed = Math.hypot(b.vx, b.vz);
    g.position.set(pose.x, 0, pose.z);
    g.rotation.y = pose.yaw;

    // ---- walk cycle: driven by distance (feet never skate), breathing when idle.
    const dt = Math.min(frameDt, 0.05);
    const run = Math.min(pose.speed / MOTION.maxSpeed, 1);
    c.walk += (pose.speed * dt) / MOTION.stride * Math.PI;
    const accel = (pose.speed - c.speed) / Math.max(dt, 1e-3);
    c.speed = pose.speed;
    c.lean += (Math.max(-0.12, Math.min(0.2, 0.1 * run + accel * 0.006)) - c.lean) * (1 - Math.exp(-10 * dt));
    const swing = walkSwing(c.walk, run);
    const [legL, legR, armL, armR] = limbs.current;
    if (legL && legR && armL && armR) {
      legL.rotation.x = swing;
      legR.rotation.x = -swing;
      armL.rotation.x = -swing * 0.8;
      armR.rotation.x = swing * 0.8;
    }
    // The whole figure bobs (feet leave the ground at mid-stride) and leans like a toy about its feet.
    const lift = walkLift(c.walk, run);
    if (rig.current) {
      rig.current.position.y = lift;
      rig.current.rotation.x = c.lean;
    }
    if (torso.current) {
      const breathe = (1 - run) * Math.sin(three.elapsedTime * 2.2) * 0.012 * U.uMotion.value;
      torso.current.scale.set(1, 1 + breathe, 1);
    }
    if (head.current) {
      const turn = s.nearby ? 0.08 : 0;
      head.current.rotation.y = Math.sin(three.elapsedTime * 0.6) * 0.05 * (1 - run) + turn;
      head.current.rotation.x = Math.sin(three.elapsedTime * 1.1) * 0.02 * (1 - run);
    }
    for (let i = 0; i < parts.attachments.length; i++) {
      const a = parts.attachments[i]!;
      const g = attachments.current[i];
      if (!g) continue;
      const [px, py, pz] = a.pivot;
      const baseY = a.parent === "head" ? py - parts.rig.headY : py;
      const t = three.elapsedTime;
      let x = px, y = baseY, z = pz, rx = 0, ry = 0, rz = 0;
      if (a.animation === "float") y += Math.sin(t * 1.6 + a.phase) * 0.06;
      else if (a.animation === "spin") ry = t * 0.9;
      else if (a.animation === "orbit") {
        x += Math.sin(t * 0.8 + a.phase) * 0.18;
        z += Math.cos(t * 0.8 + a.phase) * 0.18;
        y += Math.sin(t * 1.3 + a.phase) * 0.05;
        ry = t * 1.2;
      } else if (a.animation === "flap") rz = Math.sin(t * 2.4 + a.phase) * 0.35 * (a.mirror ? -1 : 1);
      else if (a.animation === "wave") {
        rx = Math.sin(t * 2 + a.phase) * 0.18;
        rz = Math.sin(t * 1.4 + a.phase) * 0.08 * (a.mirror ? -1 : 1);
      } else if (a.animation === "swing") rx = Math.sin(t * 1.8 + a.phase) * 0.25;
      g.position.set(x, y, z);
      g.rotation.set(rx, ry, rz);
    }
    if (blob.current) {
      blob.current.scale.setScalar(1 - lift * 1.5);
      blobMaterial.uniforms.uOpacity.value = (shadows ? 0.2 : 0.34) * (1 - lift * 2);
    }

    // ---- closest interaction (`game/nearby.ts`): one target, one action button. A residential plot is offered
    // only standing still, and the target on offer is held across the edge of its reach.
    // A character of the village that stands within talking reach comes last (IMPL-0025).
    near.current = pickNearby(
      pose.x,
      pose.z,
      pose.speed,
      true,
      useVila.getState().progress,
      near.current,
      lifeNear(pose.x, pose.z, near.current),
      STORY_NEARBY,
      storyNpcs
    );
    s.setNearby(near.current);

    // ---- see-through tint: shown while the camera cannot see the avatar's chest or head, and held for a moment
    // after it is seen again. Looked at again only when the avatar or the camera has moved: never while both are
    // at rest, and never in the sky view, which does not draw it (the next frame out of that view looks afresh).
    const h = hidden.current;
    const eye = camera.position;
    if (s.skyView) {
      h.x = Infinity;
      h.on = false;
      h.at = -Infinity;
    } else if (Math.abs(pose.x - h.x) + Math.abs(pose.z - h.z) > LOOK_AGAIN || Math.abs(eye.x - h.cx) + Math.abs(eye.y - h.cy) + Math.abs(eye.z - h.cz) > CAMERA_MOVED) {
      h.x = pose.x;
      h.z = pose.z;
      h.cx = eye.x;
      h.cy = eye.y;
      h.cz = eye.z;
      h.on = avatarHidden(occluders, eye.x, eye.y, eye.z, pose.x, pose.z);
    }
    const now = three.elapsedTime * 1000;
    if (h.on) h.at = now;
    const show = seeThroughShown(h.on, now, h.at);
    for (const o of outline.current) if (o && o.visible !== show) o.visible = show;
    sim.view.seeThrough = show;

    // ---- camera: eased follow with a small look-ahead along the velocity.
    ahead.lerp(goal.set(b.vx, 0, b.vz).multiplyScalar(LOOK_AHEAD * U.uMotion.value), 1 - Math.exp(-3 * dt));
    look.set(pose.x, 1, pose.z).add(ahead);
    const k = 1 - Math.exp(-(s.skyView ? 2 : 4) * dt);
    if (s.skyView) {
      // Where a building stands on the low view, the camera rises over the roofs (looked at once per spot).
      const v = sky.current;
      if (Math.abs(pose.x - v.x) + Math.abs(pose.z - v.z) > LOOK_AGAIN) {
        v.x = pose.x;
        v.z = pose.z;
        v.offset = clearSkyOffset(buildings, pose.x, pose.z, SKY_OFFSETS, SKY_LOOK);
      }
      goal.set(look.x + v.offset.x, look.y + v.offset.y, look.z + v.offset.z);
      sim.view.skyHeight = v.offset.y;
    } else {
      goal.copy(look).addScaledVector(CAMERA_OFFSET, fit * s.zoom);
      sim.view.skyHeight = 0;
    }
    camera.position.lerp(goal, k);
    // The aim point eases too, so switching views pans smoothly instead of snapping.
    aim.lerp(s.skyView ? goal.set(look.x + SKY_LOOK.x, look.y + SKY_LOOK.y, look.z + SKY_LOOK.z) : look, k);
    camera.lookAt(aim);
  });

  const limb = (i: number) => (el: Group | null) => void (limbs.current[i] = el);
  /** The see-through tint of one part: a second drawing of the same voxels, inside the part's own animated group. */
  const ghost = (i: number, voxels: Voxel[]) => (
    <group ref={(el) => void (outline.current[i] = el)} visible={false}>
      <Voxels voxels={voxels} size={parts.size} material={SEE_THROUGH} castShadow={false} />
    </group>
  );
  const skinProps = fullSkin
    ? { skin: true, emissive: fullSkin.emissive, glow: fullSkin.glow }
    : {};
  const attachment = (a: AvatarAttachment, i: number) => (
    <group
      key={a.id}
      ref={(el) => void (attachments.current[i] = el)}
      position={[a.pivot[0], a.pivot[1] - (a.parent === "head" ? parts.rig.headY : 0), a.pivot[2]]}
    >
      <Voxels voxels={a.voxels} size={a.size} {...skinProps} />
    </group>
  );
  return (
    <>
      <group ref={root} position={[sim.pose.x, 0, sim.pose.z]}>
        <group ref={rig} scale={fullSkin ? 1 : HEIGHT_SCALE[appearance.height]}>
          <group ref={torso}>
            <Voxels voxels={parts.torso} size={parts.size} {...skinProps} />
            {ghost(0, parts.torso)}
            <group ref={head} position={[0, parts.rig.headY, 0]}>
              <Voxels voxels={parts.head} size={parts.size} {...skinProps} />
              {ghost(1, parts.head)}
              {parts.attachments.map((a, i) => (a.parent === "head" ? attachment(a, i) : null))}
            </group>
            <group ref={limb(2)} position={[parts.rig.armLX, parts.rig.shoulderY, 0]}>
              <Voxels voxels={parts.armL} size={parts.size} {...skinProps} />
              {ghost(2, parts.armL)}
            </group>
            <group ref={limb(3)} position={[parts.rig.armRX, parts.rig.shoulderY, 0]}>
              <Voxels voxels={parts.armR} size={parts.size} {...skinProps} />
              {ghost(3, parts.armR)}
            </group>
            {parts.attachments.map((a, i) => (a.parent === "torso" ? attachment(a, i) : null))}
          </group>
          <group ref={limb(0)} position={[parts.rig.legLX, parts.rig.hipY, 0]}>
            <Voxels voxels={parts.legL} size={parts.size} {...skinProps} />
            {ghost(4, parts.legL)}
          </group>
          <group ref={limb(1)} position={[parts.rig.legRX, parts.rig.hipY, 0]}>
            <Voxels voxels={parts.legR} size={parts.size} {...skinProps} />
            {ghost(5, parts.legR)}
          </group>
        </group>
        <mesh ref={blob} geometry={blobGeometry} material={blobMaterial} position-y={0.03} renderOrder={1} />
      </group>
      <SkinEffects preset={fullSkin?.vfx ?? "none"} />
    </>
  );
}
