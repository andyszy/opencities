// Measures how much of the world is on the map: the ground each place covers, how many buildings stand on it and how much of it they fill, and what people added by hand. Needs nothing but Node.
//   node site/scripts/coverage.mjs                      a table of every place, the largest first, and the totals
//   node site/scripts/coverage.mjs us/boston jp/tokyo   these places
//   node site/scripts/coverage.mjs --json out.json      also the rows, the totals and what each day added, as a file
//   node site/scripts/coverage.mjs --since origin/main  what this branch adds to that commit. Only the places it changed are read again
//   node site/scripts/coverage.mjs --since old.json     the same, against a file that --json wrote earlier
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** As in builder/geo.mjs: meters in a degree of latitude. A map is flat, so a place is an exact rectangle of latitude and longitude. */
const METERS = 111320, FEET = 10.76391041671, ACRE = 4046.8564224;
/** From the center of a map to its edge in meters: what the ground says, or `halfOf` in builder/scene.mjs. A map is a square of twice this. */
export const halfOf = (scene) => scene.hills?.half ?? Math.round(scene.reach * 1.05);
/** North to south, the ground of all places together is counted in strips this many meters high. East to west it is exact. */
const STRIP = 10;

/** Colors the squares of a grid of 1 m whose middles are inside a ring, given as x, y, x, y in meters from the center, and says how many were new. So ground under two shapes counts once. */
export function fill(grid, half, ring) {
  const n = half * 2; let low = Infinity, high = -Infinity, fresh = 0;
  for (let i = 1; i < ring.length; i += 2) { low = Math.min(low, ring[i]); high = Math.max(high, ring[i]); }
  for (let r = Math.max(0, Math.ceil(low + half - 0.5)); r < Math.min(n, Math.ceil(high + half - 0.5)); r++) {
    const y = r + 0.5 - half, at = [];
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) { const ay = ring[i + 1], by = ring[j + 1]; if (ay > y !== by > y) at.push(ring[i] + ((y - ay) * (ring[j] - ring[i])) / (by - ay)); }
    at.sort((a, b) => a - b);
    for (let k = 0; k + 1 < at.length; k += 2) for (let c = Math.max(0, Math.ceil(at[k] + half - 0.5)); c < Math.min(n, Math.ceil(at[k + 1] + half - 0.5)); c++) { const bit = r * n + c; if (!(grid[bit >> 3] & (1 << (bit & 7)))) { grid[bit >> 3] |= 1 << (bit & 7); fresh++; } }
  }
  return fresh;
}

/** The buildings of a map and the ground under them in m². `buildings` holds plain blocks, `parts` the sections that replaced some, `models` whole landmarks, as `SceneData` in engine/build.ts says. Small houses joined into blocks are counted apart. */
export function buildingsOf(scene) {
  const half = halfOf(scene), grid = new Uint8Array(Math.ceil((half * half * 4) / 8)), ids = new Set(), groups = new Set(), from = scene.joinedFrom ?? Infinity;
  let loose = 0, blocks = 0, footprint = 0;
  const flat = (row, skip, per) => { const ring = new Array(row.length - skip); for (let i = skip; i < row.length; i++) ring[i - skip] = row[i] / per; return ring; };
  scene.buildings.forEach((b, i) => { if (b[0]) ids.add(b[0]); else if (i >= from) blocks++; else loose++; footprint += fill(grid, half, flat(b, 2, 2)); });
  for (const p of scene.parts ?? []) { if (p[9]) ids.add(p[9]); else groups.add(p[8]); footprint += fill(grid, half, flat(p, 10, 2)); }
  for (const s of scene.stadiums ?? []) { loose++; footprint += fill(grid, half, flat(s, 1, 2)); }
  for (const m of scene.models ?? []) {
    if (m.id) ids.add(m.id); else loose++;
    for (const h of m.houses ?? []) if (h[0]) ids.add(h[0]);
    // A model is counted by the ground under its triangles. Corners are decimeters, each the difference from the one before.
    const x = [], y = [], s = [0, 0, 0];
    for (let i = 0; i < m.corners.length; i += 3) { for (const j of [0, 1, 2]) s[j] += m.corners[i + j]; x.push(s[0] / 10); y.push(s[2] / 10); }
    for (const f of m.faces) for (let i = 2; i + 2 < f.length; i += 3) footprint += fill(grid, half, [x[f[i]], y[f[i]], x[f[i + 1]], y[f[i + 1]], x[f[i + 2]], y[f[i + 2]]]);
  }
  return { buildings: ids.size + groups.size + loose, blocks, footprint };
}

