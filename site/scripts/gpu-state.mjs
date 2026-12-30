/** Notices when the M2's graphics chip was busy but stayed in a low power state while a visit was being timed, so its times may be slow. */
import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const STATS = "/sys/devices/platform/soc/206400000.gpu/agx_stats";
/** Milliseconds between two readings, and how long without one is too long. A timed part needs far more of them, because some last only a third of a second. */
const LOOSE = { every: 1000, most: 2000 }, CLOSE = { every: 10, most: 100 };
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

/** What the low readings looked like in each part, for the log. */
function describe(readings) {
  const span = (list, key) => {
    const all = list.map((r) => r[key]), from = Math.min(...all), to = Math.max(...all);
    return from === to ? `${from}` : `${from} to ${to}`;
  };
  return [...Map.groupBy(readings, (r) => r.where)].flatMap(([where, all]) => {
    const low = all.filter((r) => r.low), rest = all.filter((r) => !r.low);
    if (!low.length) return [];
    const times = [];
    all.forEach((r, i) => { if (r.low) all[i - 1]?.low ? times.at(-1).push(r) : times.push([r]); });
    return `\n  ${where}: ${low.length} of ${all.length} readings low, util1 ${span(low, "util")}, pstate ${span(low, "pstate")}`
      + (rest.length ? `; the others util1 ${span(rest, "util")}, pstate ${span(rest, "pstate")}` : "")
      + `; low at ${times.slice(0, 8).map((t) => span(t, "at")).join(", ")} s${times.length > 8 ? ` and ${times.length - 8} more times` : ""}`;
  }).join("");
}

/**
 * Reads the chip's state during a visit and says whether it was low in a timed part, where that can change its numbers.
 * The visit gets a function to call with a part's name when its clock starts, and with "" when it stops. Low readings anywhere else are only logged.
 * It returns at the end of the first spoiled part, and the caller closes the whole browser before another attempt.
 * With `timed` false, as for a warm-up whose numbers nobody keeps, nothing is spoiled. Missing readings always throw.
 */
export async function watchGpu(visit, { read = () => readFileSync(STATS, "utf8"), now = () => performance.now(), name = "a visit", timed = true } = {}) {
  const began = now(), readings = [], parts = [], stop = Promise.withResolvers();
  let last = began, where = "loading", part, wasLow = false, spoiled, problem, timer, over = false;
  const pace = () => timed && part ? CLOSE : LOOSE;
  const onTime = () => {
    const at = now(), gap = at - last;
    if (gap >= pace().most) problem ??= Error(`No GPU reading for ${Math.round(gap)} ms (${where})`);
    last = at;
    return gap;
  };
  const sample = () => {
    const gap = onTime();
    try {
      const { util, pstate } = parseStats(read()), low = util >= 95 && pstate <= 3;
      readings.push({ at: Math.round(last - began) / 1000, where, util, pstate, low });
      // The time between two readings counts as low when either of them is.
      if (part && (low || wasLow)) part.low += gap;
      wasLow = low;
    } catch (e) { problem ??= e; }
    if (problem) stop.resolve();
  };
  const mark = (next) => {
    if (over) return;
    clearInterval(timer);
    if (Boolean(next) === Boolean(part)) problem ??= Error(`Timed parts out of order: "${next}" (${where})`);
    if (next) where = next;
    sample();
    if (next) part = { name: next, from: last, low: 0 };
    else if (part) {
      part.took = last - part.from;
      if (timed && spoils(part)) stop.resolve(spoiled = true);
      where = `after ${part.name}`;
      parts.push(part);
      part = undefined;
    }
    timer = setInterval(sample, pace().every);
  };
  const log = (state) => console.error(`GPU in ${name}: ${state}${parts.filter((p) => p.low).map((p) => `, low for about ${Math.round(p.low)} of the ${Math.round(p.took)} ms of ${p.name}`).join("")}${describe(readings)}`);
  sample();
  timer = setInterval(sample, LOOSE.every);
  let result;
  try { result = await Promise.race([stop.promise, visit(mark)]); }
  catch (e) { log("the visit failed"); throw e; }
  finally { over = true; clearInterval(timer); }
  if (!spoiled) {
    onTime();
    if (part || !parts.length) problem ??= Error(part ? `The end of ${part.name} is missing` : "No timed part was seen");
  }
  if (problem) {
    log(problem.message);
    throw Error("Incomplete GPU sampling", { cause: problem });
  }
  if (spoiled) log("discarded");
  else if (readings.some((r) => r.low)) log(timed ? "kept" : "a warm-up, so not judged");
  return spoiled ? { lowState: true } : { ...result, lowState: false };
}

/** Retry only a GPU interruption, never a slow time. Stay in the same slot in the alternating pair. */
export async function pacedVisit(attempt, rest = sleep) {
  for (let i = 0; i < 3; i++) {
    await rest(10_000);
    const result = await attempt(watchGpu);
    if (result.lowState === false) return result;
    if (result.lowState !== true) throw Error("A visit has no GPU samples");
    console.error("Sustained low GPU state; discarded attempt", i + 1);
  }
  throw Error("GPU stayed low after two retries");
}

/** Was any of these visits flagged? Throws if one wasn't sampled. */
export function anyLowState(visits) {
  if (!visits.length || visits.some((v) => typeof v.lowState !== "boolean")) throw Error("A visit has no GPU samples");
  return visits.some((v) => v.lowState);
}
