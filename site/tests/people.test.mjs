import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { readCrowd } from "../../packages/opencities/src/engine/explore/crowd.ts";
import { residents } from "../../packages/opencities/src/engine/explore/walkers.ts";
import { PEOPLE } from "opencities-live/rules";

test("each selectable visitor has a portrait and a self-contained rig for motion and rides", () => {
  for (const id of PEOPLE) {
    const file = (ext) => readFileSync(new URL(`../public/drive/rocketbox/${ext}`, import.meta.url));
    const model = file(`${id}.glb`);
    const gltf = JSON.parse(model.subarray(20, 20 + model.readUInt32LE(12)));
    const bones = gltf.skins[0].joints.map((i) => gltf.nodes[i].name);
    for (const joint of ["Hips", "Spine01", "Spine02", "Head", "LeftHand", "RightHand", "LeftFoot", "RightFoot"]) assert.ok(bones.includes(joint), joint);
    for (const action of ["idle", "walk", "run", "jump"]) assert.ok(gltf.animations.some((clip) => clip.name === action && clip.channels.length >= bones.length), action);
    assert.ok(gltf.bufferViews[gltf.images[0].bufferView]);
    assert.equal(file(`looks/${id}.webp`).toString("ascii", 8, 12), "WEBP");
  }
});

test("every street activity has a seamless pose and wrist loop for each packed figure", () => {
  const bytes = gunzipSync(readFileSync(new URL("../public/drive/people.bin", import.meta.url)));
  const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  assert.throws(() => readCrowd(data.slice(0, -1)), /Incomplete/);
  const { figures, clips } = readCrowd(data);
  const paths = Array.from({ length: 500 }, (_, i) => ({ seed: i / 500, wide: 1, long: 24, dx: 1, dz: 0, x: i, z: 0, verge: 4 }));
  for (const [rain, lawn] of [[false, false], [false, true], [true, false]]) {
    for (const p of residents(paths, figures.length, 1000, () => lawn, rain)) {
      assert.ok(figures[p.who] && clips[p.way] && clips[p.rest], p.way);
    }
  }
  for (const { poses, hand, geometry, lods: [near, far] } of figures) {
    // The far mesh loses the jaw and the feet, so nobody close by may get it.
    assert.ok(near.geometry.index.count > 2 * far.geometry.index.count);
    for (const { geometry: { index } } of [near, far]) assert.ok(Math.max(...index.array) < geometry.attributes.position.count);
    const { data, width, height } = poses.image;
    assert.ok(Math.max(...geometry.attributes.joint.array) * 3 < height);
    for (const { first, count } of Object.values(clips)) {
      const end = first + count;
      assert.ok(count && end < width);
      assert.deepEqual(hand.subarray(first * 3, first * 3 + 3), hand.subarray(end * 3, end * 3 + 3));
      for (let row = 0; row < height; row++) {
        const i = (row * width + first) * 4, j = (row * width + end) * 4;
        assert.deepEqual(data.subarray(i, i + 4), data.subarray(j, j + 4));
      }
    }
  }
});
