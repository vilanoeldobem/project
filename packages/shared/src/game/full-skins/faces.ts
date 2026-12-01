/**
 * Greedy face count for a full-skin part or attachment, mirroring the client mesher
 * (`apps/client/src/scene/mesher.ts`) on 1-voxel-cell geometry: hidden faces are culled, coplanar faces of one
 * colour and one flat ambient-occlusion value merge into rectangles, and a face whose corners shade differently
 * stays on its own. No three.js and no DOM, so the API can enforce the same budget the client meshes.
 *
 * The client measures each part and attachment on its own; `countSkinFaces` does the same.
 */
import type { FullSkinDefinition, SkinVoxel } from "./types";

const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;

interface Face {
  u: number;
  w: number;
  color: string;
  ao: number;
}

const cellKey = (x: number, y: number, z: number) => `${x},${y},${z}`;
const faceKey = (u: number, w: number) => `${u},${w}`;

function greedyFaces(voxels: readonly SkinVoxel[]): number {
  const cells = new Map<string, SkinVoxel>();
  for (const voxel of voxels) cells.set(cellKey(voxel[0], voxel[1], voxel[2]), voxel);

  const solid = new Set<string>();
  for (const [x, y, z] of cells.values()) {
    if (Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(z)) solid.add(cellKey(x, y, z));
  }
  const filled = (x: number, y: number, z: number) => solid.has(cellKey(x, y, z));

  let faces = 0;
  const planes = new Map<string, Map<string, Face>>();
  const p = [0, 0, 0];
  const q = [0, 0, 0];
  const ao = [0, 0, 0, 0];

  for (const voxel of cells.values()) {
    const [x, y, z, color] = voxel;
    if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z)) {
      // The parser rejects these cells, but the client mesher draws all six faces for an off-grid model.
      faces += 6;
      continue;
    }
    for (let d = 0; d < 3; d++) {
      const u = (d + 1) % 3;
      const w = (d + 2) % 3;
      for (const s of [1, -1] as const) {
        p[0] = x; p[1] = y; p[2] = z;
        p[d] += s;
        if (filled(p[0], p[1], p[2])) continue;
        for (let i = 0; i < 4; i++) {
          const [cu, cv] = CORNERS[i];
          q[0] = p[0]; q[1] = p[1]; q[2] = p[2];
          q[u] += cu;
          const s1 = filled(q[0], q[1], q[2]) ? 1 : 0;
          q[u] -= cu; q[w] += cv;
          const s2 = filled(q[0], q[1], q[2]) ? 1 : 0;
          q[u] += cu;
          const c = filled(q[0], q[1], q[2]) ? 1 : 0;
          ao[i] = s1 && s2 ? 3 : s1 + s2 + c;
        }
        const flat = ao[0] === ao[1] && ao[1] === ao[2] && ao[2] === ao[3];
        if (!flat) {
          faces++;
          continue;
        }
        const plane = `${d}|${s}|${voxel[d]}`;
        let layer = planes.get(plane);
        if (!layer) planes.set(plane, (layer = new Map()));
        layer.set(faceKey(voxel[u] as number, voxel[w] as number), { u: voxel[u] as number, w: voxel[w] as number, color, ao: ao[0] });
      }
    }
  }

  // Greedy merge of each plane: grow a run along u, then add rows along w while the whole row matches.
  for (const layer of planes.values()) {
    const same = (a: Face, b: Face | undefined) => !!b && b.ao === a.ao && b.color === a.color;
    const done = new Set<string>();
    const order = [...layer.values()].sort((a, b) => a.w - b.w || a.u - b.u);
    for (const face of order) {
      if (done.has(faceKey(face.u, face.w))) continue;
      let du = 1;
      while (!done.has(faceKey(face.u + du, face.w)) && same(face, layer.get(faceKey(face.u + du, face.w)))) du++;
      let dw = 1;
      grow: for (;;) {
        for (let i = 0; i < du; i++) {
          const key = faceKey(face.u + i, face.w + dw);
          if (done.has(key) || !same(face, layer.get(key))) break grow;
        }
        dw++;
      }
      for (let j = 0; j < dw; j++) for (let i = 0; i < du; i++) done.add(faceKey(face.u + i, face.w + j));
      faces++;
    }
  }
  return faces;
}

/** Faces the client would mesh for the whole definition, parts and attachments counted separately. */
export function countSkinFaces(def: Pick<FullSkinDefinition, "parts" | "attachments">): number {
  let total = 0;
  for (const part of Object.values(def.parts)) total += greedyFaces(part);
  for (const attachment of def.attachments) total += greedyFaces(attachment.voxels);
  return total;
}
