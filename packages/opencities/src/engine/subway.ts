import { flatten } from "./data.ts";
import { deltas, lineOf, ROOFED, type Point, type Rails } from "./rails.ts";
import { stationStairs, type Entrance } from "./station-stairs.ts";

/** Platform midpoints in route order. Side platforms take the outward entrance first, then the return. */
export type SubwayStop = [name: string, lat: number, lon: number, length: number, sides: boolean, ...entrances: Entrance[]];
type Survey = { line: string; stops: SubwayStop[]; trainLength: number; approaches: [lat: number, lon: number][] };
type Station = Point & { half: number; sides: boolean; entries: Entrance[] };

function distances(line: Point[]) {
  const at = [0];
  for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z));
  const nearest = (p: Point) => {
    let best = Infinity, along = 0;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], dx = line[i].x - a.x, dz = line[i].z - a.z;
      const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      const d = (a.x + t * dx - p.x) ** 2 + (a.z + t * dz - p.z) ** 2;
      if (d < best) { best = d; along = at[i - 1] + t * (at[i] - at[i - 1]); }
    }
    return { far: Math.sqrt(best), along };
  };
  return { at, nearest };
}

/** Match the two short roofed leads that the builder kept, not the track numbers in one build. */
function through(route: Rails["routes"][number], leads: { track: number[]; line: Point[] }[], stations: Station[]) {
  const line = lineOf(route.line), { at, nearest } = distances(line);
  const scale = at.at(-1)! / route.long;
  const point = (s: number) => {
    if (s <= 0) return line[0];
    if (s >= at.at(-1)!) return line.at(-1)!;
    const i = at.findIndex((d) => d > s), a = line[i - 1], b = line[i], t = (s - at[i - 1]) / (at[i] - at[i - 1]);
    return { x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z), y: a.y + t * (b.y - a.y) };
  };
  const calls = stations.map(nearest);
  const hidden = route.hidden.find(([a, b]) => calls.every(({ along, far }) => far < 12 && along > a * scale && along < b * scale));
  if (!hidden) return;
  const [start, end] = hidden.map((d) => {
    const p = point(d * scale);
    return leads.find(({ line: [a] }) => Math.hypot(a.x - p.x, a.z - p.z) < 1);
  });
  if (!start || !end || start === end) return;
  const first = nearest(start.line.at(-1)!).along, last = nearest(end.line.at(-1)!).along;
  if (calls.some(({ along }, i) => along - stations[i].half <= first || along + stations[i].half >= last)) return;
  const middle = line.filter((_, i) => at[i] > first + 0.2 && at[i] < last - 0.2);
  const track = [start.track[0], ...deltas([...start.line, ...middle, ...end.line.slice().reverse()])];
  const stops = route.stops.slice();
  // Stop nodes often mark the front of a train. The timetable puts its middle there.
  const center = (at: number) => {
    const i = stops.findIndex(([s]) => Math.abs(s - at / scale) < 115);
    if (i < 0) return false;
    stops[i] = [at / scale, stops[i][1]];
    return true;
  };
  if (!calls.every(({ along }) => center(along))) return;
  /** Follow bends in the line even where the map gives just the ends of a platform. */
  const edge = (index: number, offset: number) => {
    const { along } = calls[index], { half } = stations[index];
    const from = along - half, to = along + half;
    const path = [point(from), ...line.filter((_, i) => at[i] > from + 0.1 && at[i] < to - 0.1), point(to)];
    return path.map((p, i) => {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z;
      const k = offset / Math.hypot(dx, dz);
      return { x: p.x - k * dz, z: p.z + k * dx, y: p.y + 0.76 };
    });
  };
  return {
    start, end, track, edge, forward: calls[0].along < calls[1].along,
    approach(p: Point) { const { far, along } = nearest(p); if (far < 12) center(along); },
    route: { ...route, stops, hidden: route.hidden.filter((h) => h !== hidden) },
  };
}

/** A surveyed pair of right-running tracks under a level street. Other tunnels still fade out behind their portals. */
export function subway(data: Rails, center: [number, number], survey: Survey) {
  if (survey.stops.length < 2) return { data };
  const project = flatten(center), spot = (lat: number, lon: number) => {
    const [x, y] = project([lat, lon]);
    return { x: x / 2, z: -y / 2, y: 0 };
  };
  const stations = survey.stops.map(([, lat, lon, length, sides, ...entries]) => ({
    ...spot(lat, lon), half: Math.max(survey.trainLength, length) / 2, sides, entries,
  }));
  const leads = data.tracks.filter((t) => t[0] >= ROOFED).map((track) => ({ track, line: lineOf(track, 1) }));
  const ways = data.routes.map((r) => r.name === survey.line && r.hidden.length ? through(r, leads, stations) : undefined);
  const out = ways.find((w) => w?.forward), back = ways.find((w) => w && !w.forward);
  if (!out || !back || new Set([out.start, out.end, back.start, back.end]).size !== 4) return { data };
  const tracks = data.tracks.slice(), of = data.of?.slice();
  const routes = data.routes.slice();
  for (const w of [out, back]) {
    for (const p of survey.approaches) w.approach(spot(...p));
    routes[ways.indexOf(w)] = w.route;
    tracks[tracks.indexOf(w.start.track)] = w.track;
    const i = tracks.indexOf(w.end.track);
    tracks.splice(i, 1); of?.splice(i, 1);
  }
  const platforms = data.platforms.slice(), access = stationStairs();
  stations.forEach(({ sides, entries }, i) => {
    const stands = sides ? [out, back].map((w) => [w.edge(i, 1.65), w.edge(i, 5.4).reverse()]) : [[out.edge(i, -1.65), back.edge(i, -1.65)]];
    stands.forEach(([a, b], j) => {
      platforms.push(deltas([...a, ...b]));
      const entry = entries[j];
      if (entry) access.add(a, b, spot(entry[0], entry[1]), entry[2], sides, survey.stops[i][0]);
    });
  });
  // The two paths run in opposite directions. Measure the lamps on both from
  // the same path, including at the overlapping edges of the floor and roof.
  const { nearest } = distances(lineOf(out.track, 1));
  return { data: { ...data, tracks, of, platforms, routes }, access, tubes: [out.track, back.track], lampAt: (p: Point) => nearest(p).along };
}
