/** Per-skin particles and ground trail (IMPL-0038): one aura cloud and one short trail, no per-particle CPU work. */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Points, PointsMaterial } from "three";

import type { SkinVfx } from "@vila/shared/game/full-skins";

import { useSkins } from "../game/skins";
import { remotes, useNet } from "../net/multiplayer";
import { ROOM_CAPACITY } from "@vila/shared/net/protocol";
import { sim } from "../game/sim";
import { U } from "./environment/materials";

export const VFX_STYLE: Record<Exclude<SkinVfx, "none">, { colors: string[]; size: number; rise: number; radius: number }> = {
  sparks: { colors: ["#E6B765", "#7C9A78", "#FFF9ED"], size: 0.055, rise: 1.2, radius: 0.55 },
  gold_sparks: { colors: ["#E6B765", "#9E3B3B", "#FFF9ED"], size: 0.06, rise: 1.3, radius: 0.6 },
  snow: { colors: ["#F3F5F7", "#A9D6EA", "#DCE7F0"], size: 0.05, rise: 0.8, radius: 0.7 },
  frost: { colors: ["#A9D6EA", "#6FB7FF", "#F3F5F7"], size: 0.045, rise: 0.9, radius: 0.65 },
  stardust: { colors: ["#E6B765", "#B58CFF", "#6FB7FF", "#FFF9ED"], size: 0.05, rise: 1.4, radius: 0.75 },
};

const COUNT = 10;
const TRAIL = 12;
const tmpColor = new Color();

export function SkinEffects({ preset }: { preset: SkinVfx }) {
  const style = preset === "none" ? null : VFX_STYLE[preset];
  const aura = useRef<Points>(null);
  const trail = useRef<Points>(null);
  const history = useRef<Array<{ x: number; z: number }>>([]);
  const geometry = useMemo(() => {
    if (!style) return null;
    const positions = new Float32Array(COUNT * 3);
    const colors = new Float32Array(COUNT * 3);
    const c = new Color();
    for (let i = 0; i < COUNT; i++) {
      c.set(style.colors[i % style.colors.length]!);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(positions, 3));
    g.setAttribute("color", new BufferAttribute(colors, 3));
    return g;
  }, [style]);
  const trailGeometry = useMemo(() => {
    if (!style) return null;
    const positions = new Float32Array(TRAIL * 3);
    const colors = new Float32Array(TRAIL * 3);
    const c = new Color();
    for (let i = 0; i < TRAIL; i++) {
      c.set(style.colors[i % style.colors.length]!);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(positions, 3));
    g.setAttribute("color", new BufferAttribute(colors, 3));
    return g;
  }, [style]);
  const material = useMemo(
    () => (style ? new PointsMaterial({ size: style.size, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, blending: AdditiveBlending }) : null),
    [style]
  );
  useEffect(() => () => (geometry?.dispose(), trailGeometry?.dispose(), material?.dispose()), [geometry, trailGeometry, material]);

  useFrame(({ clock }) => {
    if (!style || !geometry || !trailGeometry) return;
    const t = clock.elapsedTime;
    const motion = U.uMotion.value;
    const positions = geometry.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < COUNT; i++) {
      const phase = i * 2.399;
      const lift = ((t * style.rise + i * 0.37) % 1.6) - 0.2;
      positions.setXYZ(
        i,
        sim.pose.x + Math.cos(phase + t * 0.7 * motion) * style.radius,
        0.25 + lift,
        sim.pose.z + Math.sin(phase + t * 0.7 * motion) * style.radius
      );
    }
    positions.needsUpdate = true;
    if (aura.current) aura.current.visible = motion > 0;

    const h = history.current;
    const last = h[h.length - 1];
    if (!last || Math.hypot(sim.pose.x - last.x, sim.pose.z - last.z) > 0.06) h.push({ x: sim.pose.x, z: sim.pose.z });
    if (h.length > TRAIL) h.shift();
    const tp = trailGeometry.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < TRAIL; i++) {
      const p = h[i] ?? h[h.length - 1] ?? { x: sim.pose.x, z: sim.pose.z };
      tp.setXYZ(i, p.x, 0.06, p.z);
    }
    tp.needsUpdate = true;
    if (trail.current) trail.current.visible = motion > 0 && h.length > 2;
  });

  if (!style) return null;
  return (
    <>
      <points ref={aura} geometry={geometry!} material={material!} frustumCulled={false} renderOrder={3} />
      <points ref={trail} geometry={trailGeometry!} material={material!} frustumCulled={false} renderOrder={2} />
    </>
  );
}

export function RemoteSkinEffects() {
  const wears = useNet((s) => s.wears);
  const definitions = useSkins((s) => s.definitions);
  const points = useRef<Points>(null);
  const count = ROOM_CAPACITY * 6;
  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute("color", new BufferAttribute(new Float32Array(count * 3), 3));
    g.setDrawRange(0, 0);
    return g;
  }, [count]);
  const material = useMemo(
    () => new PointsMaterial({ size: 0.055, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, blending: AdditiveBlending }),
    []
  );
  useEffect(() => () => (geometry.dispose(), material.dispose()), [geometry, material]);

  useFrame(({ clock }) => {
    const list = [...remotes.values()];
    const positions = geometry.getAttribute("position") as BufferAttribute;
    const colors = geometry.getAttribute("color") as BufferAttribute;
    const c = tmpColor;
    let active = 0;
    const t = clock.elapsedTime;
    list.slice(0, ROOM_CAPACITY).forEach((r, slot) => {
      const skin = wears[r.lookKey]?.skin;
      const def = skin ? definitions[`${skin.slug}:${skin.hash}`] : null;
      const style = def && def.vfx !== "none" ? VFX_STYLE[def.vfx] : null;
      if (!style) return;
      for (let i = 0; i < 6; i++) {
        const phase = i * 2.1 + slot;
        positions.setXYZ(
          active,
          r.x + Math.cos(phase + t * 0.7) * style.radius,
          0.25 + ((t * style.rise + i * 0.31) % 1.6) - 0.2,
          r.z + Math.sin(phase + t * 0.7) * style.radius
        );
        c.set(style.colors[i % style.colors.length]!);
        colors.setXYZ(active, c.r, c.g, c.b);
        active++;
      }
    });
    positions.needsUpdate = true;
    colors.needsUpdate = true;
    geometry.setDrawRange(0, active);
    if (points.current) points.current.visible = active > 0;
  });

  return <points ref={points} geometry={geometry} material={material} frustumCulled={false} renderOrder={3} />;
}
