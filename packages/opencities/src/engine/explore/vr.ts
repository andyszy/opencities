import * as THREE from "three";
import type { explorer, Landing } from "./index.ts";
import { KEY_WIDTH, pacer, PINCH_KEYS, pinchKey, pinchTurn, raiseFor, type Roam, snap, stick, turned } from "./headset.ts";

type Person = NonNullable<Awaited<ReturnType<typeof explorer>>>;
/** How long the button to leave is held, in seconds, so nobody leaves by accident. */
const HOLD = 1;
/** How far people see over the city at first, in meters. */
const FAR = 3200;

/** A small board with the controls, on the left hand. */
function boardOf(text: string, key = false, fit = false) {
  const page = document.createElement("canvas"), pen = page.getContext("2d")!, W = key ? 128 : 768, size = key ? 70 : 40, pad = key ? 15 : 36;
  const font = `500 ${size}px system-ui, sans-serif`;
  pen.font = font;
  const lines = text.split("\n").flatMap((line) => {
    const out = [""];
    for (const word of line.split(" ")) { const next = `${out[out.length - 1]} ${word}`.trim(); if (out[out.length - 1] && pen.measureText(next).width > W - pad * 2) out.push(word); else out[out.length - 1] = next; }
    return out;
  });
  page.width = W; page.height = lines.length * size * 1.4 + pad * 2;
  Object.assign(pen, { font, textAlign: "center", textBaseline: "middle", fillStyle: "#0a0a0a" });
  pen.fillRect(0, 0, page.width, page.height);
  pen.fillStyle = "#ffffff";
  lines.forEach((line, i) => pen.fillText(line, W / 2, pad + (i + 0.5) * size * 1.4, fit ? W - pad * 2 : undefined));
  const wide = 0.3, high = (wide * page.height) / W, map = new THREE.CanvasTexture(page);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(wide, high), new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
  board.position.set(0, 0.06 + high / 2, -0.06);
  board.rotation.x = -0.5;
  return board;
}

