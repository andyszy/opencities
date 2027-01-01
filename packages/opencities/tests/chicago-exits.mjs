// Run with Node 22+: node --experimental-strip-types packages/opencities/tests/chicago-exits.mjs
import { readFileSync, readdirSync } from "node:fs";
import { platformSigns } from "../src/engine/chicago-stations.ts";
import { stateStreet } from "../src/engine/chicago-subway.ts";
import { applyEdits } from "../src/engine/data.ts";
import { pavedOn, worldOf } from "../src/engine/explore/collide.ts";
import { roofsNear } from "../src/engine/explore/roofs.ts";
import { groundOf } from "../src/engine/hills.ts";
import { apart, solidsOf } from "../src/engine/pick.ts";
import { buildRails, lineOf } from "../src/engine/rails.ts";
import { timeline } from "../src/engine/timetable.ts";

const place = new URL("../../../places/us/chicago/", import.meta.url);
const read = (file) => JSON.parse(readFileSync(new URL(`${file}.json`, place)));
const original = read("rails"), { center, reach, id } = read("place"), facts = read("facts");
const buildings = Object.fromEntries(readdirSync(new URL("buildings/", place))
  .filter((name) => name.endsWith(".json")).map((name) => {
    const building = read(`buildings/${name.slice(0, -5)}`);
    return [building.id, building];
  }));
const rawScene = read("scene"), scene = applyEdits(rawScene, { buildings }, center), ground = groundOf(scene.hills);
const solids = solidsOf(scene, ground, true), decks = scene.decks ?? [];
const trips = original.routes.flatMap((_, index) => {
  const trip = original.trips.find(([route, train]) => route === index && train.startsWith("metro "));
  return trip ? [[index, trip[1], 0]] : [];
});
// One real consist per route variant; changing its phase and repeat interval
// isolates scheduled calls without moving stops, shortening trains or flattening platforms.
const input = { ...original, trips, period: 86400 };
const { data } = stateStreet(input, center);
const signs = platformSigns(data, center);
const rails = await buildRails(input, ground, { defines: {}, uniforms: {} }, async () => {}, "us",
  { color: "#aaa", flat: !scene.hills }, { id, center, roads: scene.roads, decks });