/** One place, read through `read`, which gives a file's text or null, and `list`, which gives the names in a folder. */
export function rowOf(id, read, list) {
  const place = JSON.parse(read("place.json")), scene = JSON.parse(read("scene.json")), half = halfOf(scene), count = (kind) => list(kind).filter((f) => f.endsWith(".json")).length;
  return {
    id, name: place.name, kind: place.kind, added: place.added ?? null, center: place.center, reach: scene.reach, half, km2: (half * half * 4) / 1e6, ...buildingsOf(scene),
    // What OpenStreetMap had when the place was built: a dense map draws fewer, and one with a land register more. And how many houses went into its blocks, where the builder said.
    mapped: place.counts?.mapped ?? null, joined: place.counts?.joined ?? null,
    contributed: { buildings: count("buildings"), models: count("models"), bridges: count("bridges"), businesses: count("businesses") },
  };
}

/** Adds up the ground of places that may overlap, in km². `strips` is kept between calls, so each day's places can be added to the ones before. */
export function together(rows, strips = new Map()) {
  const touched = new Set();
  for (const { center: [lat, lon], half } of rows) {
    const wide = half / (METERS * Math.cos((lat * Math.PI) / 180));
    for (let s = Math.ceil(((lat * METERS - half) / STRIP) - 0.5); (s + 0.5) * STRIP < lat * METERS + half; s++) { if (!strips.has(s)) strips.set(s, { spans: [], m2: 0 }); strips.get(s).spans.push([lon - wide, lon + wide]); touched.add(s); }
  }
  for (const s of touched) {
    const strip = strips.get(s); let degrees = 0, end = -Infinity;
    for (const [a, b] of strip.spans.sort((p, q) => p[0] - q[0])) { if (b > end) { degrees += b - Math.max(a, end); end = b; } }
    strip.m2 = degrees * METERS * Math.cos((((s + 0.5) * STRIP) / METERS) * (Math.PI / 180)) * STRIP;
  }
  let m2 = 0; for (const { m2: one } of strips.values()) m2 += one;
  return m2 / 1e6;
}

export function totalsOf(rows) {
  const sum = (of) => rows.reduce((n, r) => n + of(r), 0), ground = together(rows), km2 = sum((r) => r.km2), c = (k) => sum((r) => r.contributed[k]);
  return {
    places: rows.length, cities: rows.filter((r) => r.kind !== "park").length, parks: rows.filter((r) => r.kind === "park").length,
    // `km2` counts ground on two maps twice, and `ground` once.
    km2, groundKm2: ground, overlapKm2: km2 - ground, groundSqFt: ground * 1e6 * FEET, groundAcres: (ground * 1e6) / ACRE,
    buildings: sum((r) => r.buildings), blocks: sum((r) => r.blocks), footprintM2: sum((r) => r.footprint), footprintSqFt: sum((r) => r.footprint) * FEET, notDrawn: sum((r) => Math.max(0, (r.mapped ?? 0) - r.buildings)),
    contributed: { buildings: c("buildings"), models: c("models"), bridges: c("bridges"), businesses: c("businesses") },
  };
}

