import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import test from "node:test";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { bake } from "../spatial/bake.ts";

// Synthetic geometry in the middle of a single zoom-17 cell.
const square = (x, y) => [x, y, x + 12, y, x + 12, y + 12, x, y + 12];
const source = {
  place: {
    id: "us/test", center: [37.800018586073634, -122.41928100585938], reach: 80, style: "city",
    sources: [{ name: "OpenStreetMap contributors", license: "ODbL-1.0", url: "https://www.openstreetmap.org/copyright", used: "Example" }],
    landmarks: [{ id: "r3", name: "Example" }],
  },
  scene: {
    hills: { half: 80, across: 9, low: 13, steps: Array(81).fill(0) },
    buildings: [["w1", 40, ...square(-60, 20)], ["w2", 50, ...square(30, 10)], [0, 8, ...square(-80, 80)]],
    parts: [[80, 0, 0, 0, 0, 0, "#aa5544", "", 9, "r3", ...square(-40, -40)]],
    stadiums: [], roads: [[14, -130, 0, 130, 0]], green: [square(60, 60)], water: [square(-80, -60)], land: [],
  },
  edits: { buildings: {}, businesses: [] }, facts: {}, trees: new Int16Array([60, 60, 3150]),
};

test("the shared golden GLB opens in a standard reader and preserves IDs, windows and tree axes", async () => {
  const folder = new URL("./fixtures/spatial/", import.meta.url);
  const files = new Map();
  const manifest = bake(source, (file, data) => files.set(file, data), ["street"]);
  if (process.env.UPDATE_SPATIAL_FIXTURE === "1") {
    mkdirSync(new URL("street/", folder), { recursive: true });
    for (const [file, data] of files) writeFileSync(new URL(file, folder), data);
    writeFileSync(new URL("manifest.json", folder), JSON.stringify(manifest, null, 2) + "\n");
  }
  assert.deepEqual(JSON.parse(JSON.stringify(manifest)), JSON.parse(readFileSync(new URL("manifest.json", folder))));
  assert.equal(files.size, 1);
  const [tile] = manifest.tiles, data = files.get(tile.file);
  assert.deepEqual(data, readFileSync(new URL(tile.file, folder)));
  assert.equal(manifest.elevation, 13);
  assert.equal(data.readUInt32LE(8), tile.bytes);
  const end = 20 + data.readUInt32LE(12);
  assert.equal(data.readUInt32LE(end + 4), 0x004e4942);
  assert.equal(end + 8 + data.readUInt32LE(end), data.length);
  const { scene, parser: { json } } = await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer, "");
  assert.deepEqual(json.asset.extras.trees, [[30, 0, -30, 15, 3]]);
  assert.equal(json.images, undefined);
  assert.equal(json.buffers.length, 1);
  const ids = new Set();
  let triangles = 0, vertices = 0;
  for (const { name, primitives: [p] } of json.meshes) {
    const g = scene.getObjectByName(name).geometry;
    assert.equal(p.mode, 4);
    assert.ok(g.index.array instanceof Uint32Array);
    for (const key of ["position", "normal", "color"]) {
      assert.equal(g.attributes[key].itemSize, 3);
      assert.ok(g.attributes[key].array instanceof Float32Array);
    }
    triangles += g.index.count / 3;
    vertices += g.attributes.position.count;
    if (!["buildings", "landmarks"].includes(name)) continue;
    const { _building, _wall, _build } = g.attributes;
    assert.ok(_building.array instanceof Float32Array);
    assert.ok(_wall.array.some(v => v > 0));
    assert.equal(_build.itemSize, 4);
    for (let i = 0; i < g.index.count; i += 3) {
      const indices = [0, 1, 2].map(j => _building.getX(g.index.getX(i + j)));
      assert.equal(new Set(indices).size, 1);
      ids.add(p.extras.buildings[indices[0]]);
    }
  }
  assert.deepEqual(ids, new Set(["w1", "w2", "r3", "local:block:2"]));
  assert.equal(vertices, tile.vertices);
  assert.equal(triangles, tile.triangles);
});

test("overview budget is global across cells and retains the tour", () => {
  const buildings = Array.from({ length: 21000 }, (_, i) => [`w${i}`, 32, ...square(i % 2 ? 10000 : -10000, i % 100)]);
  const ids = new Set();
  const { tiles } = bake({ ...source, scene: { ...source.scene, buildings } }, (_, data) => {
    const g = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)));
    for (const mesh of g.meshes) for (const id of mesh.primitives[0].extras?.buildings ?? []) ids.add(id);
  }, ["overview"]);
  assert.ok(tiles.length > 1);
  assert.ok(ids.has("r3"));
  assert.ok(ids.size > 1 && ids.size < buildings.length);
  assert.ok(tiles.reduce((n, t) => n + t.triangles, 0) <= 200000);
});
