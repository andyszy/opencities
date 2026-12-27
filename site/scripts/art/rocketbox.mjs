// Convert the Rocketbox bind pose and Jetpack City motions to the bones used by rides and flying gear.
import * as THREE from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import sharp from "sharp";

// Jetpack's alpha channel is a dye mask, not transparency. The three starter
// sheets put the torso in the middle and sleeves above or below the jeans.
async function clothes(person, picture) {
  const { data, info: { width, height } } = await sharp(picture).raw().toBuffer({ resolveWithObject: true });
  const starter = ["m006", "f007", "m013"].includes(person.id);
  for (let i = 0; i < data.length; i += 4) {
    const mask = data[i + 3] / 255;
    data[i + 3] = 255;
    const x = (i / 4 % width) / width, y = Math.floor(i / 4 / width) / height;
    // The right third holds the face and hair, which use alpha differently.
    if (!starter || !mask || x >= 2 / 3) continue;
    const jacket = (x > 0.2 && x < 0.4667) || (person.id === "f007" ? y < 0.52 : y > 0.43);
    const shade = (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11) / (255 * person.light[jacket ? 0 : 1] ** (1 / 2.2));
    const color = jacket ? [245, 175, 38] : [54, 86, 129];
    for (let c = 0; c < 3; c++) data[i + c] = Math.min(255, data[i + c] * (1 - mask) + color[c] * (0.35 + 0.65 * shade) * mask);
  }
  return sharp(data, { raw: { width, height, channels: 4 } }).removeAlpha().resize(768).jpeg({ quality: 88 }).toBuffer();
}

const rename = (name) => name.replace("Pelvis", "Hips").replace(/^Spine([12])$/, "Spine0$1")
  .replace("L_", "Left").replace("R_", "Right").replace("UpperArm", "Arm").replace("Forearm", "ForeArm")
  .replace("Clavicle", "Shoulder").replace("Thigh", "UpLeg").replace("Calf", "Leg").replace("Toe0", "ToeBase");

export async function avatar(names, clips, person, read, body, moves, picture) {
  // Fingers follow the hand, as in the crowd. Keep the closer mesh for the player.
  const kept = names.filter((n) => !n.includes("Finger")), ids = kept.map((n) => names.indexOf(n));
  const joints = names.map((n) => kept.indexOf(n.replace(/Finger.*/, "Hand")));
  const indices = read(Uint16Array, person.lods[1]), used = [...new Set(indices)], remap = new Map(used.map((v, i) => [v, i]));
  const geometry = new THREE.BufferGeometry().setIndex(Array.from(indices, (i) => remap.get(i)));
  function attribute(name, key, Type, size, map) {
    const data = read(Type, person[key]);
    const values = used.flatMap((i) => Array.from(data.subarray(i * size, i * size + size), map));
    const Attribute = name === "skinIndex" ? THREE.Uint16BufferAttribute : THREE.Float32BufferAttribute;
    geometry.setAttribute(name, new Attribute(values, size));
  }
  attribute("position", "pos", Int16Array, 3, (v) => v / 8192);
  attribute("normal", "nor", Int8Array, 3, (v) => v / 127);
  geometry.normalizeNormals();
  attribute("uv", "uv", Uint16Array, 2, (v) => v / 65535);
  attribute("skinIndex", "joint", Uint8Array, 4, (v) => joints[v]);
  attribute("skinWeight", "weight", Uint8Array, 4, (v) => v / 255);
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial());
  const bones = kept.map((name) => Object.assign(new THREE.Bone(), { name: rename(name) }));
  const parent = kept.map((name, i) => name.endsWith("Clavicle") ? 3 : name.endsWith("Thigh") ? 0 : i - 1);
  const at = (i) => new THREE.Vector3().fromArray(body.joints, 3 * ids[i]);
  const rotation = (i) => new THREE.Quaternion().fromArray(body.q, 4 * ids[i]).normalize();
  bones.forEach((bone, i) => {
    (bones[parent[i]] ?? mesh).add(bone);
    bone.position.copy(at(i));
    if (i) bone.position.sub(at(parent[i]));
  });
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.normalizeSkinWeights();
  mesh.rotation.y = Math.PI;
  const scene = new THREE.Scene();
  scene.add(mesh);
  const animations = [];
  for (const [name, duration, count] of [["idle", 4.2, 12], ["walk", 1, 24], ["run", 0.75, 20], ["jump", 1.85, 20]]) {
    const times = [], positions = [], rotations = bones.map(() => []);
    for (let frame = 0; frame <= count; frame++) {
      const t = frame / count;
      times.push(t * duration);
      clips[name === "idle" || name === "jump" ? "standL" : name].make(body, t % 1, moves);
      if (name === "jump") {
        const tuck = Math.sin(t * Math.PI) ** 4;
        body.bow(1, tuck * 12);
        for (const side of [0, 1]) body.leg(side, [side ? 0.12 : -0.12, moves.ankle + tuck * (side ? 0.24 : 0.14), tuck * 0.14], 5);
      }
      positions.push(...body.at(0));
      bones.forEach((_, i) => {
        const q = rotation(i);
        if (i) q.premultiply(rotation(parent[i]).invert());
        rotations[i].push(...q);
      });
    }
    animations.push(new THREE.AnimationClip(name, duration, [new THREE.VectorKeyframeTrack("Hips.position", times, positions),
      ...bones.map((bone, i) => new THREE.QuaternionKeyframeTrack(`${bone.name}.quaternion`, times, rotations[i]))]));
  }
  // The exporter uses the browser's FileReader even for an in-memory binary.
  globalThis.FileReader ??= class {
    async readAsArrayBuffer(blob) { this.result = await blob.arrayBuffer(); this.onloadend(); }
  };
  const exporter = new GLTFExporter();
  const image = await clothes(person, picture);
  exporter.register((writer) => ({
    name: "Rocketbox",
    afterParse() {
      const { json } = writer;
      json.asset.copyright = "Microsoft (2020), dannomayernotabot (2026) - MIT; see /drive/people-LICENSE.txt";
      json.images = [{ mimeType: "image/jpeg" }];
      writer.pending.push(writer.processBufferViewImage(new Blob([image])).then((view) => { json.images[0].bufferView = view; }));
      json.textures = [{ source: 0 }];
      json.materials[0].pbrMetallicRoughness.baseColorTexture = { index: 0 };
    },
  }));
  return Buffer.from(await exporter.parseAsync(scene, { binary: true, animations }));
}
