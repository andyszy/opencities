import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addStreet, liftedFrom, refreshPaths, shopsFrom } from "../src/builder/street.mjs";

test("a failed footway request still saves shops and raised buildings and keeps any previous paths", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "street-"));
  t.after(() => rmSync(folder, { recursive: true }));
  const file = join(folder, "street.json"), messages = [];
  writeFileSync(join(folder, "place.json"), JSON.stringify({ center: [41.88, -87.63], reach: 100 }));
  writeFileSync(join(folder, "scene.json"), JSON.stringify({ buildings: [["w1"], ["w2"]] }));
  const query = async (q) => {
    if (q.includes("footway")) throw new Error("service busy");
    if (q.includes("amenity")) return [{ type: "node", id: 3, lat: 41.88, lon: -87.63, tags: { name: "Cafe", amenity: "cafe" } }];
    return [{ type: "way", id: 1, tags: { building: "yes", min_height: "4" } }, { type: "way", id: 2, tags: { building: "yes", layer: "-1" } }];
  };
  for (const paths of [undefined, { walk: [[2, 0, 0, 40, 0]], plazas: [], cycles: [], blue: [], read: "2025-01-01" }]) {
    if (paths) writeFileSync(file, JSON.stringify({ shops: [], paths }));
    await addStreet(folder, (m) => messages.push(m), { query });
    const result = JSON.parse(readFileSync(file, "utf8"));
    assert.deepEqual(result.paths, paths);
    assert.equal(result.shops[0].name, "Cafe");
    assert.deepEqual(result.raised, { w1: 4 });
    assert.deepEqual(result.buried, ["w2"]);
  }
  assert.equal(messages.filter((m) => /service busy.*Retry: npm run street/.test(m)).length, 2);
});

test("dense maps fit the byte limit by trimming sidewalks first, without discarding plazas", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "street-"));
  t.after(() => rmSync(folder, { recursive: true }));
  const file = join(folder, "street.json"), limit = 6 * 1024 * 1024;
  writeFileSync(join(folder, "place.json"), JSON.stringify({ center: [0, 0], reach: 100 }));
  const shops = [{ name: "街".repeat((limit - 600) / 3) }];
  writeFileSync(file, JSON.stringify({ shops }));
  const a = { lat: 0, lon: 0 }, b = { lat: 0, lon: 0.0002 }, c = { lat: 0.0002, lon: 0 };
  const ways = Array.from({ length: 100 }, (_, i) => ({ tags: { highway: "footway", footway: "sidewalk" }, geometry: [a, { ...b, lat: i / 200000 }] }));
  ways.push({ tags: { highway: "pedestrian", width: "7" }, geometry: [a, b] }, { tags: { highway: "pedestrian", area: "yes" }, geometry: [a, b, c, a] });
  await refreshPaths(folder, () => {}, { ways });
  const text = readFileSync(file, "utf8"), { paths } = JSON.parse(text);
  assert.ok(Buffer.byteLength(text) <= limit && Buffer.byteLength(text) > limit - 30);
  assert.equal(paths.plazas.length, 1);
  assert.equal(paths.walk.at(-1)[0], 7);
  assert.ok(paths.walk.length > 1 && paths.walk.length < 101);
  await refreshPaths(folder, () => {}, { ways });
  assert.equal(readFileSync(file, "utf8"), text);
});

test("a paths-only update preserves the shop survey and bike tracks and refuses an empty replacement", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "street-"));
  t.after(() => rmSync(folder, { recursive: true }));
  const file = join(folder, "street.json"), survey = { read: "2025-01-01", shops: [{ name: "Cafe" }], raised: { w1: 4 }, buried: ["w2"] };
  const cycles = [[2, 0, 0, 0, 30]];
  writeFileSync(join(folder, "place.json"), JSON.stringify({ center: [0, 0], reach: 100 }));
  writeFileSync(file, JSON.stringify({ ...survey, paths: { cycles, walk: [], plazas: [], blue: [] } }));
  const geometry = [{ lat: 0, lon: 0 }, { lat: 0, lon: 0.01 }];
  const ways = [{}, { foot: "no" }, { sac_scale: "alpine_hiking" }, { bicycle: "designated" }].map((tags) => ({ geometry, tags: { highway: "path", ...tags } }));
  await refreshPaths(folder, () => {}, { ways });
  const text = readFileSync(file, "utf8"), { paths, ...kept } = JSON.parse(text);
  assert.deepEqual(kept, survey);
  assert.deepEqual(paths.cycles, cycles);
  assert.deepEqual(paths.walk, [[1.6, 0, 0, 200, 0]]);
  await assert.rejects(refreshPaths(folder, () => {}, { ways: [] }), /unchanged/);
  assert.equal(readFileSync(file, "utf8"), text);
});

test("only buildings that really stand above the street are raised", () => {
  const b = (id, tags) => ({ type: "way", id, tags: { building: "yes", ...tags } });
  const { raised, buried } = liftedFrom([b(1, { layer: "1", building: "government" }), b(2, { layer: "3", building: "train_station" }), b(3, { building: "bridge" }), b(4, { min_height: "6" }), b(5, { "building:min_level": "2" }), b(6, { min_height: "1" }), b(7, { location: "underground" })]);
  assert.deepEqual(raised, { w2: 0, w3: "bridge", w4: 6, w5: 6.8 });
  assert.deepEqual(buried, ["w7"]);
});

test("shops keep what the map says and drop what is gone", () => {
  const at = { lat: 41.88, lon: -87.63 }, shops = shopsFrom([
    { type: "node", id: 1, ...at, tags: { name: "A", amenity: "cafe", website: "example.com", opening_hours: "24/7" } }, { type: "way", id: 2, center: at, tags: { name: "A", shop: "coffee" } },
    { type: "node", id: 3, ...at, tags: { name: "B", shop: "vacant" } }, { type: "node", id: 4, ...at, tags: { name: "C", "disused:shop": "yes", shop: "shoes" } }, { type: "node", id: 5, ...at, tags: { name: "D", shop: "books", website: "https://www.yelp.com/d" } },
  ]);
  assert.deepEqual(shops.map((s) => [s.id, s.kind, s.website]), [["n1", "cafe", "https://example.com/"], ["n5", "books", undefined]]);
});

