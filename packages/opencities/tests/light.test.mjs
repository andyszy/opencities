import assert from "node:assert/strict";
import { test } from "node:test";
import { buildLight, HOURS } from "../src/engine/light.ts";
import { equator, heaven, skyLight } from "../src/engine/heaven.ts";
import { skyUniforms } from "../src/engine/sky.ts";
import { Matrix3, Vector3 } from "three";

test("the sky keeps partial pictures hidden and restores the headset target", async (t) => {
  const original = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: true });
  t.after(() => { if (original) globalThis.matchMedia = original; else delete globalThis.matchMedia; });
  const eyes = {}, gl = { FRAMEBUFFER_COMPLETE: 1, checkFramebufferStatus: () => 1 };
  let target = eyes, draws = 0;
  const renderer = {
    xr: { enabled: true }, autoClear: true, getContext: () => gl,
    getRenderTarget: () => target, setRenderTarget: (to) => { target = to; },
    getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
    compileAsync: async () => {},
    render() {
      assert.equal(this.xr.enabled, false);
      assert.notEqual(target, eyes);
      draws++;
    },
  };
  for (const still of [true, false]) {
    const u = skyUniforms();
    let sky;
    await new Promise((wake) => { sky = heaven(renderer, u, still, wake); });
    sky.update("noon", .05, 45);
    const first = u.uDome.value, before = draws;
    assert.ok(first);
    for (let i = 0; i < 5; i++) sky.update("noon", .05, 45);
    assert.equal(u.uNextDome.value, first);
    assert.equal(target, eyes);
    assert.ok(renderer.xr.enabled && renderer.autoClear);
    if (still) {
      assert.equal(draws, before);
      assert.equal(u.uDrawn.value, 1);
      sky.update("sunset", 0, 45);
      assert.equal(draws, before + 1);
    } else {
      for (let i = 0; i < 40; i++) sky.update("noon", .05, 45);
      assert.notEqual(u.uDome.value, first);
    }
    sky.dispose();
  }
});

test("the visible celestial pole is above the correct horizon in each hemisphere", () => {
  for (const latitude of [-90, -30, 0, 45, 90]) {
    const local = equator(latitude, new Matrix3()).transpose();
    const pole = new Vector3(0, 0, 1).applyMatrix3(local);
    assert.ok(Math.abs(pole.y - Math.sin(latitude * Math.PI / 180)) < 1e-10);
    assert.ok(pole.z <= 0);
  }
});

test("dawn and ember differ at low sun and blend continuously into daylight", () => {
  assert.ok(skyLight(4, true)[1].y > skyLight(4, false)[1].y);
  for (const elevation of [-9, 2, 12, 40]) {
    for (const morning of [true, false]) {
      const before = skyLight(elevation - .001, morning), after = skyLight(elevation + .001, morning);
      before.forEach((v, i) => assert.ok(v.distanceTo(after[i]) < 1e-5));
    }
  }
});

test("the light reaches each time of day, and shadows never cross the whole city", () => {
  for (const [name, { sun: [x, up, z] }] of Object.entries(HOURS)) assert.ok(up / Math.hypot(x, up, z) > 0.35, name);
  const { uniforms: u, set, settle } = buildLight(), day = u.uSun.value.clone();
  let turns = 0;
  const run = (steps, step) => { for (let i = 0; i < steps; i++) settle(step, 0, () => turns++); };
  run(5, 0.1);
  assert.equal(turns, 0);
  set("night");
  run(300, 0.1);
  assert.equal(turns, 1);
  assert.ok(u.uNight.value > 0.99);
  // One full step is enough, for people who turned motion off.
  set("afternoon");
  run(1, 1);
  assert.equal(turns, 2);
  assert.equal(u.uNight.value, 0);
  assert.ok(u.uSun.value.distanceTo(day) < 1e-6);
});
