import assert from "node:assert/strict";
import { test } from "node:test";
import { BoxGeometry, Mesh, MeshStandardMaterial, Scene, Texture, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { checkSeating } from "../src/check.mjs";
import { nearby, seatingOf } from "../src/engine/explore/seating.ts";

const map = { center: [37.57, 126.98], reach: 1000 };
const seat = { at: map.center, facing: 0, pose: "kneesUp" };
const plan = { by: "someone", source: "https://example.org/bank", checked: "2026-12-20", notes: "Spacing estimated.", seats: [seat] };

test("seating needs a source, distinct spots on the map and supported poses", () => {
  assert.deepEqual(checkSeating(plan, map), []);
  for (const change of [{ source: "" }, { checked: "later" }, { seats: [seat, seat] }, { seats: [] }]) {
    assert.ok(checkSeating({ ...plan, ...change }, map).length);
  }
  for (const change of [{ at: [38, 127] }, { at: null }, { facing: 360 }, { pose: "running" }]) {
    assert.ok(checkSeating({ ...plan, seats: [{ ...seat, ...change }] }, map).length);
  }
});

test("only the nearest 16 people within 60 meters are visible, including height", () => {
  const seats = Array.from({ length: 20 }, (_, i) => ({ x: 20 - i, y: 0, z: 0 }));
  assert.deepEqual(nearby(seats, new Vector3()).map((s) => s.x), Array.from({ length: 16 }, (_, i) => i + 1));
  assert.deepEqual(nearby(seats, new Vector3(1, 60, 0)), [seats[19]]);
  assert.deepEqual(nearby(seats, new Vector3(1, 61, 0)), []);
});

test("only nearby supported seats load, share a draw and leave with Roam", async (t) => {
  const body = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ map: new Texture() }));
  body.name = "kneesUp";
  const load = t.mock.method(GLTFLoader.prototype, "loadAsync", async () => ({ scene: body, animations: [] }));
  const scene = new Scene(), at = new Vector3(100, 0, 0);
  const seats = [0, 1, 10].map((x) => ({ ...seat, at: [x, 0] }));
  const seating = seatingOf(scene, { seats }, (point) => point, (x) => x < 5 ? 0 : x / 2, "/rocketbox");
  seating.follow(at);
  assert.equal(load.mock.callCount(), 0);
  seating.follow(new Vector3());
  await new Promise(setImmediate);
  assert.equal(load.mock.callCount(), 1);
  assert.equal(scene.children.length, 1);
  assert.equal(scene.children[0].count, 2);
  seating.follow(at);
  assert.equal(scene.children[0].visible, false);
  seating.dispose();
  assert.equal(scene.children.length, 0);
});

test("leaving while a pose loads releases it without adding a mesh", async (t) => {
  const body = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ map: new Texture() }));
  body.name = "kneesUp";
  const free = t.mock.method(body.geometry, "dispose");
  t.mock.method(GLTFLoader.prototype, "loadAsync", async () => ({ scene: body, animations: [] }));
  const scene = new Scene(), seating = seatingOf(scene, plan, () => [0, 0], () => 0, "/rocketbox");
  seating.follow(new Vector3());
  seating.dispose();
  await new Promise(setImmediate);
  assert.equal(free.mock.callCount(), 1);
  assert.equal(scene.children.length, 0);
});
