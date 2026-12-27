import assert from "node:assert/strict";
import test from "node:test";
import { lieOf, rooftops } from "../src/engine/explore/puddles.ts";

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);

test("level ground is level, and a slope says which way it rises", () => {
  lieOf(() => 12, 40, 7).forEach((v) => near(v, 0));
  const [east, south, sunken] = lieOf((x, z) => 0.2 * x - 0.05 * z, 100, -30);
  near(east, 0.2); near(south, -0.05); near(sunken, 0);
});
test("a dip gathers water, and the top of a rise, which is just as level, doesn't", () => {
  const [e1, s1, dip] = lieOf((x, z) => 0.01 * (x * x + z * z), 0, 0), [e2, s2, top] = lieOf((x, z) => -0.01 * (x * x + z * z), 0, 0);
  for (const v of [e1, s1, e2, s2]) near(v, 0);
  assert.ok(dip > 0.1 && top < -0.1);
});
test("puddles mirror buildings where they stand, at their height, and nothing beside them", () => {
  // 40 meters wide from east to west and 20 deep, 60 meters east and 100 north of the middle. Outlines are east and north.
  const box = (low, high, more) => ({ id: "w1", low, high, ring: [[40, 90], [80, 90], [80, 110], [40, 110]].map(([x, y]) => ({ x, y })), box: { min: { x: 40, y: low, z: -110 }, max: { x: 80, y: high, z: -90 } }, ...more });
  const at = (roofs, x, z) => roofs[Math.floor((z + 256) / 4) * 128 + Math.floor((x + 256) / 4)], roofs = rooftops([box(5, 35), box(5, 20)], 0, 0);
  assert.equal(at(roofs, 60, -100), 35);
  for (const [x, z] of [[60, 100], [30, -100], [90, -100], [60, -80]]) assert.ok(at(roofs, x, z) < -100);
  assert.equal(roofs.filter((h) => h > 0).length, 50);
  // A portal is open, and what is too far away isn't drawn.
  assert.ok(rooftops([box(5, 35, { open: true })], 0, 0).every((h) => h < 0));
  assert.ok(rooftops([box(5, 35)], 900, 0).every((h) => h < 0));
});
