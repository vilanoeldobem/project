import { describe, expect, it } from "vitest";

import { autoRigVox, parseVox, VoxError } from "./vox";

const u32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255];
const chunk = (id: string, content: number[], children: number[] = []) => [
  ...id.split("").map((c) => c.charCodeAt(0)), ...u32(content.length), ...u32(children.length), ...content, ...children,
];
const header = [86, 79, 88, 32, ...u32(150)];
const vox = (voxels: Array<[number, number, number, number]>, size: [number, number, number] = [9, 12, 4]) => {
  const xyzi = [...u32(voxels.length), ...voxels.flat()];
  const children = [...chunk("SIZE", [...u32(size[0]), ...u32(size[1]), ...u32(size[2])]), ...chunk("XYZI", xyzi)];
  return new Uint8Array([...header, ...chunk("MAIN", [], children)]);
};

describe(".vox import", () => {
  it("auto-rigs a humanoid into six non-empty parts", () => {
    const voxels: Array<[number, number, number, number]> = [];
    for (let x = 3; x <= 5; x++) for (let y = 8; y <= 11; y++) for (let z = 1; z <= 2; z++) voxels.push([x, y, z, 2]);
    for (let x = 3; x <= 5; x++) for (let y = 4; y <= 7; y++) for (let z = 1; z <= 2; z++) voxels.push([x, y, z, 2]);
    for (const x0 of [2, 5]) for (let x = x0; x <= x0 + 1; x++) for (let y = 1; y <= 3; y++) for (let z = 1; z <= 2; z++) voxels.push([x, y, z, 2]);
    for (const x0 of [0, 7]) for (let x = x0; x <= x0 + 1; x++) for (let y = 4; y <= 7; y++) for (let z = 1; z <= 2; z++) voxels.push([x, y, z, 2]);
    const model = parseVox(vox(voxels));
    const skin = autoRigVox(model, "test_humanoid", "Test Humanoid");
    for (const part of Object.values(skin.parts)) expect(part.length).toBeGreaterThan(0);
    expect(skin.rig.headY).toBeGreaterThan(skin.rig.hipY);
    expect(autoRigVox(parseVox(vox(voxels)), "test_humanoid", "Test Humanoid")).toEqual(skin);
  });

  it("refuses a malformed file and an unsupported pack", () => {
    expect(() => parseVox(new Uint8Array([1, 2, 3]))).toThrow(VoxError);
    const multi = new Uint8Array([...header, ...chunk("MAIN", [], [...chunk("PACK", [...u32(2)])])]);
    expect(() => parseVox(multi)).toThrow("vox_multi_model_unsupported");
  });
});
