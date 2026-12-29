// From the repository root: node --experimental-strip-types site/scripts/art/flatiron-plaza-planters.mjs OUT.glb
// Use --check instead of OUT.glb to check the placement without writing files.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { groundFrom } from "../../../packages/opencities/src/builder/bridges.mjs";
import { project } from "../../../packages/opencities/src/builder/geo.mjs";
import { furniturePlan, inWalkway } from "../../../packages/opencities/src/engine/explore/furniture.ts";
import { roadsOf } from "../../../packages/opencities/src/engine/explore/roads.ts";
import { kit, roll } from "./temple-kit.mjs";

// NYC event plans, pages 10 and 11 (see New York's SOURCES.md). Individual
// symbols from the top left of each 1000-unit-high sheet, not the legend totals.
const south = [
  [144, 86], [167, 86], [190, 135], [205, 135], [221, 135], [236, 135], [252, 135], [267, 135],
  [318, 143], [340, 202], [362, 245], [388, 286], [412, 554],
  [560, 442], [540, 584], [549, 611], [559, 642], [567, 670], [575, 700], [615, 688], [630, 707], [610, 712],
];
const north = [
  [360, 205], [320, 432], [418, 432], [453, 478],
  [479, 564], [484, 579], [489, 594], [494, 610], [499, 626], [504, 641], [510, 657],
  [515, 672], [520, 687], [525, 702], [530, 718],
  [450, 794], [465, 794], [481, 794], [496, 794], [351, 809], [366, 809], [382, 809], [397, 809], [413, 809],
];

const file = process.argv[2], folder = "places/us/new-york", id = "flatiron-plaza-planters";
if (!file) throw new Error("Give an output .glb path or --check");
const read = (name) => JSON.parse(readFileSync(`${folder}/${name}.json`, "utf8"));
const scene = read("scene"), projection = project(read("place").center);
const spot = ([lat, lon]) => { const [x, y] = projection.exact({ lat, lon }); return [x / 2, -y / 2]; };
const at = [40.741551, -73.989599], [east, southward] = spot(at);
const roads = roadsOf(scene.roads), plan = furniturePlan(read("furniture"), roads, spot, scene, read("street").shops, false);
const trees = readFileSync(`${folder}/trees.bin`);
for (const _ of plan.index({ x: east, z: southward })) {}
for (const _ of plan.prepare(east, southward, 120)) {}

// Meters across and up the street grid from Fifth and 23rd. Register the south
// sheet to the Flatiron's northwest tip and the north one to the plaza's SW corner.
const grid = [
  ...south.map(([x, y]) => [15.4 + (x - 67) * 0.098, -21.8 + (199 - y) * 0.098]),
  ...north.map(([x, y]) => [6.8 + (x - 275) * 0.101, 10 + (822 - y) * 0.101]),
];
const positions = grid.map(([u, v]) => [0.873 * u + 0.488 * v, 0.873 * v - 0.488 * u]);
for (const [i, [x, y]] of positions.entries()) {
  const a = east + x, b = southward - y;
  if (roads.edge(a, b) < 0.7 || inWalkway(a, b, 0.5, roads)) throw new Error(`Planter ${i} conflicts with a street or walkway`);
  for (let j = 0; j < trees.length; j += 6) {
    if (Math.hypot(trees.readInt16LE(j) / 2 - a, trees.readInt16LE(j + 2) / 2 + b) < 1) throw new Error(`Planter ${i} overlaps a tree`);
  }
  for (const p of plan.near(a, b, 2)) if (plan.wanted(p) && Math.hypot(p.x - a, p.z - b) < 1.6) throw new Error(`Planter ${i} overlaps a ${p.kind}`);
  if (positions.slice(0, i).some(([u, v]) => Math.hypot(x - u, y - v) < 1)) throw new Error(`Planter ${i} overlaps another pot`);
}
console.log(`${south.length} south and ${north.length} north plaza planters clear of streets, walkways and furniture.`);
if (file === "--check") process.exit(0);

const ground = groundFrom(scene.hills, true), foot = Math.round(groundFrom(scene.hills)([2 * east, -2 * southward]) * 10) / 10;
const k = kit(), pot = "paint #595954";
for (const [x, y] of positions) {
  const z = ground([2 * (east + x), 2 * (y - southward)]) - foot;
  // TSP-32: eight stepped bands, 34-inch outside diameter and a 31-inch opening.
  const bands = Array.from({ length: 8 }, (_, i) => {
    const r = 0.26 + (0.432 - 0.26) * i / 7;
    return [[r, z + (i ? i * 0.078 : -0.1)], [r, z + (i + 1) * 0.078]];
  }).flat();
  k.lathe(pot, x, y, [...bands, [0.394, z + 0.624], [0.394, z + 0.55]], 16, { cap: false });
  k.lathe("dull #574232", x, y, [[0.394, z + 0.55], [0.394, z + 0.56]], 16);
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * 0.4 + x, h = 0.22 + 0.16 * roll(y + i);
    k.lathe(i % 2 ? "planting #59733d" : "planting #708748", x + 0.19 * Math.cos(angle), y + 0.19 * Math.sin(angle),
      [[0.14, z + 0.56], [0.2, z + 0.56 + h * 0.55], [0.09, z + 0.56 + h]], 7);
  }
}
k.save(file);
const { addLandmark } = await import("../../../packages/opencities/src/builder/landmark.mjs");
const { SURFACES } = await import("../../../packages/opencities/src/builder/detail.mjs");
const { readNear } = await import("../../../packages/opencities/src/engine/near.ts");
await addLandmark(folder, file, {
  id, name: "Flatiron Public Plaza", building: "w474864229", at, by: "andyszy",
  source: "https://github.com/andyszy/opencities/blob/flatiron-plaza-planters/site/scripts/art/flatiron-plaza-planters.mjs",
  license: "MIT", open: true, hollow: true, land: true, terrainFit: true,
  notes: "Selected planter locations from NYC's Flatiron plaza plans, aligned to OpenStreetMap. Smaller stepped plaza pots throughout; colors, foliage and individual sizes are estimates. See SOURCES.md.",
}, console.log);
for (const suffix of ["", "-small"]) {
  const raw = gunzipSync(readFileSync(`${folder}/near/${id}${suffix}.bin`));
  const { head, place } = readNear(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  const surfaces = new Set(Array.from({ length: head.corners }, (_, i) => SURFACES[place[i * 4 + 3]]));
  for (const kind of ["paint", "dull", "planting"]) if (!surfaces.has(kind)) throw new Error(`${id}${suffix} lost ${kind}`);
}
