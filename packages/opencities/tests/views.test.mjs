import assert from "node:assert/strict";
import test from "node:test";
import { backOf, nextView, PITCH, tilted } from "../src/engine/explore/views.ts";

test("one button goes between the two views", () => {
  assert.equal(nextView("behind"), "first");
  assert.equal(nextView("first"), "behind");
});

test("through their own eyes they look up higher than from behind", () => {
  assert.equal(tilted("first", -5), PITCH.first[0]);
  assert.ok(PITCH.first[0] < PITCH.behind[0]);
  assert.equal(tilted("behind", 0.3), 0.3);
});

test("the camera is south of someone who looks north, and above them when they look down", () => {
  const [x, y, z] = backOf(0, 0.5);
  assert.ok(Math.abs(x) < 1e-9 && y > 0 && z > 0);
  assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-9);
});