/** What each day added, and where that left the whole. A place without `added` was here before the date was kept, and comes first as null. `groundKm2` counts only ground that no earlier place had. */
export function daysOf(rows) {
  const days = new Map(), strips = new Map(), all = { places: 0, km2: 0, groundKm2: 0, buildings: 0, footprintM2: 0 };
  for (const r of rows) days.set(r.added, [...(days.get(r.added) ?? []), r]);
  return [...days].sort(([a], [b]) => (a ?? "").localeCompare(b ?? "")).map(([date, some]) => {
    const sum = (of) => some.reduce((n, r) => n + of(r), 0), day = { places: some.length, km2: sum((r) => r.km2), groundKm2: together(some, strips) - all.groundKm2, buildings: sum((r) => r.buildings), footprintM2: sum((r) => r.footprint) };
    for (const k in day) all[k] += day[k];
    return { date, ...day, total: { ...all } };
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const started = Date.now(), root = fileURLToPath(new URL("../..", import.meta.url)), args = process.argv.slice(2), option = (name) => { const i = args.indexOf(name); return i < 0 ? null : args.splice(i, 2)[1]; };
  const out = option("--json"), since = option("--since");
  const here = (id) => { const folder = join(root, "places", id); return rowOf(id, (f) => readFileSync(join(folder, f), "utf8"), (kind) => (existsSync(join(folder, kind)) ? readdirSync(join(folder, kind)) : [])); };
  const every = () => readdirSync(join(root, "places")).flatMap((c) => readdirSync(join(root, "places", c)).map((p) => `${c}/${p}`)).filter((id) => existsSync(join(root, "places", id, "scene.json")));
  const rows = (args.length ? args : every()).map(here).sort((a, b) => b.km2 - a.km2 || a.id.localeCompare(b.id)), totals = totalsOf(rows), days = daysOf(rows);
  const n = (v, digits = 0) => v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });

  console.table(Object.fromEntries(rows.map((r) => [r.id, { kind: r.kind, added: r.added ?? "", "km²": +r.km2.toFixed(1), buildings: r.buildings, blocks: r.blocks, "footprint m²": r.footprint, "built %": +((r.footprint / r.km2) / 1e4).toFixed(1), "by hand": Object.values(r.contributed).join("/") }])));
  console.log("By hand: buildings/models/bridges/businesses. Blocks are small houses without a map id, alone or joined together, and aren't among the buildings.\n");
  console.table(Object.fromEntries(days.map((d) => [d.date ?? "earlier", { places: d.places, "km²": +d.km2.toFixed(1), "new ground km²": +d.groundKm2.toFixed(1), buildings: d.buildings, "all places": d.total.places, "all ground km²": +d.total.groundKm2.toFixed(1) }])));
  const say = (t) => `${t.places} places (${t.parks} parks) cover ${n(t.groundKm2, 1)} km² of ground = ${n(t.groundSqFt)} sq ft = ${n(t.groundAcres)} acres. Their maps add up to ${n(t.km2, 1)} km², of which ${n(t.overlapKm2, 1)} km² is on two maps.\n${n(t.buildings)} buildings and ${n(t.blocks)} blocks of houses stand on ${n(t.footprintM2)} m² = ${n(t.footprintSqFt)} sq ft, ${n((t.footprintM2 / t.groundKm2) / 1e4, 1)}% of the ground. OpenStreetMap had ${n(t.notDrawn)} more that dense maps left out. By hand: ${Object.entries(t.contributed).map(([k, v]) => `${n(v)} ${k}`).join(", ")}.`;
  console.log(say(totals));

  let change;
  if (since) {
    // Against a commit, only the places that differ are read from it. The others are the same rows.
    let before;
    if (since.endsWith(".json")) before = JSON.parse(readFileSync(since, "utf8")).places;
    else {
      const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 2 ** 30, stdio: ["ignore", "pipe", "ignore"] }), show = (f) => { try { return git("show", `${since}:${f}`); } catch { return null; } };
      const changed = new Set(git("diff", "--name-only", since, "--", "places").split("\n").map((f) => f.match(/^places\/([^/]+\/[^/]+)\//)?.[1]).filter(Boolean));
      const then = (id) => (show(`places/${id}/scene.json`) ? [rowOf(id, (f) => show(`places/${id}/${f}`), (kind) => (show(`places/${id}/${kind}/`) ?? "").split("\n"))] : []);
      before = [...rows.filter((r) => !changed.has(r.id)), ...[...changed].flatMap(then)];
    }
    const old = new Map(before.map((r) => [r.id, r])), now = new Map(rows.map((r) => [r.id, r])), was = totalsOf(before), flatten = (t) => ({ ...t, ...Object.fromEntries(Object.entries(t.contributed).map(([k, v]) => [`contributed ${k}`, v])), contributed: 0 });
    const a = flatten(was), b = flatten(totals), key = (r) => JSON.stringify([r.km2, r.buildings, r.blocks, r.footprint, r.contributed]);
    change = { since, added: rows.filter((r) => !old.has(r.id)).map((r) => r.id), removed: before.filter((r) => !now.has(r.id)).map((r) => r.id), changed: rows.filter((r) => old.has(r.id) && key(old.get(r.id)) !== key(r)).map((r) => r.id), totals: Object.fromEntries(Object.keys(b).filter((k) => b[k] !== a[k]).map((k) => [k, b[k] - a[k]])) };
    console.log(`\nSince ${since}: ${change.added.length} new (${change.added.join(", ") || "none"}), ${change.changed.length} changed (${change.changed.join(", ") || "none"}), ${change.removed.length} gone.`);
    console.table(change.totals);
  }
  if (out) writeFileSync(out, JSON.stringify({ made: new Date().toISOString(), places: rows, totals, days, ...(change && { change }) }, null, 1));
  console.log(`\n${((Date.now() - started) / 1000).toFixed(1)} s${out ? `, written to ${out}` : ""}`);
}
