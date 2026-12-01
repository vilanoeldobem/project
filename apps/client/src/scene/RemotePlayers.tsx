import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BufferGeometry, CircleGeometry, type InstancedMesh, Matrix4, type Mesh, MeshBasicMaterial, Quaternion, Vector3 } from "three";

import type { FullSkinDefinition, FullSkinRef } from "@vila/shared/game/full-skins";
import { MOTION } from "@vila/shared/game/motion";
import { ROOM_CAPACITY } from "@vila/shared/net/protocol";

import { remotes, sampleRemotes, useNet, type Wear } from "../net/multiplayer";
import { useSkins } from "../game/skins";
import type { SkinSummary } from "../lib/api";
import { avatarParts, fullSkinRig, walkLift, walkSwing, type AvatarAttachment, type AvatarRig } from "./models";
import { mergeRemoteAvatars, remoteMaterials, remoteTexture, writePart } from "./remoteAvatars";
import { U } from "./environment/materials";
import { voxelGeometries } from "./Voxels";
import { RemoteSkinEffects } from "./SkinEffects";

/** Six base rows, then up to three attachments; the order is the float-texture row contract. */
const BASE = ["head", "torso", "legL", "legR", "armL", "armR"] as const;
const ATTACHMENT_ROWS = 6;

const local = new Matrix4();
const rot = new Matrix4();
const rotY = new Matrix4();
const root = new Matrix4();
const torsoM = new Matrix4();
const headM = new Matrix4();
const out = new Matrix4();
const q = new Quaternion();
const up = new Vector3(0, 1, 0);
const one = new Vector3(1, 1, 1);
const pos = new Vector3();

export type CachedAvatar = { list: Array<Array<BufferGeometry | null>>; rig: AvatarRig };

/** Releases every geometry cached for one avatar; the cache owns them once built. */
export function disposeAvatar({ list }: CachedAvatar): void {
  for (const roles of list) for (const g of roles) g?.dispose();
}

/** Drops and disposes every cached avatar the current roster no longer uses. */
export function retainAvatars(cache: Map<string, CachedAvatar>, used: ReadonlySet<string>): void {
  for (const [cacheKey, cached] of cache) {
    if (used.has(cacheKey)) continue;
    disposeAvatar(cached);
    cache.delete(cacheKey);
  }
}

/** The reference a remote may ask the API for: an exact catalogue-published slug+hash; natives never fetch. */
function catalogSkinRef(skin: FullSkinRef | null, catalog: readonly SkinSummary[]): FullSkinRef | null {
  if (!skin || skin.hash === "native") return null;
  return catalog.some((summary) => summary.slug === skin.slug && summary.assetHash === skin.hash) ? skin : null;
}

/** The asset a remote still needs: published exactly, not already loaded, and not failed before. */
export function remoteAssetToLoad(
  skin: FullSkinRef | null,
  catalog: readonly SkinSummary[],
  definitions: Readonly<Record<string, unknown>>,
  failed: ReadonlySet<string>
): FullSkinRef | null {
  const allowed = catalogSkinRef(skin, catalog);
  if (!allowed) return null;
  const at = `${allowed.slug}:${allowed.hash}`;
  return definitions[at] || failed.has(at) ? null : allowed;
}

/**
 * Other visitors (IMPL-0008/0038): every remote is a slot of one merged mesh whose six body rows and three
 * attachment rows read their matrices from a float texture. One scene draw, one shadow draw and one instanced
 * contact shadow whatever the number of looks or skins.
 */
