/** Notices when the M2's graphics chip was busy but stayed in a low power state while a visit was being timed, so its times may be slow. */
import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const STATS = "/sys/devices/platform/soc/206400000.gpu/agx_stats";
/** Milliseconds between two readings, and how long without one is too long: anywhere in a visit, and in a timed part. */
const EVERY = 10, MOST = 2000, MOST_TIMED = 100;
/** In a timed part, this long without a reading, about one frame, could hide a low moment that matters. So it counts as low. */
const UNSEEN = 25;
/**
 * How much low time spoils a timed part. In a flight it is any at all: one slower frame can move its p50 or p95, wherever it falls, and one visit can
 * turn a verdict that needs every pair to agree. The opening starts on a chip that wakes from its rest, so there it takes 100 ms, and less is only logged.
 */
const spoils = ({ name, low }) => name === "opens" ? low >= 100 : low > 0;

/** Reads "util1 99" and "pstate 3". Throws unless each is there exactly once. */
export function parseStats(text) {
  const read = (name) => {
    const found = [...text.matchAll(new RegExp(`^[ \\t]*${name}[ \\t]+(\\d+)[ \\t]*$`, "gm"))];
    if (found.length !== 1) throw Error(`No single ${name} in agx_stats`);
    return Number(found[0][1]);
  };
  const util = read("util1"), pstate = read("pstate");
  if (util > 100) throw Error(`Impossible util1 in agx_stats: ${util}`);
  return { util, pstate };
}

/** What the readings looked like in each part with a low one or with unseen time, and when the low ones came, for the log. */
function describe(readings, parts, began) {
  const seconds = (ms) => Math.round(ms - began) / 1000;
  const span = (list, read) => {
    const all = list.map(read), from = Math.min(...all), to = Math.max(...all);
    return from === to ? `${from}` : `${from} to ${to}`;
  };
  const whereIs = ({ from, to }) => {
    const before = parts.findLast((part) => part.from <= to);
    return !before ? "loading" : from <= (before.to ?? Infinity) ? before.name : `after ${before.name}`;
  };
  return [...Map.groupBy(readings, whereIs)].flatMap(([where, all]) => {
    const low = all.filter((r) => r.low), rest = all.filter((r) => !r.low), part = parts.find((p) => p.name === where);
    if (!low.length && !part?.low) return [];
    const times = [];
    all.forEach((r, i) => { if (r.low) all[i - 1]?.low ? times.at(-1).push(r) : times.push([r]); });
    // Every time in a timed part, because those decide. The others may come by the hundred.
    const shown = part ? times : times.slice(0, 8), states = (list) => `util1 ${span(list, (r) => r.util)}, pstate ${span(list, (r) => r.pstate)}`;
    return `\n  ${where}: ${low.length} of ${all.length} readings low${low.length ? `, ${states(low)}` : ""}${rest.length ? `; the others ${states(rest)}` : ""}`
      + (low.length ? `; low at ${shown.map((t) => span(t, (r) => seconds(r.to))).join(", ")} s${times.length > shown.length ? ` and ${times.length - shown.length} more times` : ""}` : "");
  }).join("");
}

/**
 * Reads the chip's state during a visit and says whether it was low in a timed part, where that can change its numbers.
 * The visit gets a function to call with a part's name when its clock starts, and with "" when it stops. It can hear about them late, so it also takes
 * when that was, on the clock of `now`. A time still to come is refused. Low readings anywhere else are only logged.
 * It returns at the end of the first spoiled part, and the caller closes the whole browser before another attempt.
 * With `timed` false, as for a warm-up whose numbers nobody keeps, nothing is spoiled. Missing readings always throw.
 */
