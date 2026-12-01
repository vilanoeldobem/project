/**
 * A flat portrait of the avatar, drawn from the same voxels the scene uses (P07/P13/P15): an oblique front
 * view, painter's order, one rect per voxel. No WebGL, no randomness, no time: the same look and appearance
 * always draw the same picture, so a test can read it.
 */
import { useMemo } from "react";

import { darkenHex, HEIGHT_SCALE, type Appearance } from "@vila/shared/game/appearance";
import type { Look } from "@vila/shared/game/cosmetics";
import type { FullSkinDefinition } from "@vila/shared/game/full-skins";
import { AVATAR_SIZE, avatarParts, fullSkinRig, type Voxel } from "../scene/models";

/** The camera steps diagonally: one voxel of depth shifts the drawing by this much on each axis. */
const DEPTH = 0.3;

type FigureVoxel = [number, number, number, string, number];

/** Body and limbs in base-avatar voxel units (legs at the hip, arms at the shoulder), each with its unit size. */
function figure(look: Look, appearance: Appearance, fullSkin?: FullSkinDefinition | null): FigureVoxel[] {
  const parts = fullSkin ? fullSkinRig(fullSkin) : avatarParts(look, appearance);
  const unit = parts.size / AVATAR_SIZE;
  const shift = (voxels: Voxel[], dx: number, dy: number, s = unit): FigureVoxel[] =>
    voxels.map(([x, y, z, c]) => [x * s + dx, y * s + dy, z * s, c, s]);
  const out: FigureVoxel[] = [
    ...shift(parts.head, 0, parts.rig.headY / AVATAR_SIZE),
    ...shift(parts.torso, 0, 0),
    ...shift(parts.legL, parts.rig.legLX / AVATAR_SIZE, parts.rig.hipY / AVATAR_SIZE),
    ...shift(parts.legR, parts.rig.legRX / AVATAR_SIZE, parts.rig.hipY / AVATAR_SIZE),
    ...shift(parts.armL, parts.rig.armLX / AVATAR_SIZE, parts.rig.shoulderY / AVATAR_SIZE),
    ...shift(parts.armR, parts.rig.armRX / AVATAR_SIZE, parts.rig.shoulderY / AVATAR_SIZE),
  ];
  for (const a of parts.attachments) {
    out.push(...shift(a.voxels, a.pivot[0] / AVATAR_SIZE, a.pivot[1] / AVATAR_SIZE, a.size / AVATAR_SIZE)
      .map(([x, y, z, c, s]) => [x, y, z + a.pivot[2] / AVATAR_SIZE, c, s] as FigureVoxel));
  }
  return out;
}

export function AvatarPortrait({
  look,
  appearance,
  fullSkin,
  size = 12,
  label,
}: {
  look: Look;
  appearance: Appearance;
  fullSkin?: FullSkinDefinition | null;
  /** Pixels per base-avatar voxel (before the base height scale). */
  size?: number;
  label: string;
}) {
  const drawing = useMemo(() => {
    const voxels = figure(look, appearance, fullSkin).map(([x, y, z, c, s]) => ({ x: x + DEPTH * z, y: -(y + DEPTH * z), z, c, s }));
    voxels.sort((a, b) => a.z - b.z || a.x - b.x || b.y - a.y);
    const xPositions = voxels.map((v) => v.x);
    const yPositions = voxels.map((v) => v.y);
    const minX = Math.min(...xPositions) - 1;
    const maxX = Math.max(...xPositions) + 1;
    const minY = Math.min(...yPositions) - 1;
    const maxY = Math.max(...yPositions) + 1;
    const viewWidth = maxX - minX;
    const viewHeight = maxY - minY;
    const scale = size * (fullSkin ? 1 : HEIGHT_SCALE[appearance.height]);
    return {
      rects: voxels.map((v) => ({ key: `${v.z}:${v.x}:${v.y}`, x: v.x, y: v.y, s: v.s, fill: v.c, stroke: darkenHex(v.c) })),
      viewBox: `${minX} ${minY} ${viewWidth} ${viewHeight}`,
      width: Math.round(viewWidth * scale),
      height: Math.round(viewHeight * scale),
    };
  }, [look, appearance, fullSkin, size]);

  return (
    <svg className="avatar-portrait" role="img" aria-label={label} viewBox={drawing.viewBox} width={drawing.width} height={drawing.height}>
      {drawing.rects.map((r) => (
        <rect key={r.key} x={r.x} y={r.y} width={r.s * 1.02} height={r.s * 1.02} fill={r.fill} stroke={r.stroke} strokeWidth={0.06} />
      ))}
    </svg>
  );
}
