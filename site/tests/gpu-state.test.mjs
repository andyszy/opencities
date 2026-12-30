import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { registerHooks } from "node:module";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { places } from "../scripts/butter-result.mjs";
import { pacedVisit, parseStats, watchGpu } from "../scripts/gpu-state.mjs";

const stats = (util, pstate) => `util0 12\nutil1 ${util}\npstate ${pstate}\n`;

const low = stats(97, 3), fine = stats(97, 4);

/** A visit in steps. Each may start a timed part, or end it with "", and then lasts `ms` while the chip reads `gpu`. After `skip` the timer comes late. */
async function watched(t, steps, { visit = { opens: 5 }, ...options } = {}) {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const log = t.mock.method(console, "error", () => {}), seen = [];
  let time = 0, text = fine, reads = 0, over = false, going;
  const go = async (mark) => {
    for (const { part, ms = 0, gpu = fine, skip = 0 } of steps) {
      const last = over;
      if (part !== undefined && !last) seen.push(part);
      text = gpu;
      time += skip;
      if (part !== undefined) mark?.(part);
      for (let n = 0; n < ms; n += 10) { time += 10; t.mock.timers.tick(10); }
      await new Promise(setImmediate);
      // A page goes on until its browser is gone. One step is enough to see that nobody listens.
      if (last) break;
    }
  };
  try {
    const result = await watchGpu((mark) => (going = go(mark)).then(() => visit), { now: () => time, read: () => { reads++; if (text instanceof Error) throw text; return text; }, ...options })
      .finally(async () => { over = true; const before = reads; await going; assert.equal(reads, before, "still reading after the end"); });
    return { ...result, seen, log: log.mock.calls.map((c) => c.arguments.join(" ")).join("\n") };
  } finally { log.mock.restore(); t.mock.timers.reset(); }
}
/** The timed parts of a visit, with something else in place of a few. */
const route = (other = {}) => ["opens", "turn", "low", "across"].flatMap((part) => [
  ...[other[part] ?? [{ ms: part === "opens" ? 400 : 3000 }]].flat().map((step, i) => i ? step : { part, ...step }), { part: "", ms: part === "opens" ? 5000 : 500 }]);

test("a low chip outside the timed parts never costs a visit, and the log says where it was", async (t) => {
  const { log, seen, ...result } = await watched(t, [{ ms: 40000, gpu: low }, { ms: 20 }, ...route()]);
  assert.deepEqual(result, { opens: 5, lowState: false });
  assert.match(log, /kept\n  loading: 40 of 41 readings low, util1 97, pstate 3; the others util1 97, pstate 4; low at 1 to 40 s$/);
  const between = await watched(t, route().map((step) => step.part === "" ? { ...step, gpu: low, ms: step.ms - 10 } : step).flatMap((step) => step.part === "" ? [{ ...step, part: undefined, gpu: fine, ms: 0 }, { part: "", ms: 0 }, { ms: step.ms, gpu: low }, { ms: 10 }] : [step]), { name: "fr/paris a 7" });
  assert.equal(between.lowState, false);
  assert.match(between.log, /^GPU in fr\/paris a 7: kept\n  after opens: /);
  assert.equal((await watched(t, route())).log, "", "nothing to say about a visit without low readings");
});

