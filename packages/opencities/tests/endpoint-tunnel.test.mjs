import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { groundOf } from "../src/engine/hills.ts";
import { buildRails, deltas, lineOf } from "../src/engine/rails.ts";
import { extendTunnel } from "../src/engine/subway.ts";
import { timeline } from "../src/engine/timetable.ts";
import { followTrain } from "../src/engine/train-follow.ts";

const read = (id, file = "rails") => JSON.parse(readFileSync(new URL(`../../../places/${id}/${file}.json`, import.meta.url)));
const p = (x, z, y) => ({ x, z, y });
// Exact scene vertices from the roofed leads and route lines in rails.json.
// Limit the trials to the Queens approach and the Ocean Park side of the hill.
const queens = [
  { lines: ["7", "<7>"], mouth: p(3157, 1926.6, 7.1), join: p(3078.1, 1951, 6.5), limit: p(2589.5, 1886.7, 1.1) },
  { lines: ["7", "<7>"], mouth: p(3158.3, 1930.7, 7.1), join: p(3081.4, 1954.7, 6.6), limit: p(2587.6, 1890.6, 1.1) },
];
const ocean = [
  { lines: ["SIL"], mouth: p(912.9, 3941.9, 27.5), join: p(873.9, 3864.3, 25.4), limit: p(609.6, 3431.3, 45.7) },
  { lines: ["SIL"], mouth: p(918, 3940.1, 27.9), join: p(891.2, 3879.2, 25.2), limit: p(631, 3452.8, 45.2) },
];

for (const [id, sections] of [["us/new-york", queens], ["hk/hong-kong", ocean]]) {
  test(`${id}: one continuous graded bed per mouth in either direction`, async (t) => {
    const original = read(id), data = sections.reduce(extendTunnel, original);
    const ground = groundOf(read(id, "scene").hills);
    assert.deepEqual(original, read(id));
    assert.equal(data.of, original.of);
    assert.equal(data.platforms, original.platforms);
    assert.equal(data.tracks.length, original.tracks.length);
    const tubes = data.tracks.filter((track, i) => track !== original.tracks[i]);
    assert.equal(tubes.length, 2);
    for (const [i, route] of data.routes.entries()) {
      const old = original.routes[i];
      if (!sections[0].lines.includes(route.name)) {
        assert.equal(route, old);
        continue;
      }
      const gap = old.hidden.findIndex(([a, b]) => b - a > 3000);
      const [a, b] = old.hidden[gap], [from, to] = route.hidden[gap];
      const spec = sections[a ? 0 : 1];
      assert.equal(route.stops, old.stops);
      assert.equal(route.hidden.length, old.hidden.length);
      assert.equal(a ? to : from, a ? b : a);
      assert.ok((a ? from - a : b - to) > 500 && to - from > 2000);
      old.hidden.forEach((h, j) => { if (j !== gap) assert.equal(route.hidden[j], h); });
      const line = lineOf(route.line), at = line.findIndex((q) => q.x === spec.mouth.x && q.z === spec.mouth.z);
      const track = tubes.find((v) => v[1] === spec.mouth.x * 10);
      const bed = lineOf(track, 1), lead = original.tracks[data.tracks.indexOf(track)];
      assert.deepEqual(track.slice(0, lead.length), lead);
      assert.deepEqual(bed.at(-1), spec.limit);
      bed.forEach((q, j) => {
        const s = line[at + (a ? j : -j)];
        assert.ok(Math.hypot(q.x - s.x, q.y - s.y, q.z - s.z) < 1e-6);
        if (!j) return;
        const prev = bed[j - 1], run = Math.hypot(q.x - prev.x, q.z - prev.z);
        assert.ok(run > 0 && Math.abs(q.y - prev.y) <= 0.07 * run + 0.1);
      });

      // Isolate the actual trip on its two beds, without any city adapter.
      const [, name] = data.trips.find(([r]) => r === i), train = data.trains[name];
      const lengths = train.cars.map((c) => data.cars[c.replace(/^-/, "")].long);
      const time = timeline(route, lengths.reduce((n, l) => n + l + 0.6, 0), train.speed);
      const scene = await buildRails({ ...data, tracks: tubes, of: tubes.map((v) => data.of[data.tracks.indexOf(v)]),
        platforms: [], routes: [route], trips: [[0, name, 0]], period: 3600 },
        ground, { defines: {}, uniforms: {} }, async () => {}, id.slice(0, 2), { color: "#aaa", flat: true },
        { id, center: [0, 0], roads: [] });
      t.after(() => scene.dispose());
      const car = scene.movers[0];
      let follow, previous;
      let inside = false, outside = false, hidden = false;
      for (let sec = 0; sec < time.total; sec++) {
        const s = time.at(sec) - lengths[0] / 2, depth = a ? s - a : b - s;
        if (depth < -40 || depth > 700) continue;
        scene.clock(sec);
        if (depth > 650) hidden ||= car.y === -1e4;
        if (depth > 500) continue;
        follow ??= followTrain(car, 0, scene.footing);
        const step = follow();
        assert.ok(step && Math.abs(step.y - (previous ?? step.y)) < 2, `${route.name} at ${depth} m`);
        previous = step.y;
        if (depth > 10) assert.ok(step.frame, `${route.name} lost the tunnel at ${depth} m`);
        if (depth > 450) inside = true;
        if (depth < -10) outside ||= !step.frame;
      }
      assert.ok(inside && outside && hidden);
    }
  });
}