try {
  const feet = rails.footing, earth = pavedOn(ground, scene.floors);
  const world = (pieces, footing, raised = decks) => worldOf(pieces, earth, raised, roofsNear([]),
    scene.hills?.tunnels, scene.hills?.pits, scene.deckPaths, () => footing);
  const city = world(solids, feet), rail = world([], feet), noPush = { ...feet, push: () => false },
    noCut = { ...noPush, cut: () => null, cuts: false }, railWithoutPush = world([], noPush),
    railWithoutCut = world([], noCut);
  const radius = 0.35, tall = 1.8, blocked = (world, p) => world.push({ ...p }, radius, tall);
  const round = (n) => Number.isFinite(n) ? Number(n.toFixed(3)) : null;
  const point = ({ x, y, z }) => [x, y, z].map(round);
  const same = (a, b) => a.x === b.x && a.y === b.y && a.z === b.z;
  const platforms = data.platforms.map((flat) => lineOf(flat));
  const mapDecks = world([], null);
  const indexOf = new Map(solids.map((solid, i) => [solid, i]));
  const sources = new Map();
  const source = (s) => {
    if (!sources.has(s)) {
      const matches = (row, start) => row.length - start === 2 * s.ring.length &&
        s.ring.every(({ x, y }, i) => row[start + 2 * i] === x * 2 && row[start + 2 * i + 1] === y * 2);
      const building = rawScene.buildings.findIndex((row) => (row[0] || "") === s.id && matches(row, 2));
      const part = scene.parts?.findIndex((row) => (row[9] || "") === s.id && matches(row, 10)) ?? -1;
      sources.set(s, building >= 0 ? { sceneBuilding: building } : part >= 0 ? { editedScenePart: part } : {});
    }
    return sources.get(s);
  };
  const targets = new Set(["35th-Bronzeville-IIT", "Washington/Wabash", "Adams/Wabash", "Quincy",
    "Washington/Wells", "Western", "Illinois Medical District", "Racine", "Sox-35th", "Halsted"]);
  const detail = (p, platform, hit) => {
    const nearby = city.near(p.x, p.z, radius).filter((s) => apart(s.ring, p.x, -p.z) <= radius);
    const blockers = hit ? nearby.filter((s) => blocked(world([s], noCut), p) && !blocked(railWithoutCut, p)).map((s) => ({
      id: s.id || null, name: facts[s.id]?.name, solid: indexOf.get(s), edited: !!s.contributed, ...source(s),
      low: round(s.low), high: round(s.high), ring: s.ring.map(({ x, y }) => [round(x), round(-y)]),
    })) : [];
    const cut = feet.cut(p.x, p.z, p.y);
    return {
      landing: point(p), platform, floor: round(city.floor(p.x, p.y, p.z)), ground: round(earth(p.x, p.z)),
      roadDeck: round(mapDecks.bridge(p.x, p.y, p.z)), roadDeckLevels: mapDecks.levels(p.x, p.z).map(round), cut, blockers,
      railPush: hit && feet.push({ ...p }), cutWall: hit && blocked(railWithoutPush, p) && !blocked(railWithoutCut, p),
      railOnly: hit && blocked(rail, p),
    };
  };
  const calls = [];
  let offset = 0, hidden = 0;
  for (const [index, name] of trips) {
    const train = data.trains[name], route = data.routes[index];
    const length = train.cars.reduce((sum, kind) => sum + data.cars[kind.replace(/^-/, "")].long + 0.6, 0);
    const time = timeline(route, length, train.speed), coaches = rails.movers.slice(offset, offset += train.cars.length);
    const waits = new Set(), step = Math.min(0.5, ...route.stops.map(([, wait]) => wait / 2));
    if (step <= 0) throw new Error(`Nonpositive timetable wait on route ${index}`);
    for (let t = 0; t < time.total; t += step) {
      const wait = time.waitAt(t);
      if (wait) waits.add(wait);
    }
    if (waits.size !== route.stops.length) throw new Error(`Missing timetable wait on route ${index}`);
    const clock = [...waits].map(({ start, end }) => (start + end) / 2);
    for (const [stopIndex, [distance]] of route.stops.entries()) {
      if (route.hidden.some(([a, b]) => distance >= a && distance <= b)) { hidden++; continue; }
      calls.push({ index, stopIndex, route, coaches, clock: clock[stopIndex] });
    }
  }
  const rows = [];
  for (const { index, stopIndex, route, coaches, clock } of calls) {
    rails.clock(clock);
    const doors = coaches.flatMap((car, coach) => (car.doors ?? []).map(({ landing, platform, ahead, side }) => {
      const platformIndex = platforms.findIndex((ring) => ring.length === platform.ring.length && ring.every((p, i) => same(p, platform.ring[i])));
      return { coach: coach + 1, door: ahead < 0 ? "rear" : "front", side, landing, platform: platformIndex, hit: blocked(city, landing) };
    }));
    const mid = coaches[Math.floor(coaches.length / 2)], nearest = signs.filter((s) => s.lines.includes(route.name)
      && Math.abs((s.left + s.right) / 2 - mid.y - 0.64) < 2)
      .sort((a, b) => Math.hypot(a.x - mid.x, a.z - mid.z) - Math.hypot(b.x - mid.x, b.z - mid.z))[0];
    const station = nearest && Math.hypot(nearest.x - mid.x, nearest.z - mid.z) < 110 ? nearest.name : null;
    const clearCoaches = [...new Set(doors.filter((d) => !d.hit).map((d) => d.coach))];
    rows.push({ station, line: route.name, route: index, stop: stopIndex + 1, clock: round(clock),
      train: point(mid), doors: doors.length, blocked: doors.filter((d) => d.hit).length, clearCoaches,
      noDoorCoaches: coaches.flatMap((car, i) => car.doors?.length ? [] : [i + 1]),
      ...(targets.has(station) && { landings: doors.map(({ coach, door, side, landing, platform, hit }) => ({
        coach, door, side, hit, sameCoachAlternate: hit && clearCoaches.includes(coach), ...detail(landing, platform, hit),
      })) }),
    });
  }
  console.log(JSON.stringify({
    calls: rows.length, hidden, noDoor: rows.filter((r) => !r.doors).length,
    allBlocked: rows.filter((r) => r.doors && r.blocked === r.doors).length,
    partial: rows.filter((r) => r.blocked && r.blocked < r.doors).length,
    rows,
  }, null, 2));
} finally {
  rails.dispose();
}
