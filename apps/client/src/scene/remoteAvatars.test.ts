import { BufferGeometry, Matrix4, Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";

import { COSMETICS, DEFAULT_LOOK, isPaid, type Look, SLOTS } from "@vila/shared/game/cosmetics";
import { NATIVE_FULL_SKINS } from "@vila/shared/game/full-skins";
import { ROOM_CAPACITY } from "@vila/shared/net/protocol";

import type { SkinSummary } from "../lib/api";
import { avatarParts, fullSkinRig, type AvatarRig } from "./models";
import { remoteAssetToLoad, retainAvatars, type CachedAvatar } from "./RemotePlayers";
import { mergeRemoteAvatars, REMOTE_PARTS, remoteTexture, writePart } from "./remoteAvatars";
import { voxelGeometries } from "./Voxels";

const KEYS = ["head", "torso", "legL", "legR", "armL", "armR"] as const;
const partsOf = (look: Look) => {
  const rig = avatarParts(look);
  const list = KEYS.map((k) => voxelGeometries(rig[k], rig.size));
  while (list.length < REMOTE_PARTS) list.push([]);
  return list;
};

/**
 * `count` distinct wearable looks, in a fixed order: look `i` is `i` written in mixed radix over the free items of
 * each slot. (The full product of the catalogue is far too large to enumerate.)
 */
function allLooks(count = ROOM_CAPACITY): Look[] {
  const options = SLOTS.map((slot) => COSMETICS.filter((c) => c.slot === slot && !isPaid(c)).map((c) => c.id));
  return Array.from({ length: count }, (_, i) => {
    const look = { ...DEFAULT_LOOK };
    let n = i;
    SLOTS.forEach((slot, s) => {
      look[slot] = options[s]![n % options[s]!.length]!;
      n = Math.floor(n / options[s]!.length);
    });
    return look;
  });
}

const facesOf = (rig: AvatarRig) => {
  const list = KEYS.map((k) => voxelGeometries(rig[k], rig.size));
  for (const a of rig.attachments) list.push(voxelGeometries(a.voxels, a.size));
  while (list.length < REMOTE_PARTS) list.push([]);
  return list;
};

describe("remote avatars as one mesh", () => {
  it("draws a full room of distinct looks as one geometry, with a row per part of every slot", () => {
    const looks = allLooks();
    const remotes = ROOM_CAPACITY - 1;
    expect(looks.length).toBeGreaterThanOrEqual(remotes);
    const slots = looks.slice(0, remotes).map(partsOf);
    const merged = mergeRemoteAvatars(slots);
    const expected = slots.flat(2).reduce((n, g) => n + (g ? g.getAttribute("position").count : 0), 0);
    expect(merged.getAttribute("position").count).toBe(expected);
    const rows = new Set(merged.getAttribute("aRow").array as Float32Array);
    expect(Math.max(...rows)).toBeLessThan(remotes * REMOTE_PARTS);
    const triangles = merged.getIndex()!.count / 3;
    expect(2 * triangles).toBeLessThan(100_000);
    const index = merged.getIndex()!.array;
    let max = 0;
    for (const i of index) max = Math.max(max, i);
    expect(max).toBeLessThan(expected);
  });

  it("draws 39 premium full-body skins inside the same triangle bound", () => {
    const rig = fullSkinRig(NATIVE_FULL_SKINS[0]);
    const slots = Array.from({ length: ROOM_CAPACITY - 1 }, () => facesOf(rig));
    const merged = mergeRemoteAvatars(slots);
    const triangles = merged.getIndex()!.count / 3;
    expect(2 * triangles).toBeLessThan(100_000);
    expect(merged.getAttribute("aGlow")).toBeDefined();
  });

  it("keeps each part's vertices on its own row", () => {
    const a = partsOf(allLooks()[0]!);
    const b = partsOf(allLooks()[5]!);
    const merged = mergeRemoteAvatars([a, b]);
    const row = merged.getAttribute("aRow").array as Float32Array;
    let v = 0;
    [a, b].forEach((parts, slot) =>
      parts.forEach((roles, part) =>
        roles.forEach((g) => {
          if (!g) return;
          const n = g.getAttribute("position").count;
          expect(row[v]).toBe(slot * REMOTE_PARTS + part);
          expect(row[v + n - 1]).toBe(slot * REMOTE_PARTS + part);
          v += n;
        })
      )
    );
  });

  it("an empty room merges to an empty geometry", () => {
    const merged = mergeRemoteAvatars([]);
    expect(merged.getAttribute("position").count).toBe(0);
    expect(merged.getIndex()!.count).toBe(0);
  });

  it("writes a part's matrix column by column into its row", () => {
    const texture = remoteTexture(ROOM_CAPACITY);
    const data = texture.image.data as Float32Array;
    expect(texture.image.height).toBe(ROOM_CAPACITY * REMOTE_PARTS);
    const m = new Matrix4().makeTranslation(new Vector3(1, 2, 3));
    writePart(data, 3, 2, m);
    const at = (3 * REMOTE_PARTS + 2) * 16;
    expect(Array.from(data.subarray(at, at + 16))).toEqual(m.elements);
    expect(Array.from(data.subarray(at + 12, at + 15))).toEqual([1, 2, 3]);
  });
});

describe("remote avatar caches", () => {
  it("disposes the look modes that left the roster and keeps the visible ones", () => {
    const kept = new BufferGeometry();
    const gone = new BufferGeometry();
    const goneAttachment = new BufferGeometry();
    const keptDispose = vi.spyOn(kept, "dispose");
    const goneDispose = vi.spyOn(gone, "dispose");
    const goneAttachmentDispose = vi.spyOn(goneAttachment, "dispose");
    const rig = avatarParts(DEFAULT_LOOK);
    const cache = new Map<string, CachedAvatar>([
      ["kept", { list: [[kept]], rig }],
      ["gone", { list: [[gone], [goneAttachment], [null]], rig }],
    ]);

    retainAvatars(cache, new Set(["kept"]));

    expect([...cache.keys()]).toEqual(["kept"]);
    expect(goneDispose).toHaveBeenCalledTimes(1);
    expect(goneAttachmentDispose).toHaveBeenCalledTimes(1);
    expect(keptDispose).not.toHaveBeenCalled();
    kept.dispose();
  });

  it("only requests a remote skin the catalogue published with that exact hash, and never retries a failure", () => {
    const published = { slug: "xmas_free", assetHash: "abc" } as SkinSummary;
    const ref = { slug: "xmas_free", hash: "abc" };
    const none = new Set<string>();
    expect(remoteAssetToLoad(ref, [published], {}, none)).toEqual(ref);
    expect(remoteAssetToLoad({ slug: "xmas_free", hash: "other" }, [published], {}, none)).toBeNull();
    expect(remoteAssetToLoad({ slug: "not_in_catalogue", hash: "abc" }, [published], {}, none)).toBeNull();
    expect(remoteAssetToLoad({ slug: "full_royal_elf", hash: "native" }, [], {}, none)).toBeNull();
    expect(remoteAssetToLoad(ref, [published], { "xmas_free:abc": {} }, none)).toBeNull();
    expect(remoteAssetToLoad(ref, [published], {}, new Set(["xmas_free:abc"]))).toBeNull();
  });
});