test("SIL southern leads lack a continuous grade: over 3 m of rise within 4 m of each tip", () => {
  const data = read("hk/hong-kong");
  for (const [x, next, end] of [[-926.8, -967.1, -1249.7], [-929.2, -966.3, -1250.7]]) {
    const track = data.tracks.find((v) => v[0] === 8 && v[1] === x * 10);
    const lead = lineOf(track, 1), tip = lead.at(-1);
    const path = data.routes.filter((r) => r.name === "SIL").flatMap((r) => lineOf(r.line));
    const q = path.find((v) => v.x === next);
    assert.ok(q.y - tip.y > 3 && Math.hypot(q.x - tip.x, q.z - tip.z) < 4);
    assert.equal(extendTunnel(data, { lines: ["SIL"], mouth: lead[0], join: q, limit: path.find((v) => v.x === end) }), data);
  }
});

test("missing, conflicting or unbounded surveys leave the original data alone", () => {
  const mouth = p(0, 0, -5), join = p(70, 0, -6), limit = p(300, 0, -8);
  const spec = { lines: ["L", "X"], mouth, join, limit };
  const track = [9, ...deltas([mouth, p(45, 0, -6)])];
  const route = { name: "L", long: 900, hidden: [[100, 900]], stops: [],
    line: deltas([p(-100, 0, -5), mouth, join, limit, p(800, 0, -8)]) };
  const data = { tracks: [track], cars: {}, routes: [route, { ...route, name: "X" }] };
  const opened = extendTunnel(data, spec);
  assert.deepEqual(opened.routes[0].hidden, [[364, 900]]);
  assert.equal(extendTunnel(opened, spec), opened);
  for (const change of [{ tracks: [] }, { tracks: [track, track] }, { routes: [route] },
    { routes: [route, { ...route, name: "X", line: deltas([p(-100, 0, -5), mouth, join, p(150, 2, -6), limit, p(800, 0, -8)]) }] },
    { routes: data.routes.map((r) => ({ ...r, hidden: [[100, 700]] })) }]) {
    const input = { ...data, ...change };
    assert.equal(extendTunnel(input, spec), input);
  }
  for (const change of [{ limit: p(800, 0, -8) }, { limit: p(300, 0, -9) }, { join: mouth }]) {
    assert.equal(extendTunnel(data, { ...spec, ...change }), data);
  }
});
