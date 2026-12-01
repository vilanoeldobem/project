/**
 * Converts one MagicaVoxel `.vox` (or an already-normalized JSON package) into the game's full-skin JSON.
 * It is an authoring tool, not a build step: the admin upload route uses the same shared parser and validator.
 *
 * Usage:
 *   node apps/client/scripts/import-vox.mjs <input.vox|input.json> --slug <slug> --name <name> [--out file.json]
 *
 * Node 22.6+ / 26 imports the shared TypeScript directly. The output is a `FullSkinDefinition` (IMPL-0040).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { register } from "node:module";

register("./ts-resolve.mjs", import.meta.url);
const { parseFullSkin, countSkinFaces, FULL_SKIN_LIMITS } = await import("../../../packages/shared/src/game/full-skins.ts");
const { autoRigVox, parseVox } = await import("../../../packages/shared/src/game/vox.ts");

const args = process.argv.slice(2);
const input = args[0];
const value = (name) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : undefined;
};
const slug = value("slug");
const name = value("name");
const out = value("out");
if (!input || !slug || !name) {
  console.error("usage: import-vox <input.vox|input.json> --slug <slug> --name <name> [--out file.json]");
  process.exit(2);
}

const bytes = new Uint8Array(readFileSync(input));
const isJson = input.toLowerCase().endsWith(".json") || (bytes[0] === 0x7b && bytes[1] === 0x22);
let definition;
if (isJson) {
  definition = parseFullSkin(JSON.parse(new TextDecoder().decode(bytes)));
  if (!definition) {
    console.error("invalid skin JSON");
    process.exit(1);
  }
  definition.slug = slug;
  definition.name = name;
} else {
  const model = parseVox(bytes);
  definition = autoRigVox(model, slug, name);
}
const checked = parseFullSkin(definition);
if (!checked) {
  console.error(`invalid skin: voxels/faces outside the game budget (${FULL_SKIN_LIMITS.voxels} voxels, ${FULL_SKIN_LIMITS.faces} greedy-meshed faces)`);
  process.exit(1);
}
const target = out ?? `${slug}.json`;
writeFileSync(target, `${JSON.stringify(checked, null, 2)}\n`);
const voxels = Object.values(checked.parts).reduce((n, part) => n + part.length, 0)
  + checked.attachments.reduce((n, a) => n + a.voxels.length, 0);
console.log(`${target}: ${voxels} voxels, ${countSkinFaces(checked)} greedy-meshed faces, ${checked.attachments.length} attachments`);
