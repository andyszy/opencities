import * as THREE from "three";
import type { Ground } from "../hills.ts";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

type Pose = "kneesUp" | "crossLegged";
export type Seating = { seats: { at: [number, number]; facing: number; pose: Pose }[] };
type Seat = { x: number; y: number; z: number; pose: Pose; matrix: THREE.Matrix4 };
const NEAR = 60, MOST = 16;

export function nearby(seats: Seat[], at: THREE.Vector3) {
  const distance = (s: Seat) => (s.x - at.x) ** 2 + (s.z - at.z) ** 2 + (s.y - at.y) ** 2;
  const list = seats.filter((s) => distance(s) <= NEAR ** 2);
  return list.length <= MOST ? list : list.sort((a, b) => distance(a) - distance(b)).slice(0, MOST);
}

/** These are scenery, not avatars. Only a nearby pose needs its model. */
export function seatingOf(scene: THREE.Scene, plan: Seating, spot: (at: [number, number]) => readonly [number, number], ground: Ground, folder: string) {
  const seats: Seat[] = [];
  for (const { at, facing, pose } of plan.seats) {
    if (pose !== "kneesUp" && pose !== "crossLegged") throw new Error("Unknown seating pose");
    const [x, z] = spot(at), y = ground(x, z), d = 0.5;
    const dx = ground(x + d, z) - ground(x - d, z), dz = ground(x, z + d) - ground(x, z - d);
    if (!Number.isFinite(y) || !(Math.hypot(dx, dz) <= 0.18)) continue;
    const tilt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-dx, 1, -dz).normalize());
    const matrix = new THREE.Matrix4().makeRotationFromQuaternion(tilt).multiply(new THREE.Matrix4().makeRotationY(-facing * Math.PI / 180));
    seats.push({ x, y, z, pose, matrix: matrix.setPosition(x, y, z) });
  }
  const loader = new GLTFLoader(), batches = new Map<Pose, THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>>(), asked = new Set<Pose>();
  let gone = false, visible: Seat[] = [];
  const last = new THREE.Vector3(Infinity, Infinity, Infinity);
  const draw = (pose: Pose) => {
    const mesh = batches.get(pose);
    if (!mesh) return;
    mesh.count = 0;
    for (const s of visible) if (s.pose === pose) mesh.setMatrixAt(mesh.count++, s.matrix);
    mesh.visible = mesh.count > 0;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.boundingSphere = null;
  };
  const load = async (pose: Pose) => {
    const { scene: model } = await loader.loadAsync(`${folder}/${pose}.glb`);
    const body = model.getObjectByName(pose);
    if (!(body instanceof THREE.Mesh) || !(body.material instanceof THREE.MeshStandardMaterial) || !body.material.map) throw new Error(`Invalid seated model: ${pose}`);
    const map = body.material.map;
    body.material.dispose();
    if (gone) { map.dispose(); body.geometry.dispose(); return; }
    map.colorSpace = THREE.NoColorSpace;
    map.needsUpdate = true;
    const mesh = new THREE.InstancedMesh(body.geometry, new THREE.MeshLambertMaterial({ map }), MOST);
    batches.set(pose, mesh);
    scene.add(mesh);
    draw(pose);
  };
  return {
    follow(at: THREE.Vector3) {
      if (last.distanceToSquared(at) < 1) return;
      last.copy(at);
      const next = nearby(seats, at);
      if (next.length === visible.length && next.every((s, i) => s === visible[i])) return;
      visible = next;
      for (const s of visible) if (!asked.has(s.pose)) {
        asked.add(s.pose);
        void load(s.pose).catch((error) => { if (!gone) console.warn("Could not load seated figure", error); });
      }
      batches.forEach((_, pose) => draw(pose));
    },
    dispose() {
      gone = true;
      for (const mesh of batches.values()) {
        mesh.removeFromParent();
        mesh.material.map?.dispose();
        mesh.material.dispose();
        mesh.geometry.dispose();
        mesh.dispose();
      }
    },
  };
}