export async function watchGpu(visit, { read = () => readFileSync(STATS, "utf8"), now = () => performance.now(), name = "a visit", timed = true } = {}) {
  const began = now(), readings = [], parts = [], stop = Promise.withResolvers();
  let part, spoiled = false, over = false, problem;
  const fail = (e) => { problem ??= e; stop.resolve(); };
  const missing = (ms, where) => Error(`No GPU reading for ${Math.round(ms)} ms${where}`);
  const sample = () => {
    // A slow read could have seen the chip at any moment between these two.
    const from = now();
    try {
      const { util, pstate } = parseStats(read()), to = now(), gap = to - (readings.at(-1) ?? { from }).from;
      readings.push({ from, to, util, pstate, low: util >= 95 && pstate <= 3 });
      if (gap >= MOST) fail(missing(gap, ""));
    } catch (e) { fail(e); }
  };
  /** Nobody knows the state between two readings. It counts as low when either of them was low during this part, or when they are far apart. */
  const judge = () => {
    const wasLow = (r) => r.low && r.to >= part.from && r.from <= part.to;
    let counted = part.from;
    for (let i = 1; i < readings.length; i++) {
      const a = readings[i - 1], b = readings[i], from = Math.max(a.from, part.from), to = Math.min(b.to, part.to), inside = to - from;
      if (inside < 0) continue;
      if (inside > part.gap) [part.gap, part.gapAt] = [inside, from];
      if (inside < UNSEEN && !wasLow(a) && !wasLow(b)) continue;
      part.low += to - Math.max(a.from, counted);
      counted = to;
    }
    if (!timed) return;
    if (part.gap >= MOST_TIMED) fail(missing(part.gap, ` (${part.name})`));
    else if (spoils(part)) stop.resolve(spoiled = true);
  };
  const mark = (next, at = now()) => {
    if (over || spoiled || problem) return;
    sample();
    if (problem) return;
    const edge = part ? part.from : parts.at(-1)?.to ?? began;
    if (Boolean(next) === Boolean(part) || !(at >= edge && at <= readings.at(-1).to)) return fail(Error(`Timed parts out of order: "${next}" after "${part?.name ?? ""}", ${at - edge} ms later`));
    if (next) parts.push(part = { name: next, from: at, low: 0, gap: 0 });
    else {
      part.to = at;
      judge();
      part = undefined;
    }
  };
  const tenths = (ms) => Math.floor(ms * 10) / 10;
  const log = (state) => console.error(`GPU in ${name}: ${state}${parts.filter((p) => p.low).map((p) => `, low or unseen for about ${tenths(p.low)} of the ${tenths(p.to - p.from)} ms of ${p.name}`
    + (p.gap >= UNSEEN ? ` with up to ${tenths(p.gap)} ms between readings, at ${Math.round(p.gapAt - began) / 1000} s` : "")).join("")}${describe(readings, parts, began)}`);
  sample();
  const timer = setInterval(sample, EVERY);
  let result;
  try { result = await Promise.race([stop.promise, visit(mark)]); }
  catch (e) { log("the visit failed"); throw e; }
  finally { over = true; clearInterval(timer); }
  if (!spoiled && !problem) {
    sample();
    if (part || !parts.length) fail(Error(part ? `The end of ${part.name} is missing` : "No timed part was seen"));
  }
  if (problem) {
    log(problem.message);
    throw Error("Incomplete GPU sampling", { cause: problem });
  }
  if (spoiled) log("discarded");
  else if (readings.some((r) => r.low) || parts.some((p) => p.low)) log(timed ? "kept" : "a warm-up, so not judged");
  return spoiled ? { lowState: true } : { ...result, lowState: false };
}

/** Retry only a GPU interruption, never a slow time. Stay in the same slot in the alternating pair. */
export async function pacedVisit(attempt, rest = sleep) {
  for (let i = 0; i < 3; i++) {
    await rest(10_000);
    const result = await attempt(watchGpu);
    if (result.lowState === false) return result;
    if (result.lowState !== true) throw Error("A visit has no GPU samples");
    console.error("GPU low or unseen while timing; discarded attempt", i + 1);
  }
  throw Error("GPU stayed low or unseen after two retries");
}

/** Was any of these visits flagged? Throws if one wasn't sampled. */
export function anyLowState(visits) {
  if (!visits.length || visits.some((v) => typeof v.lowState !== "boolean")) throw Error("A visit has no GPU samples");
  return visits.some((v) => v.lowState);
}
