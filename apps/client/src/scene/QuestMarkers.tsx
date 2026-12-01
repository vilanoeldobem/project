/** Small voxel quest symbols above NPCs. All copies of one state share two instanced draw calls. */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { DynamicDrawUsage, type InstancedMesh, Object3D } from "three";

import { type Progress } from "@vila/shared/game/progress";
import { NPCS, PALETTE as P } from "@vila/shared/game/world";
import { catalogFor, npcOpenIn, openBooksIn } from "@vila/shared/game/quests-v2/catalog";
import { worldStatesIn } from "@vila/shared/game/quests-v2/states";
import { STORY_WORLD } from "@vila/shared/game/quests-v2/world";

import { npcMarkerStates, type NpcMarker } from "../game/npc-markers";
import { sim } from "../game/sim";
import { useVila } from "../game/store";
import { lightsMaterial, solidMaterial, U } from "./environment/materials";
import type { Voxel } from "./models";
import { voxelGeometries } from "./Voxels";

const SIZE = 0.18;
const HEIGHT = 6.4;
const RADIUS = 28; // Match the nearby NPC name labels.
const SYMBOLS = ["!", "...", "?"] as const;
const CATALOG = catalogFor(true, true);

type Point = readonly [number, number];
type Placement = { x: number; z: number };

const GLYPHS: Record<NpcMarker, readonly Point[]> = {
  "!": [[0, 6], [0, 5], [0, 4], [0, 3], [0, 2], [0, 0]],
  "...": [[-3, 2], [-2, 2], [-3, 3], [-2, 3], [0, 2], [1, 2], [0, 3], [1, 3], [3, 2], [4, 2], [3, 3], [4, 3]],
  "?": [[-2, 5], [-1, 6], [0, 6], [1, 6], [2, 5], [2, 4], [1, 3], [0, 2], [0, 0]],
};

const COLORS: Record<NpcMarker, { face: string; light: string }> = {
  "!": { face: P.gold, light: P.window },
  "...": { face: P.bulbBlue, light: P.ice },
  "?": { face: P.bulbGreen, light: P.cream },
};

/** A one-voxel-deep dark rim keeps the glyph legible against snow, sky and lit buildings. */
function symbolVoxels(kind: NpcMarker): Voxel[] {
  const outline = new Set<string>();
  for (const [x, y] of GLYPHS[kind]) {
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) outline.add(`${x + dx},${y + dy}`);
  }
  const voxels: Voxel[] = [...outline].map((cell) => {
    const [x, y] = cell.split(",").map(Number);
    return [x, y - 3, -1, P.pine] as Voxel;
  });
  GLYPHS[kind].forEach(([x, y], i) => {
    const accent = kind === "?" ? i < 5 : kind === "..." ? x === 0 || x === 1 : y === 0 || y === 5;
    voxels.push([x, y - 3, 0, accent ? COLORS[kind].light : COLORS[kind].face]);
  });
  return voxels;
}

function MarkerInstances({ kind, positions }: { kind: NpcMarker; positions: readonly Placement[] }) {
  const solid = useRef<InstancedMesh>(null);
  const lit = useRef<InstancedMesh>(null);
  const transform = useMemo(() => new Object3D(), []);
  const geometries = useMemo(() => voxelGeometries(symbolVoxels(kind), SIZE, { emissive: [COLORS[kind].light], ao: false }), [kind]);
  useEffect(() => () => geometries.forEach((g) => g?.dispose()), [geometries]);
  useEffect(() => {
    solid.current?.instanceMatrix.setUsage(DynamicDrawUsage);
    lit.current?.instanceMatrix.setUsage(DynamicDrawUsage);
  }, [geometries]);

  useFrame(({ camera, clock }) => {
    const body = solid.current;
    if (!body) return;
    const glow = lit.current;
    const motion = U.uMotion.value;
    let visible = 0;
    positions.forEach(({ x, z }) => {
      if (Math.hypot(sim.pose.x - x, sim.pose.z - z) > RADIUS) return;
      const phase = x * 0.43 + z * 0.29;
      const t = clock.elapsedTime;
      const bob = kind === "!" ? 0.12 * Math.sin(t * 2.5 + phase) : kind === "?" ? 0.05 * Math.sin(t * 1.8 + phase) : 0;
      const drift = kind === "..." ? 0.09 * Math.sin(t * 1.5 + phase) : 0;
      const pulse = kind === "?" ? 1 + 0.08 * Math.sin(t * 2 + phase) * motion : 1;
      transform.position.set(x + drift * motion, HEIGHT + bob * motion, z);
      transform.quaternion.copy(camera.quaternion);
      transform.scale.setScalar(pulse);
      transform.updateMatrix();
      body.setMatrixAt(visible, transform.matrix);
      glow?.setMatrixAt(visible, transform.matrix);
      visible++;
    });
    body.count = visible;
    body.visible = visible > 0;
    if (glow) {
      glow.count = visible;
      glow.visible = visible > 0;
    }
    body.instanceMatrix.needsUpdate = true;
    if (glow) glow.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      {geometries[0] && <instancedMesh ref={solid} args={[geometries[0], solidMaterial, positions.length]} frustumCulled={false} />}
      {geometries[1] && <instancedMesh ref={lit} args={[geometries[1], lightsMaterial, positions.length]} frustumCulled={false} />}
    </>
  );
}

function visibleQuestNpcs(progress: Progress) {
  const books = openBooksIn(CATALOG, progress);
  const states = worldStatesIn(CATALOG, progress);
  const story = STORY_WORLD.npcs.filter((npc) => npcOpenIn(npc, books) && (!npc.requires || npc.requires.every((state) => states.has(state))));
  const storyIds = new Set(story.map((npc) => npc.id));
  return [...NPCS.filter((npc) => !storyIds.has(npc.id)), ...story];
}

/** Symbols remain visible by shape and by the existing text prefix, never by colour alone. */
export function QuestMarkers() {
  const progress = useVila((s) => s.progress);
  const positions = useMemo(() => {
    const npcs = visibleQuestNpcs(progress);
    const states = npcMarkerStates(npcs, CATALOG, progress);
    const grouped: Record<NpcMarker, Placement[]> = { "!": [], "...": [], "?": [] };
    npcs.forEach((npc) => {
      const marker = states.get(npc.id);
      if (marker) grouped[marker].push({ x: npc.x, z: npc.z });
    });
    return grouped;
  }, [progress]);
  return <>{SYMBOLS.map((kind) => positions[kind].length > 0 && <MarkerInstances key={kind} kind={kind} positions={positions[kind]} />)}</>;
}