export function RemotePlayers() {
  const wears = useNet((s) => s.wears);
  const catalog = useSkins((s) => s.catalog);
  const definitions = useSkins((s) => s.definitions);
  const loadDefinition = useSkins((s) => s.loadDefinition);
  const mesh = useRef<Mesh>(null);
  const blobs = useRef<InstancedMesh>(null);
  const blob = useMemo(() => new CircleGeometry(0.5, 16).rotateX(-Math.PI / 2), []);
  const blobMaterial = useMemo(() => new MeshBasicMaterial({ color: "#1f2a3d", transparent: true, opacity: 0.22, depthWrite: false }), []);
  useEffect(() => () => (blob.dispose(), blobMaterial.dispose()), [blob, blobMaterial]);
  const last = useRef(new Map<number, { x: number; z: number }>());

  const batch = useMemo(() => {
    const texture = remoteTexture(ROOM_CAPACITY);
    return { texture, ...remoteMaterials(texture), geometry: new BufferGeometry(), roster: "", rigs: [] as AvatarRig[] };
  }, []);
  /** Role geometries and rig of each distinct look+skin mode, meshed once. */
  const parts = useMemo(() => new Map<string, CachedAvatar>(), []);
  const failedAssets = useRef(new Set<string>());
  useEffect(
    () => () => {
      batch.geometry.dispose();
      batch.texture.dispose();
      batch.surface.dispose();
      batch.depth.dispose();
      for (const cached of parts.values()) disposeAvatar(cached);
      parts.clear();
    },
    [batch, parts]
  );

  // Load any custom asset worn by a remote visitor; the definition store update rebuilds the merged mesh.
  // Only a slug+hash the catalogue published is requested, and a failed asset is remembered until the page reloads.
  useEffect(() => {
    for (const wear of Object.values(wears)) {
      const allowed = remoteAssetToLoad(wear.skin, catalog, definitions, failedAssets.current);
      if (!allowed) continue;
      const at = `${allowed.slug}:${allowed.hash}`;
      void loadDefinition(allowed.slug, allowed.hash).then(
        (def) => { if (!def) failedAssets.current.add(at); },
        () => failedAssets.current.add(at)
      );
    }
  }, [wears, catalog, definitions, loadDefinition]);

  const definitionOf = (skin: FullSkinRef | null): FullSkinDefinition | null =>
    skin ? definitions[`${skin.slug}:${skin.hash}`] ?? null : null;

  /** Builds the nine role lists and rig for one slot; a custom asset not loaded yet falls back to the ordinary body. */
  const build = (wear: Wear | undefined, def: FullSkinDefinition | null): CachedAvatar => {
    const rig = def ? fullSkinRig(def) : avatarParts(wear?.look);
    const roles = def ? { emissive: def.emissive, glow: def.glow } : {};
    const list: Array<Array<BufferGeometry | null>> = BASE.map((part) => voxelGeometries(rig[part], rig.size, roles));
    for (const a of rig.attachments) list.push(voxelGeometries(a.voxels, a.size, roles));
    while (list.length < ATTACHMENT_ROWS + 3) list.push([]);
    return { list: list.slice(0, ATTACHMENT_ROWS + 3), rig };
  };

  /** Rebuilds the merged geometry for the remotes in `slots` order (on join, leave, look, skin or asset change). */
  const rebuild = (slots: ReadonlyArray<{ lookKey: string }>) => {
    const used = new Set<string>();
    const geometries: Array<Array<Array<BufferGeometry | null>>> = [];
    const rigs: AvatarRig[] = [];
    for (const r of slots) {
      const wear = wears[r.lookKey];
      const def = definitionOf(wear?.skin ?? null);
      const cacheKey = `${r.lookKey}:${def ? "s" : "b"}`;
      used.add(cacheKey);
      let cached = parts.get(cacheKey);
      if (!cached) {
        cached = build(wear, def);
        parts.set(cacheKey, cached);
      }
      geometries.push(cached.list);
      rigs.push(cached.rig);
    }
    retainAvatars(parts, used);
    batch.rigs = rigs;
    batch.geometry.dispose();
    batch.geometry = mergeRemoteAvatars(geometries);
    if (mesh.current) mesh.current.geometry = batch.geometry;
  };

  useFrame(({ clock }) => {
    sampleRemotes();
    const slots = [...remotes.values()].slice(0, ROOM_CAPACITY);
    const roster = slots
      .map((r) => `${r.id}:${r.lookKey}:${definitionOf(wears[r.lookKey]?.skin ?? null) ? 1 : 0}`)
      .join(",");
    if (roster !== batch.roster) (batch.roster = roster), rebuild(slots);
    const data = batch.texture.image.data as Float32Array;
    const t = clock.elapsedTime;
    const motion = U.uMotion.value;
    slots.forEach((r, slot) => {
      const rig = batch.rigs[slot];
      if (!rig) return;
      const prev = last.current.get(r.id);
      const moved = prev ? Math.hypot(r.x - prev.x, r.z - prev.z) : 0;
      if (prev) (prev.x = r.x), (prev.z = r.z);
      else last.current.set(r.id, { x: r.x, z: r.z });
      r.walk += (moved / MOTION.stride) * Math.PI;
      const run = Math.min(r.speed / MOTION.maxSpeed, 1);
      const swing = walkSwing(r.walk, run);
      root.compose(pos.set(r.x, walkLift(r.walk, run), r.z), q.setFromAxisAngle(up, r.yaw), one);

      const breathe = (1 - run) * Math.sin(t * 2.2) * 0.012 * motion;
      const torsoScale = 1 + breathe;
      torsoM.copy(root).multiply(local.makeScale(1, torsoScale, 1));
      writePart(data, slot, 1, torsoM);

      const nod = Math.sin(t * 0.6) * 0.05 * (1 - run);
      const nodX = Math.sin(t * 1.1) * 0.02 * (1 - run);
      headM.copy(root)
        .multiply(local.makeTranslation(0, rig.rig.headY, 0))
        .multiply(rotY.makeRotationY(nod))
        .multiply(rot.makeRotationX(nodX));
      writePart(data, slot, 0, headM);

      const legs = [
        [rig.rig.legLX, 1],
        [rig.rig.legRX, -1],
      ] as const;
      legs.forEach(([x, sign], i) => {
        local.makeTranslation(x, rig.rig.hipY, 0).multiply(rot.makeRotationX(swing * sign));
        writePart(data, slot, 2 + i, out.multiplyMatrices(root, local));
      });
      const arms = [
        [rig.rig.armLX, -0.8],
        [rig.rig.armRX, 0.8],
      ] as const;
      arms.forEach(([x, sign], i) => {
        local.makeTranslation(x, rig.rig.shoulderY, 0).multiply(rot.makeRotationX(swing * sign));
        out.multiplyMatrices(torsoM, local);
        writePart(data, slot, 4 + i, out);
      });

      const parentOf = (a: AvatarAttachment) => (a.parent === "head" ? headM : torsoM);
      rig.attachments.slice(0, 3).forEach((a, i) => {
        const [px, py, pz] = a.pivot;
        const baseY = a.parent === "head" ? py - rig.rig.headY : py;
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
        local.makeTranslation(x, y, z)
          .multiply(rot.makeRotationX(rx))
          .multiply(rotY.makeRotationY(ry))
          .multiply(rot.makeRotationZ(rz));
        out.multiplyMatrices(parentOf(a), local);
        writePart(data, slot, ATTACHMENT_ROWS + i, out);
      });

      blobs.current?.setMatrixAt(slot, out.makeTranslation(r.x, 0.03, r.z));
    });
    for (const id of last.current.keys()) if (!remotes.has(id)) last.current.delete(id);
    batch.texture.needsUpdate = true;
    if (mesh.current) mesh.current.visible = slots.length > 0;
    if (blobs.current) {
      blobs.current.count = slots.length;
      blobs.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <mesh
        ref={mesh}
        geometry={batch.geometry}
        material={batch.surface}
        customDepthMaterial={batch.depth}
        castShadow
        frustumCulled={false}
        visible={false}
      />
      <instancedMesh ref={blobs} args={[blob, blobMaterial, ROOM_CAPACITY]} frustumCulled={false} renderOrder={1} />
      <RemoteSkinEffects />
    </>
  );
}
