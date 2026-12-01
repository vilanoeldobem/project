/**
 * Dev-only model gallery (`?gallery`, localhost/dev builds; IMPL-0010): every generator of a category at
 * eight seeds, turning slowly, with voxel/face counts against the budget and live render stats.
 * Lazy-loaded, so production players never download it.
 */
import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Group } from "three";

import { RenderStats } from "../scene/RenderStats";
import { perf } from "../scene/perf";
import { BUDGETS, measure } from "../scene/gen/budget";
import { byCategory } from "../scene/gen/catalog";
import type { Category, GenModel, Generator } from "../scene/gen/types";
import { refineBuilding } from "../scene/gen/refine";
import { Voxels } from "../scene/Voxels";
import { NATIVE_FULL_SKINS, type FullSkinDefinition } from "@vila/shared/game/full-skins";
import { fullSkinRig } from "../scene/models";

const CATEGORIES: Array<Category | "skins"> = ["props", "saga", "houses", "civic", "characters", "animals", "cosmetics", "skins"];
const SEEDS = Array.from({ length: 8 }, (_, i) => `gallery-${i}`);
const SPACING = 3.6;

function Turntable({ children, x, z }: { children: React.ReactNode; x: number; z: number }) {
  const ref = useRef<Group>(null);
  useFrame((_, dt) => void (ref.current && (ref.current.rotation.y += dt * 0.4)));
  return (
    <group ref={ref} position={[x, 0, z]}>
      {children}
    </group>
  );
}

/** Scale that fits a model's largest extent into a gallery cell (tiny animals are enlarged for review). */
function fit(m: GenModel) {
  let span = 0;
  for (const axis of [0, 1, 2] as const) {
    let lo = Infinity, hi = -Infinity;
    for (const v of m.voxels) (lo = Math.min(lo, v[axis])), (hi = Math.max(hi, v[axis]));
    span = Math.max(span, (hi - lo + 1) * m.size);
  }
  return Math.min(2.5, 2.8 / Math.max(span, 1e-3));
}

function Row({ g, row }: { g: Generator; row: number }) {
  // Buildings are shown as the village draws them: refined (IMPL-0035).
  const models = useMemo(() => SEEDS.map((s) => (g.category === "houses" || g.category === "civic" ? refineBuilding(g.generate(s)) : g.generate(s))), [g]);
  return (
    <>
      {models.map((m, i) => (
        <Turntable key={i} x={(i - (SEEDS.length - 1) / 2) * SPACING} z={row * SPACING}>
          <group scale={fit(m)}>
            <Voxels voxels={m.voxels} size={m.size} emissive={m.emissive} glow={m.glow} sway={m.sway} idle={m.idle} ao={m.ao} />
          </group>
        </Turntable>
      ))}
    </>
  );
}

function SkinModel({ def }: { def: FullSkinDefinition }) {
  const rig = useMemo(() => fullSkinRig(def), [def]);
  const props = { skin: true, emissive: def.emissive, glow: def.glow };
  return (
    <>
      <group position={[0, rig.rig.headY, 0]}><Voxels voxels={rig.head} size={rig.size} {...props} /></group>
      <group><Voxels voxels={rig.torso} size={rig.size} {...props} /></group>
      <group position={[rig.rig.legLX, rig.rig.hipY, 0]}><Voxels voxels={rig.legL} size={rig.size} {...props} /></group>
      <group position={[rig.rig.legRX, rig.rig.hipY, 0]}><Voxels voxels={rig.legR} size={rig.size} {...props} /></group>
      <group position={[rig.rig.armLX, rig.rig.shoulderY, 0]}><Voxels voxels={rig.armL} size={rig.size} {...props} /></group>
      <group position={[rig.rig.armRX, rig.rig.shoulderY, 0]}><Voxels voxels={rig.armR} size={rig.size} {...props} /></group>
      {rig.attachments.map((a) => (
        <group key={a.id} position={a.pivot}><Voxels voxels={a.voxels} size={a.size} {...props} /></group>
      ))}
    </>
  );
}

