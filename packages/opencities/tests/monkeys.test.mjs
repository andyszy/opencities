import assert from "node:assert/strict";
import test from "node:test";
import { monkeyFits, troopSize } from "../src/engine/explore/monkey.ts";
import { animalsOf } from "../src/engine/explore/wildlife.ts";

test("a troop stays between three and six, and the same spot gives the same size", () => {
  for (const seed of [0, 0.2, 0.37, 0.9, 1.4]) {
    const n = troopSize(seed);
    assert.ok(n >= 3 && n <= 6, `${seed} ${n}`);
    assert.equal(n, troopSize(seed));
  }
});

test("no monkey stands in water, on a road, or inside a building", () => {
  const wet = (x) => x < 0;
  const road = (x) => (x > 4 ? -0.2 : 2);
  const inside = (_x, z) => z > 3;
  assert.equal(monkeyFits(-1, 0, wet, road, inside), false);
  assert.equal(monkeyFits(5, 0, wet, road, inside), false);
  assert.equal(monkeyFits(1, 4, wet, road, inside), false);
  assert.equal(monkeyFits(1, 0, wet, road, inside), true);
});

test("monkeys appear only where sightings named them, and never in Hawaii or New York", () => {
  assert.equal(animalsOf("us/laie")?.monkey, undefined);
  assert.equal(animalsOf("us/honolulu")?.monkey, undefined);
  assert.equal(animalsOf("us/new-york")?.monkey, undefined);
  assert.equal(animalsOf("hk/hong-kong")?.monkey, "rhesus");
  assert.equal(animalsOf("br/rio-de-janeiro")?.monkey, "marmoset");
  assert.equal(animalsOf("np/kathmandu")?.monkey, "rhesus");
  assert.equal(animalsOf("th/khao-sok")?.monkey, "longtailed");
});