test("a low chip in a timed part stops the visit as that part ends, also when it is short", { timeout: 10_000 }, async (t) => {
  const parts = ["opens", "turn", "low", "across"];
  for (const part of parts) {
    const { log, seen, ...result } = await watched(t, route({ [part]: { ms: 1000, gpu: low } }));
    assert.deepEqual(result, { lowState: true }, part);
    assert.deepEqual(seen, parts.slice(0, parts.indexOf(part) + 1).flatMap((p) => [p, ""]), "nothing after the spoiled part");
    assert.match(log, new RegExp(`discarded, low for about 1000 of the 1000 ms of ${part}\\n  ${part}: 101 of 102 readings low, util1 97, pstate 3; .*; low at [\\d.]+ to [\\d.]+ s$`));
  }
  // One slower frame can move a p50 or a p95, so one reading is enough in a flight.
  const blip = [{ ms: 990 }, { ms: 10, gpu: low }, { ms: 500 }];
  for (const part of parts.slice(1)) assert.equal((await watched(t, route({ [part]: blip }))).lowState, true, part);
  assert.match((await watched(t, route({ turn: [...blip, ...blip] }))).log, /low for about 40 of the 3000 ms of turn\n  turn: 2 of 302 readings low, .*; low at 6\.4, 7\.9 s$/);
  // The chip wakes from its rest while a place opens.
  assert.equal((await watched(t, route({ opens: [{ ms: 200 }, { ms: 90, gpu: low }, { ms: 200 }] }))).lowState, true);
  const climb = await watched(t, route({ opens: [{ ms: 200 }, { ms: 80, gpu: low }, { ms: 200 }] }));
  assert.equal(climb.lowState, false);
  assert.match(climb.log, /kept, low for about 90 of the 480 ms of opens\n  opens: 8 of 50 readings low/);
  // Busy is 95% and low is 3, as before.
  assert.equal((await watched(t, route({ turn: { ms: 3000, gpu: stats(95, 3) } }))).lowState, true);
  assert.equal((await watched(t, route({ turn: { ms: 3000, gpu: stats(94, 0) } }))).lowState, false);
});

test("a warm-up is never judged, because nobody keeps its numbers", async (t) => {
  const { log, lowState } = await watched(t, route({ turn: { ms: 3000, gpu: low } }), { timed: false });
  assert.equal(lowState, false);
  assert.match(log, /warm-up, so not judged, low for about 3000 of the 3000 ms of turn\n  turn: /);
});

test("only GPU interruptions get a bounded retry, with a rest before every attempt", async () => {
  const events = [], rest = async (ms) => events.push(ms);
  let tries = 0;
  const result = await pacedVisit(async () => {
    events.push("visit");
    return { lowState: ++tries === 1, opens: tries * 3000 };
  }, rest);
  assert.deepEqual(events, [10000, "visit", 10000, "visit"]);
  assert.deepEqual(result, { lowState: false, opens: 6000 });
  tries = 0;
  await assert.rejects(pacedVisit(async () => { tries++; return { lowState: true }; }, rest), /stayed low/);
  assert.equal(tries, 3);
  await assert.rejects(pacedVisit(async () => ({}), rest), /no GPU samples/);
  await assert.rejects(pacedVisit(async () => { throw Error("Incomplete GPU sampling"); }, rest), /Incomplete GPU sampling/);
});

test("missing or incomplete samples stop the measurement", { timeout: 10_000 }, async (t) => {
  for (const bad of ["", "util1 99\n", "pstate 3\n", "util1 x\npstate 3\n", "util1 101\npstate 3\n", "util1 9\nutil1 99\npstate 3\n"]) assert.throws(() => parseStats(bad), /agx_stats/, bad);
  const fails = (steps, why, options) => assert.rejects(watched(t, steps, options), (e) => e.message === "Incomplete GPU sampling" && why.test(e.cause.message));
  const gone = Error("ENOENT");
  for (const timed of [true, false]) {
    await fails([{ ms: 1000, gpu: gone }, ...route()], /ENOENT/, { timed });
    await fails([...route(), { skip: 2000 }], /2500 ms \(after across\)/, { timed });
    assert.equal((await watched(t, [...route(), { skip: 1400 }], { timed })).lowState, false);
    await fails([{ ms: 5000 }], /No timed part/, { timed });
    await fails([...route(), { part: "walk" }], /end of walk/, { timed });
    await fails([...route(), { part: "" }], /out of order/, { timed });
  }
  // It stops at once, also when the page never ends.
  await fails(route({ turn: { ms: 10, gpu: gone } }), /ENOENT/, { visit: new Promise(() => {}) });
  await fails(route({ turn: [{ ms: 500 }, { skip: 90, ms: 500 }] }), /100 ms \(turn\)/);
  assert.equal((await watched(t, route({ turn: [{ ms: 500 }, { skip: 80, ms: 500 }] }))).lowState, false);
});