function SkinRow({ focus }: { focus: string | null }) {
  const skins = focus ? NATIVE_FULL_SKINS.filter((skin) => skin.slug === focus) : NATIVE_FULL_SKINS;
  return (
    <>
      {skins.map((skin, i) => (
        <Turntable key={skin.slug} x={(i - (skins.length - 1) / 2) * SPACING} z={0}>
          <group scale={focus ? 1.3 : 0.9}><SkinModel def={skin} /></group>
        </Turntable>
      ))}
    </>
  );
}

export function Gallery() {
  const params = new URLSearchParams(location.search);
  const initial = params.get("cat") ?? "props";
  const focus = params.get("skin");
  const [cat, setCat] = useState<Category | "skins">(CATEGORIES.includes(initial as Category) ? (initial as Category) : "props");
  const gens = cat === "skins" ? [] : byCategory(cat);
  const rows = useMemo(
    () =>
      cat === "skins"
        ? (focus ? NATIVE_FULL_SKINS.filter((skin) => skin.slug === focus) : NATIVE_FULL_SKINS).map((skin) => {
            const counts = [...Object.values(skin.parts), ...skin.attachments.map((a) => a.voxels)]
              .map((part) => measure(part as never));
            return {
              g: { id: skin.slug, name: skin.name } as Generator,
              voxels: counts.reduce((n, c) => n + c.voxels, 0),
              faces: counts.reduce((n, c) => n + c.faces, 0),
            };
          })
        : gens.map((g) => {
            const counts = SEEDS.map((s) => measure(g.generate(s).voxels));
            return { g, voxels: Math.max(...counts.map((c) => c.voxels)), faces: Math.max(...counts.map((c) => c.faces)) };
          }),
    [cat, focus, gens]
  );
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000); // refresh the perf line
    return () => clearInterval(id);
  }, []);
  const depth = Math.max(1, cat === "skins" ? 1 : gens.length) * SPACING;
  // Frame the whole grid: distance follows the larger of its depth and its width.
  const reach = Math.max(depth, SEEDS.length * SPACING * 0.85);
  const single = cat === "skins" && Boolean(focus);
  const budget = cat === "skins" ? { voxels: 2200, faces: 500 } : BUDGETS[cat];
  return (
    <div className="gallery">
      <Canvas
        shadows
        camera={single ? { position: [0, 4.2, 12.5], fov: 35 } : { position: [3, reach * 0.75 + 5, depth / 2 + reach + 6], fov: 40 }}
        onCreated={({ camera }) => (single ? camera.lookAt(0, 2.1, 0) : camera.lookAt(3, 0, depth / 2 - SPACING / 2))}
      >
        <RenderStats maxDpr={1.5} />
        <color attach="background" args={["#DCE7F0"]} />
        <hemisphereLight args={["#F3F5F7", "#7184A1", 1.6]} />
        <directionalLight position={[8, 14, 10]} intensity={2.2} castShadow />
        {cat === "skins" ? <SkinRow focus={focus} /> : gens.map((g, i) => <Row key={g.id} g={g} row={i} />)}
      </Canvas>
      <aside className="gallery__panel">
        <nav>
          {CATEGORIES.map((c) => (
            <button key={c} className={`btn btn--chip${c === cat ? " is-on" : ""}`} onClick={() => setCat(c)}>
              {c}
            </button>
          ))}
        </nav>
        <table className="gallery__stats">
          <thead>
            <tr>
              <th>gerador</th>
              <th>voxels máx. / {budget.voxels}</th>
              <th>faces máx. / {budget.faces}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.g.id}>
                <td>{r.g.name}</td>
                <td>{r.voxels}</td>
                <td>{r.faces}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={3}>Ainda sem geradores nesta categoria.</td>
              </tr>
            )}
          </tbody>
        </table>
        <p className="gallery__perf">{`calls ${perf.calls} · tris ${perf.triangles} · frame p50 ${perf.p50.toFixed(1)} p95 ${perf.p95.toFixed(1)} ms`}</p>
      </aside>
    </div>
  );
}
