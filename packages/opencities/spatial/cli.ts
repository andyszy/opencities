import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { endianness } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { gunzipSync } from "node:zlib";
import sharp from "sharp";
import { makePlace } from "../../../site/scripts/place.mjs";
import { bake } from "./bake.ts";

const { values: { out }, positionals } = parseArgs({ options: { out: { type: "string" } }, allowPositionals: true });
const [id] = positionals;
if (!out || positionals.length !== 1 || !/^[a-z0-9-]+\/[a-z0-9-]+$/.test(id)) {
  throw new Error("Usage: npm run spatial -- us/san-francisco --out .cache/spatial/sf");
}
if (endianness() !== "LE") throw new Error("Spatial export requires a little-endian host");
const folder = resolve("places", id);
const { files } = await makePlace({
  id, folder, shared: false, near: [], spans: [], touches: false, area: undefined, scenes: undefined,
  preview: true, sharp, makeScenery: undefined,
});
const read = (file: string) => JSON.parse((files.get(file) ?? readFileSync(join(folder, file))).toString());
const trees = join(folder, "trees.bin");
const manifest = bake({
  place: read("place.json"), scene: read("scene.json"), edits: read("edits.json"),
  facts: existsSync(join(folder, "facts.json")) ? read("facts.json") : {},
  trees: existsSync(trees) ? new Int16Array(Uint8Array.from(readFileSync(trees)).buffer) : new Int16Array(),
  near: name => Uint8Array.from(gunzipSync(readFileSync(join(folder, "near", `${name}.bin`)))).buffer,
}, (file, data) => {
  mkdirSync(join(out, dirname(file)), { recursive: true });
  writeFileSync(join(out, file), data);
});
for (const { file } of manifest.photos ?? []) copyFileSync(join(folder, file), join(out, file));
if (existsSync(join(folder, "SOURCES.md"))) copyFileSync(join(folder, "SOURCES.md"), join(out, "SOURCES.md"));
writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
for (const tier of ["overview", "district", "street"]) {
  const tiles = manifest.tiles.filter(tile => tile.tier === tier);
  const sum = (key: "triangles" | "vertices" | "bytes") => tiles.reduce((n, t) => n + t[key], 0);
  console.log(tier, tiles.length, "tiles,", sum("triangles"), "triangles,", sum("vertices"), "vertices,", sum("bytes"), "GLB bytes");
}
