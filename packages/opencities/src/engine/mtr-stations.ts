import { flatten } from "./data.ts";
import { footingOf, platformOf, topOf } from "./footing.ts";
import { lineOf, type Point, type Rails } from "./rails.ts";

// OpenStreetMap contributors (ODbL), Hong Kong rails, scene and signs. The first
// point locates the pair of stops, not a door. See Hong Kong's SOURCES.md.
const STATIONS: {
  name: string; building: string; at: [number, number];
  entrances: [lat: number, lon: number, facing: number][];
}[] = [
  {
    name: "海洋公園 Ocean Park", building: "w391176774", at: [22.248676, 114.174364],
    entrances: [[22.2480707, 114.1745306, 162], [22.2483354, 114.1738402, 51], [22.248911, 114.1749711, 263]],
  },
  {
    name: "黃竹坑 Wong Chuk Hang", building: "w302998785", at: [22.247884, 114.167509],
    entrances: [[22.2477339, 114.1669095, 77], [22.2481012, 114.1676575, 210], [22.2482035, 114.1680915, 347], [22.247909, 114.1680534, 167]],
  },
];

/** A point on platforms[deck], with the train's direction there. Stop is the index in routes[route].stops. */
export type MtrCall = Point & { deck: number; route: number; stop: number; dx: number; dz: number };

/** Facing is the mapped entrance bearing clockwise from north. Entrance level and
 * the connection to the platform are unknown, so no street height or stairs are implied. */
export function mtrStations(rails: Rails, center: [number, number]) {
  const project = flatten(center);
  const spot = (at: [number, number]) => {
    const [east, north] = project(at);
    return { x: east / 2, z: -north / 2 };
  };
  const stations = STATIONS.map(({ name, building, at, entrances }) => ({
    name, building, service: "SIL" as const, ...spot(at), calls: [] as MtrCall[],
    entrances: entrances.map(([lat, lon, facing]) => ({ lat, lon, facing, ...spot([lat, lon]) })),
  }));
  const platforms = rails.platforms.map(platformOf);
  const tracks = footingOf({ tracks: rails.tracks, platforms: [] });
  rails.routes.forEach((way, route) => {
    if (way.name !== "SIL" || way.long <= 0) return;
    // Match the timetable's distances to the simplified line, as in buildRails.
    const line = lineOf(way.line), at = [0];
    for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z));
    way.stops.forEach(([distance], stop) => {
      if (way.hidden.some(([from, to]) => from <= distance && distance <= to)) return;
      const along = distance * at[at.length - 1] / way.long;
      const i = at.findIndex((d, j) => j > 0 && d >= along);
      if (i < 1 || at[i] === at[i - 1]) return;
      const a = line[i - 1], b = line[i], length = at[i] - at[i - 1], t = (along - at[i - 1]) / length;
      const x = a.x + t * (b.x - a.x), z = a.z + t * (b.z - a.z), y = a.y + t * (b.y - a.y);
      const station = stations.find((s) => Math.hypot(s.x - x, s.z - z) < 20);
      if (!station || ![2, 3, 4, 5].includes(tracks.beside(x, y, z) ?? -1)) return;
      const dx = (b.x - a.x) / length, dz = (b.z - a.z) / length;
      // Four meters off each track is inside its own deck, short of the seam
      // between the two halves at Wong Chuk Hang. This is not a door reach.
      const matches: MtrCall[] = [];
      for (const offset of [-4, 4]) {
        const px = x + offset * dz, pz = z - offset * dx;
        platforms.forEach((platform, deck) => {
          const top = topOf(platform, px, pz);
          if (top !== null && Math.abs(top - y - 0.76) < 0.8) matches.push({ deck, route, stop, x: px, y: top, z: pz, dx, dz });
        });
      }
      if (matches.length === 1) station.calls.push(matches[0]);
    });
  });
  return stations.filter((s) => s.calls.length);
}
