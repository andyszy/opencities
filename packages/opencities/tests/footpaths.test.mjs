import assert from "node:assert/strict";
import { test } from "node:test";
import { footpaths } from "../src/engine/explore/footpaths.ts";
import { roadsOf } from "../src/engine/explore/roads.ts";
import { advance, residents, withinRings } from "../src/engine/explore/walkers.ts";

const flat = () => 0, open = () => true;

test("both sidewalks stay clear of crossing streets, including motorways without walkers", () => {
  const roads = roadsOf([[6, -140, 0, 140, 0], [16, 0, -140, 0, 140]]);
  const routes = footpaths(roads, undefined, flat, open)(0, 0);
  for (const z of [-5, 5]) {
    const side = routes.filter((p) => p.z === z);
    assert.ok(side.some((p) => p.x < 0) && side.some((p) => p.x > 0));
  }
  for (const p of routes) {
    assert.equal(p.dx, 1);
    assert.ok(p.x > 8 + p.wide || p.x + p.long < -8 - p.wide);
  }
});

test("mapped footways are split around obstacles, asphalt and cycle tracks", () => {
  const roads = roadsOf([[9, -80, 0, 80, 0]]);
  const paths = { walk: [[4, 0, 140, 0, -140]], cycles: [[2, -60, -60, 60, -60]], blue: [], plazas: [] };
  const routes = footpaths(roads, paths, flat, (x, z, r) => Math.hypot(x, z + 30) > r + 2)(0, 0);
  const walk = routes.filter((p) => p.dz === 1);
  for (const z of [-50, -15, 15, 50]) assert.ok(walk.some((p) => p.z <= z && p.z + p.long >= z));
  for (const p of walk) {
    assert.equal(p.x, 0);
    for (const [z, half] of [[-30, 2], [0, 4.5], [30, 1]]) assert.ok(p.z > z + half || p.z + p.long < z - half);
  }
});

test("narrow clearances limit groups; steep slopes along or across a walk rule it out", () => {
  const roads = roadsOf([[9, 0, 0, 100, 0]]);
  for (const slope of [(x) => x, (_, z) => z]) assert.deepEqual(footpaths(roads, undefined, slope, open)(0, 0), []);
  const routes = footpaths(roads, undefined, flat, (_, z, radius) => z > 0 && radius <= 1)(0, 0);
  assert.ok(routes.length);
  assert.ok(routes.every((p) => p.z === 8 && p.wide < 0.5));
});

test("moving along a long street keeps nearby routes and their seeds fixed without tracing the whole street", () => {
  const roads = roadsOf([[6, -20000, 0, 20000, 0]]);
  const find = footpaths(roads, undefined, flat, (x) => { assert.ok(Math.abs(x) < 160); return true; });
  const close = (p) => Math.abs(p.x + p.long / 2) < 50;
  const routes = find(0, 0).filter(close);
  assert.ok(routes.length >= 4);
  assert.deepEqual(find(15, 0).filter(close), routes);
  assert.equal(new Set(routes.map((p) => p.seed)).size, routes.length);
  assert.ok(routes.every((p) => p.seed >= 0 && p.seed < 1));
});

test("a rural road has no invented sidewalks, but a mapped path still works", () => {
  const roads = roadsOf([[6, -100, 0, 100, 0]]);
  const paths = { walk: [[4, -100, 30, 100, 30]], cycles: [], blue: [], plazas: [] };
  const find = footpaths(roads, paths, flat, open, true);
  assert.deepEqual(find(0, 0, 1).map((p) => p.z), [-15]);
  assert.equal(find.offPath(0, -15, 1), false);
  assert.equal(find.offPath(0, -19, 1), true);
});

test("water and lawn boundaries use north in half meters, including negative rows and overlapping rings", () => {
  const inside = withinRings([[-10, -70, 10, -70, 10, 40, -10, 40], [0, -20, 30, -20, 30, 20, 0, 20]]);
  assert.ok(inside(-2, 34) && inside(3, 2) && inside(11, -3));
  assert.ok(!inside(-2, -21) && !inside(10, 18));
});

test("the crowd stays capped, sits off the path only in dry weather and turns before either end", () => {
  const paths = footpaths(roadsOf(Array.from({ length: 8 }, (_, i) => [6, -160, i * 36 - 120, 160, i * 36 - 120])), undefined, flat, open)(0, 0);
  const dry = residents(paths, 14, 16, open, false);
  assert.equal(dry.length, 16);
  assert.deepEqual(dry, residents(paths, 14, 16, open, false));
  assert.ok(dry.some((p) => Math.abs(p.side) > p.path.wide && !p.speed));
  const wet = residents(paths, 14, 8, open, true);
  assert.equal(wet.length, 8);
  assert.ok(wet.every((p) => Math.abs(p.side) <= p.path.wide));
  const walker = wet.find((p) => p.speed);
  const dir = walker.dir;
  let turned = false;
  for (let i = 0; i < 1000; i++) {
    advance(walker, 0.05, Infinity, Infinity);
    assert.ok(walker.along >= 0 && walker.along <= walker.path.long);
    if (walker.dir !== dir) turned = true;
  }
  assert.ok(turned);
});