/** Runs the real page code with a pretend city. It notes what the page did, so the marks can be compared with the clocks. */
function play(fn, args, timedPart, did = []) {
  const gl = { getExtension: () => null, getParameter: () => "Test", readPixels: () => did.push("frame"), isContextLost: () => false, drawingBufferWidth: 1, drawingBufferHeight: 1 };
  const window = { timedPart, measured: {}, cancelAnimationFrame() {} };
  const city = { place: { center: [0, 0], reach: 1 }, setCamera() { window.measured.draws = 1; }, complete: async () => did.push("complete") };
  const world = {
    window, document: { body: {}, querySelector: () => ({ getContext: () => gl }) }, requestAnimationFrame: (next) => setImmediate(next), cancelAnimationFrame() {},
    setTimeout: (next, ms) => { did.push(`wait ${ms}`); setImmediate(next); },
    performance,
    engine: { mountCity: (_, { onReady }) => { did.push("mount"); setImmediate(onReady, city); } },
  };
  return Function(...Object.keys(world), `return ${String(fn).replace('import("/opencities.js")', "engine")}`)(...Object.values(world))(args);
}

test("scheduled attempts close before resting, including warm-ups and retries, without changing pair order", async (t) => {
  const cache = fileURLToPath(new URL("../../.cache/", import.meta.url));
  mkdirSync(cache, { recursive: true });
  const root = mkdtempSync(join(cache, "gpu-test-"));
  const origins = [], due = ["opens", "", "turn", "", "low", "", "across", ""];
  t.mock.timers.enable({ apis: ["Date"] });
  let tell, did, meddle = (payload) => [payload];
  const page = { on() {}, addInitScript() {}, goto(url) { origins.push(url); }, evaluate: async (fn, args) => ({ ...await play(fn, args, tell && ((payload) => { did?.push(payload.split(" ")[0]); tell(payload); }), did), opens: origins.length }) };
  const context = { newPage: async () => page, newCDPSession: async () => {
    // Like Chrome, it only tells a wire that turned Runtime on. The last mark comes with the next answer, at the latest.
    let hear, sent = [], held = [];
    const deliver = (payloads) => { for (const payload of payloads) hear({ name: "timedPart", payload }); };
    tell = undefined;
    return { on: (_, fn) => { hear = fn; }, send: async (name) => {
      sent.push(name);
      if (sent.join() === "Runtime.enable,Runtime.addBinding") tell = (payload) => { deliver(held); held = meddle(payload); };
      if (name === "Runtime.evaluate") deliver(held);
    } };
  }, close: async () => {} };
  let active = false;
  globalThis.fakeBrowser = () => {
    assert.equal(active, false);
    active = true;
    return { newContext: async () => context, version: () => "1", close: async () => { active = false; } };
  };
  const hooks = registerHooks({ resolve: (name, from, next) => name === "playwright-core"
    ? { url: "data:text/javascript,export const chromium = { launch: async () => globalThis.fakeBrowser() };", shortCircuit: true } : next(name, from) });
  const kept = { ...process.env };
  try {
    mkdirSync(join(root, "site/public"), { recursive: true });
    for (const name of ["B", "PHONE", "OUT", "WALK", "RAF", "COUNTS", "STEPS"]) delete process.env[name];
    Object.assign(process.env, { A: root, B: root, RUNS: "2", ANGLE: "metal" });
    const { measure } = await import("../scripts/frames.mjs");
    const names = [];
    const schedule = (attempt) => pacedVisit(() => attempt(async (visit, { name, timed }) => {
      const marks = [], result = await visit((mark) => marks.push(mark));
      assert.deepEqual(marks, due);
      assert.equal(timed, !name.endsWith(" 0"));
      names.push(name);
      return { ...result, lowState: origins.length === 4 };
    }), async () => assert.equal(active, false));
    const { results } = await measure(["fr/paris"], async () => assert.ok(active), schedule);
    assert.deepEqual(names, ["b 0", "a 0", "a 1", "b 1", "b 1", "b 2", "a 2"].map((name) => `fr/paris ${name}`));
    const [b, a] = origins;
    assert.notEqual(a, b);
    assert.deepEqual(origins, [b, a, a, b, b, b, a]);
    assert.deepEqual(results.map((r) => r.visits.map((v) => v.opens)), [[3, 7], [5, 6]]);
    assert.equal(active, false);
    const plain = await measure(["fr/paris"]);
    assert.ok(plain.results[0].visits.every((v) => !("lowState" in v)));
    // Loading, waiting and the 12 frames that warm up each flight stay outside the marks.
    const once = () => measure(["fr/paris"], undefined, (attempt) => attempt((visit) => visit(() => {})));
    did = [];
    await once();
    const frames = (n) => Array(n).fill("frame"), one = ["opens", "mount", "", "complete", "wait 4000", ...["turn", "low", "across"].flatMap((name) => [...frames(12), name, ...frames(120), ""])];
    assert.deepEqual(did.slice(0, one.length), one);
    did = undefined;
    // A page that skips a mark or sends one too many can't be judged, and neither can one that is heard late.
    for (meddle of [(p) => p.startsWith("low") ? [] : [p], (p) => [p, p]]) await assert.rejects(once(), /timed parts came as/);
    meddle = (p) => [p.replace(/\d+$/, (at) => at - 99)];
    await once();
    meddle = (p) => [p.replace(/\d+$/, (at) => at - 100)];
    await assert.rejects(once(), /announced 100 ms late/);
  } finally {
    process.env = kept;
    hooks.deregister();
    delete globalThis.fakeBrowser;
    rmSync(root, { recursive: true, force: true });
  }
});