/** Shows the city in a headset, seen through the eyes of the person roaming. The session has already started. */
export async function wear({ session, renderer, scene, camera, person, help, pinch }: { session: XRSession; renderer: THREE.WebGLRenderer; scene: THREE.Scene; /** Follows the head, for whatever loads by what is in view. */ camera: THREE.PerspectiveCamera; person: Person; help: string; pinch?: { help: string; active: (on: boolean) => void } }) {
  // Without a floor, the headset counts from where the head was at first.
  const floor = await session.requestReferenceSpace("local-floor").then(() => true, () => false);
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType(floor ? "local-floor" : "local");
  await renderer.xr.setSession(session);

  /** Where the room stands in the city. The person is always right under the head. */
  const room = new THREE.Group(), eyes = new THREE.PerspectiveCamera(90, 1, 0.2, 60_000), roam: Roam = { facing: person.facing(), ahead: 0, side: 0, fast: false, lift: 0, step: [0, 0] };
  const head = new THREE.Vector3(), before = new THREE.Vector3(), tilt = new THREE.Quaternion(), front = new THREE.Vector3(), turnBy = snap(), pace = pacer(FAR);
  let turn = 0, raise = 0, started = false, leaving = 0, pressed = false, shown = 25, far = FAR;
  room.add(eyes);

  const own: { dispose: () => void }[] = [], paint = (color: string, more = {}) => { const m = new THREE.MeshBasicMaterial({ color, ...more }); own.push(m); return m; }, shape = <T extends THREE.BufferGeometry>(g: T) => { own.push(g); return g; };
  const grip = shape(new THREE.CapsuleGeometry(0.018, 0.09, 4, 10).rotateX(Math.PI / 2)), dark = paint("#23282d"), board = boardOf(help);
  own.push(board.geometry, board.material, board.material.map!);
  // Where the trigger takes someone: a row of dots, and a ring on the ground.
  const DOTS = 48, over = { depthTest: false, transparent: true }, dots = new THREE.InstancedMesh(shape(new THREE.SphereGeometry(0.012, 8, 6)), paint("#f3c56b", over), DOTS), ring = new THREE.Mesh(shape(new THREE.RingGeometry(0.3, 0.4, 32).rotateX(-Math.PI / 2)), paint("#f3c56b", { ...over, side: THREE.DoubleSide })), dot = new THREE.Matrix4();
  for (const o of [dots, ring]) { o.renderOrder = 40; o.frustumCulled = o.visible = false; }
  scene.add(room, dots, ring);
  let aiming: THREE.Object3D | null = null, spot: Landing | null = null;
  // Safari has no input sources between pinches. Keep the strip level, below the horizon.
  const strip = new THREE.Group(), ray = new THREE.Ray();
  const tiles: ReturnType<typeof boardOf>[] = [];
  strip.visible = false;
  room.add(strip);
  let owner: THREE.Object3D | null = null, key: ReturnType<typeof pinchKey> = null, hints = 12;
  const cancel = () => {
    if (!owner) return;
    for (const tile of tiles) tile.material.color.set("#ffffff");
    if (aiming === owner) { aiming = null; spot = null; }
    owner = null; key = null; leaving = 0;
  };
  const controls = () => {
    if (!pinch) return;
    const visible = !Array.from(session.inputSources).some((s) => s.gamepad);
    if (visible === strip.visible) return;
    strip.visible = visible;
    pinch.active(visible);
    if (!visible) return cancel();
    if (strip.children.length) return;
    for (const [i, label] of [...PINCH_KEYS, pinch.help].entries()) {
      const button = i < PINCH_KEYS.length, tile = boardOf(label, button, true);
      tiles.push(tile);
      own.push(tile.geometry, tile.material, tile.material.map!);
      Object.assign(tile.material, over, { depthWrite: false });
      tile.renderOrder = 41;
      tile.rotation.x = 0;
      tile.scale.setScalar(button ? KEY_WIDTH * 0.9 / 0.3 : 2);
      tile.position.set(button ? (i - (PINCH_KEYS.length - 1) / 2) * KEY_WIDTH : 0, button ? 0 : 0.1 + tile.geometry.parameters.height, 0);
      strip.add(tile);
    }
  };
  controls();
  session.addEventListener("inputsourceschange", controls);
  session.addEventListener("visibilitychange", cancel);
  const aim = (hand: THREE.Object3D) => {
    ray.origin.setFromMatrixPosition(hand.matrixWorld);
    ray.direction.set(0, 0, -1).transformDirection(hand.matrixWorld);
    return ray;
  };
  const hands = [0, 1].map((i) => {
    const hand = renderer.xr.getController(i), body = new THREE.Mesh(grip, dark);
    const on = {
      connected: (e: { data: XRInputSource }) => {
        // A look or a pinch has nothing to hold.
        body.visible = Boolean(e.data.gamepad) && e.data.targetRayMode === "tracked-pointer";
        if (e.data.handedness === "left" && body.visible) hand.add(board);
      },
      disconnected: () => { body.visible = false; if (board.parent === hand) board.removeFromParent(); if (owner === hand) cancel(); if (aiming === hand) aiming = null; },
      selectstart: ({ data }: { data: XRInputSource }) => {
        if (!pinch || data.targetRayMode !== "transient-pointer" || data.gamepad) { aiming = hand; return; }
        if (owner || !started || !hand.visible || !strip.visible || session.visibilityState !== "visible") return;
        // Only the initial ray follows the gaze. Lock the choice until release.
        owner = hand;
        hand.updateMatrixWorld();
        const { origin, direction } = aim(hand).clone().applyMatrix4(strip.matrixWorld.clone().invert());
        const distance = -origin.z / direction.z, x = origin.x + distance * direction.x, y = origin.y + distance * direction.y;
        const note = tiles[PINCH_KEYS.length];
        key = distance > 0 ? pinchKey(x, y, hints > 0 ? 2 * note.geometry.parameters.height : 0) : null;
        PINCH_KEYS.forEach((label, i) => { if (key === label) tiles[i].material.color.set("#f3c56b"); });
        if (key === "?") hints = hints > 0 ? 0 : Infinity;
        else hints = 0;
        if (!key) {
          aiming = hand;
          spot = person.throw(ray.origin, ray.direction).spot;
        }
      },
      select: () => {
        if (owner !== hand || !hand.visible || session.visibilityState !== "visible") return;
        turn += pinchTurn(key);
        if (aiming === hand && spot) person.land(spot);
        cancel();
      },
      selectend: () => { if (owner === hand) return cancel(); if (aiming !== hand) return; aiming = null; if (spot) person.land(spot); spot = null; },
    };
    body.visible = false;
    hand.add(body);
    room.add(hand);
    for (const [name, f] of Object.entries(on)) hand.addEventListener(name as "connected", f as never);
    // The controllers may have been there before anyone listened.
    const source = session.inputSources[i];
    if (source) on.connected({ data: source });
    return { hand, body, off() { for (const [name, f] of Object.entries(on)) hand.removeEventListener(name as "connected", f as never); body.removeFromParent(); hand.removeFromParent(); } };
  });
  person.embody(roam);

  const read = (dt: number) => {
    roam.ahead = roam.side = roam.lift = 0;
    roam.fast = false;
    let leave = false, press = false;
    for (const { gamepad: pad, handedness } of session.inputSources) {
      if (!pad) continue;
      const down = (i: number) => Boolean(pad.buttons[i]?.pressed), x = pad.axes[2] ?? pad.axes[0] ?? 0, y = pad.axes[3] ?? pad.axes[1] ?? 0;
      if (down(1) || down(3)) roam.fast = true;
      if (handedness === "right") {
        turn += turnBy(x);
        roam.lift = Number(down(4)) - Number(down(5));
      } else {
        roam.side = stick(x); roam.ahead = -stick(y);
        press = down(4); leave = down(5);
      }
    }
    if (press && !pressed) shown = board.visible ? 0 : Infinity;
    pressed = press;
    shown -= dt;
    board.visible = shown > 0;
    if (owner && (!owner.visible || session.visibilityState !== "visible")) cancel();
    if (strip.visible) {
      hints -= dt;
      tiles[PINCH_KEYS.length].visible = hints > 0;
      roam.lift = Number(key === "↑") - Number(key === "↓");
      leave = key === "×";
    }
    leaving = leave ? leaving + dt : 0;
    if (leaving > HOLD) { leaving = 0; void session.end().catch(() => {}); }
  };

  return {
    eyes,
    /** How far the haze sits, for how fast this headset draws. */
    get far() { return far; },
    /** How large a meter is on the screen, for lamps and lights. */
    scale() { const [eye] = renderer.xr.getCamera().cameras; return eye ? (eye.viewport!.w / 2) * eye.projectionMatrix.elements[5] : 1; },
    /** Reads the head and the controllers, before the person moves. */
    sense(dt: number, ms: number) {
      const views = renderer.xr.getCamera().cameras;
      if (views.length) {
        head.set(0, 0, 0);
        for (const v of views) head.addScaledVector(v.position, 1 / views.length);
        tilt.copy(views[0].quaternion);
        // Looking straight up or down, the top of the head still says which way is forward.
        front.set(0, 0, -1).applyQuaternion(tilt);
        if (Math.abs(front.y) > 0.9) { const up = front.y > 0 ? -1 : 1; front.set(0, up, 0).applyQuaternion(tilt); }
        const yaw = Math.atan2(-front.x, -front.z);
        if (strip.visible) {
          strip.rotation.y = yaw;
          strip.position.set(0, -0.42, -1.2).applyQuaternion(strip.quaternion).add(head);
        }
        if (!started) { started = true; turn = person.facing() - yaw; raise = floor ? raiseFor(head.y) : raiseFor(0); before.copy(head); }
        read(dt);
        roam.facing = turn + yaw;
        const dx = head.x - before.x, dz = head.z - before.z;
        // A larger jump is the headset finding its place again, not a step.
        if (Math.hypot(dx, dz) < 0.5) { const [x, z] = turned(dx, dz, turn); roam.step[0] += x; roam.step[1] += z; }
        before.copy(head);
      }
      const target = pace(ms, 1000 / (session.frameRate ?? 72));
      far += (target - far) * Math.min(1, dt);
    },
    /** Puts the head over the person, after they moved. */
    place() {
      const [x, z] = turned(head.x, head.z, turn);
      room.position.set(person.at.x - x, person.at.y + raise, person.at.z - z);
      room.rotation.y = turn;
      room.updateMatrixWorld();
      camera.position.copy(head).applyMatrix4(room.matrixWorld);
      camera.quaternion.copy(room.quaternion).multiply(tilt);
      // Wider than both eyes, so what comes into view next is already loading.
      Object.assign(camera, { fov: 100, aspect: 1.1, near: eyes.near });
      camera.clearViewOffset();
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      dots.visible = Boolean(aiming);
      if (aiming) {
        const { origin: from, direction } = aim(aiming), path = person.throw(from, direction);
        spot = path.spot;
        dots.count = Math.min(DOTS, path.line.length);
        path.line.slice(0, DOTS).forEach((p, i) => dots.setMatrixAt(i, dot.makeScale(...new Array(3).fill(1 + p.distanceTo(from) * 0.25) as [number, number, number]).setPosition(p)));
        dots.instanceMatrix.needsUpdate = true;
      } else spot = null;
      ring.visible = Boolean(spot);
      if (spot) ring.position.set(spot.x, spot.y + 0.04, spot.z);
    },
    /** Takes everything away again. The session ends by itself or by whoever calls this. */
    remove() {
      if (strip.visible) pinch?.active(false);
      session.removeEventListener("inputsourceschange", controls);
      session.removeEventListener("visibilitychange", cancel);
      person.embody(null);
      for (const h of hands) h.off();
      board.removeFromParent();
      for (const o of [room, dots, ring]) o.removeFromParent();
      dots.dispose();
      for (const o of own) o.dispose();
    },
  };
}
