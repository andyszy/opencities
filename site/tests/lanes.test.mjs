import assert from "node:assert/strict";
import test from "node:test";
import { laneOf } from "../scripts/lanes.mjs";

const live = (id) => id === "us/boston" || id === "fr/paris";
const lane = (...files) => laneOf({ live, files: files.map((f) => (typeof f === "string" ? { path: f, change: "ADDED" } : f)) });
const changed = (path, change = "MODIFIED") => ({ path, change });
const CITY = ["place.json", "scene.json", "facts.json", "trees.bin", "preview.jpg", "near-small.webp", "buildings/w1.json", "near/w1-small.bin", "LESSONS.md"].map((f) => `places/fi/oulu/${f}`);

test("a small change keeps today's rule", () => {
  assert.equal(lane("places/us/boston/buildings/w1.json", changed("places/us/boston/SOURCES.md")).lane, "small");
  assert.equal(lane(...Array.from({ length: 41 }, (_, i) => `places/us/boston/buildings/w${i}.json`)).lane, "live-place");
  assert.match(lane("places/fi/oulu/buildings/w1.json").why, /no place.json/);
});
test("a new place goes by whether it brings code, and whose code it is", () => {
  const own = ["packages/opencities/src/builder/cities/fi-oulu.mjs", "site/scripts/art/oulu.mjs", "site/scripts/art/oulu-towers.json"];
  assert.deepEqual(lane(...CITY), { lane: "new-place", place: "fi/oulu", why: "one new place, with data only" });
  assert.equal(lane(...CITY, ...own).lane, "new-place-code");
  for (const f of [changed(own[0]), changed("packages/opencities/src/engine/styles.ts"), "packages/opencities/src/builder/cities/fi-turku.mjs", "site/scripts/art/oulux.mjs", "AGENTS.md", ".github/workflows/x.yml", "site/src/x.ts"]) assert.equal(lane(...CITY, f).lane, "person", f.path ?? f);
});
test("files that no check knows, other places and removed files go to a person", () => {
  for (const f of ["places/fi/oulu/run.mjs", "places/fi/oulu/buildings/deep/w1.json", "places/fi/oulu/near/w1.js", "places/us/boston/buildings/w1.json", changed("places/fi/oulu/facts.json", "DELETED")]) assert.equal(lane(...CITY, f).lane, "person", f.path ?? f);
  assert.equal(lane(changed("places/us/boston/facts.json", "RENAMED")).lane, "person");
});
test("a model may bring the lines it needs, and other data of a live place is its own lane", () => {
  const model = ["places/us/boston/models/w1.json", "places/us/boston/near/w1.bin", changed("places/us/boston/scene.json"), changed("places/us/boston/place.json")];
  assert.equal(lane(...model).lane, "model");
  assert.equal(lane(...model, changed("places/us/boston/road-facts.json")).lane, "live-place");
  assert.equal(lane(changed("places/us/boston/place.json")).lane, "live-place");
  assert.equal(lane(...model, "site/scripts/art/boston.mjs").lane, "person");
});
test("a list that GitHub cut short goes to a person", () => {
  assert.equal(laneOf({ live, total: 3_100, files: CITY.map((path) => ({ path, change: "ADDED" })) }).lane, "person");
});