test("a flagged visit in either set reaches its own place in butter's report", async (t) => {
  const part = { middle: 1, p95: 2, counts: Array(120).fill([1, 1]) };
  let set = 0;
  // Paris is flagged in the first set, London in the repeat and Fareham never.
  globalThis.fakeMeasure = async (_, capture, watch) => {
    assert.equal(typeof watch, "function");
    const now = set++;
    await capture?.();
    return { results: places.flatMap((place, p) => ["a", "b"].map((side) => ({ place, side, visits: Array.from({ length: 7 }, (_, i) => ({
      opens: 5, buffer: [1440, 900], parts: { turn: part, low: part, across: part }, lowState: p === now && side === "b" && i === 6,
    })) }))) };
  };
  const fakes = {
    "./frames.mjs": "export const measure = (...a) => globalThis.fakeMeasure(...a);",
    "./frame-proof.mjs": "export const SIZE = {}; export const proof = async () => ({});",
    sharp: "export default () => ({ composite() { return this }, webp() { return this }, toBuffer: () => Buffer.from('preview') });",
  };
  const hooks = registerHooks({ resolve: (name, from, next) => fakes[name] && from.parentURL?.includes("/butter.mjs")
    ? { url: `data:text/javascript,${encodeURIComponent(fakes[name])}`, shortCircuit: true } : next(name, from) });
  const kept = { ...process.env }, log = t.mock.method(console, "log", () => {});
  try {
    await import("../scripts/butter.mjs");
    const { result: report } = JSON.parse(log.mock.calls[0].arguments[0]);
    assert.deepEqual(places.map((place) => report[place].lowState), [true, true, false]);
    assert.ok(places.every((place) => report[place].timings.opens.every((visits) => visits.length === 7)));
  } finally {
    log.mock.restore();
    process.env = kept;
    hooks.deregister();
    delete globalThis.fakeMeasure;
  }
});
