import assert from "node:assert/strict";
import test from "node:test";
import { PerspectiveCamera, Scene, Vector3 } from "three";
import { WebXRManager } from "three/src/renderers/webxr/WebXRManager.js";
import { wear } from "../../packages/opencities/src/engine/explore/vr.ts";
import { emulate } from "../src/lib/vr-emulator.ts";
import en from "../src/i18n/en.json" with { type: "json" };

// Run the emulator through three.js's actual XR input and frame handling without a GPU.
test("pinches work between frames, stop on cancellation and never leave a controller behind", async () => {
  const events = new EventTarget(), noop = () => {};
  let next, roam, landed = 0, shown;
  Object.assign(globalThis, {
    addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events),
    WebGL2RenderingContext: class {},
    requestAnimationFrame: (fn) => { next = fn; return 1; }, cancelAnimationFrame: noop,
    document: { createElement: () => ({ getContext: () => ({ measureText: () => ({ width: 10 }), fillText: noop, fillRect: noop }) }) },
  });
  emulate(() => false, true);
  const session = await navigator.xr.requestSession("immersive-vr");
  const renderer = { getRenderTarget: noop, setRenderTarget: noop, getPixelRatio: () => 1, getSize: noop, setSize: noop, setPixelRatio: noop, setRenderTargetFramebuffer: noop };
  renderer.xr = new WebXRManager(renderer, { getContextAttributes: () => ({ xrCompatible: true }), drawingBufferWidth: 1600, drawingBufferHeight: 900 });
  const person = {
    at: new Vector3(), facing: () => 0.8, embody: (r) => { roam = r; },
    throw: () => ({ line: [], spot: { x: 1, y: 0, z: 1 } }), land: () => landed++,
  };
  const options = { renderer, scene: new Scene(), camera: new PerspectiveCamera(), person, help: en["walk.vr.help"], pinch: { help: en["walk.vr.pinch"], active: (on) => { shown = on; } } };
  let vr = await wear({ ...options, session });
  const frame = () => { next(performance.now()); vr.sense(0.05, 50); vr.place(); };
  const key = (code, down) => events.dispatchEvent(Object.assign(new Event(down ? "keydown" : "keyup"), { code, preventDefault: noop }));
  frame();
  assert.equal(shown, true);
  assert.equal(session.inputSources.length, 0);
  key("Digit1", true);
  assert.equal(session.inputSources[0].gamepad, null);
  frame();
  assert.equal(roam.facing, 0.8);
  key("Digit1", false);
  frame();
  assert.equal(roam.facing, 0.8 + Math.PI / 6);
  key("Digit2", true); key("Digit2", false); frame();
  assert.ok(Math.abs(roam.facing - 0.8) < 1e-9);
  key("Digit5", true); key("Digit5", false); frame();
  // Aim at the visible help text. Dismissing it must not teleport through it.
  events.dispatchEvent(Object.assign(new Event("pointermove"), { buttons: 1, movementX: 0, movementY: 40 }));
  key("KeyT", true); key("KeyT", false); frame();
  assert.equal(landed, 0);
  for (const [code, lift] of [["Digit3", 1], ["Digit4", -1]]) {
    key(code, true); frame();
    assert.equal(roam.lift, lift);
    key(code, false); frame();
    assert.equal(roam.lift, 0);
  }
  key("Digit3", true); frame();
  session.visibilityState = "visible-blurred";
  session.dispatchEvent(new Event("visibilitychange"));
  session.visibilityState = "visible";
  frame();
  assert.equal(roam.lift, 0);
  key("Digit3", false);
  key("KeyT", true); frame();
  events.dispatchEvent(new Event("blur")); frame();
  assert.equal(landed, 0);
  key("KeyT", true); key("KeyT", false);
  assert.equal(landed, 1);
  assert.equal(session.inputSources.length, 0);
  key("Digit6", true); frame(); key("Digit6", false);
  assert.equal(renderer.xr.isPresenting, true);
  key("Digit6", true);
  for (let i = 0; i < 21 && renderer.xr.isPresenting; i++) frame();
  assert.equal(renderer.xr.isPresenting, false);
  vr.remove();
  assert.equal(roam, null);
  assert.equal(shown, false);

  emulate(() => false);
  const controllers = await navigator.xr.requestSession("immersive-vr");
  vr = await wear({ ...options, session: controllers });
  frame();
  assert.equal(shown, false);
  key("KeyW", true); key("KeyE", true); key("ShiftLeft", true); frame();
  assert.equal(roam.ahead, 1);
  assert.equal(roam.fast, true);
  assert.equal(roam.facing, 0.8 - Math.PI / 6);
  key("KeyT", true); frame(); key("KeyT", false);
  assert.equal(landed, 2);
  await controllers.end();
  vr.remove();
});
