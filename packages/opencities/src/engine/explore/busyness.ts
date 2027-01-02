import { FREEWAY } from "../freeways.ts";
import { builtUpOf } from "./built-up.ts";
import type { Roads } from "./roads.ts";

type Building = readonly [string | 0, number, ...number[]];
type Point = { x: number; z: number };

const BLOCK = 40;
const key = (x: number, z: number) => `${Math.floor(x / BLOCK)},${Math.floor(z / BLOCK)}`;

function areaOf(ring: readonly number[]) {
  let sum = 0;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) sum += ring[j] * ring[i + 1] - ring[i] * ring[j + 1];
  return Math.abs(sum) / 8;
}

function centerOf(ring: readonly number[]) {
  let x = 0, z = 0, n = ring.length / 2;
  for (let i = 0; i < ring.length; i += 2) { x += ring[i] / 2; z += -ring[i + 1] / 2; }
  return { x: x / n, z: z / n };
}

function grid(points: Point[], cell = 48) {
  const cells = new Map<string, Point[]>();
  for (const p of points) {
    const k = `${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`;
    const list = cells.get(k);
    if (list) list.push(p); else cells.set(k, [p]);
  }
  return (x: number, z: number, far: number) => {
    let n = 0;
    const span = Math.ceil(far / cell);
    const i0 = Math.floor(x / cell), j0 = Math.floor(z / cell);
    for (let i = i0 - span; i <= i0 + span; i++) for (let j = j0 - span; j <= j0 + span; j++)
      for (const p of cells.get(`${i},${j}`) ?? []) if (Math.hypot(p.x - x, p.z - z) <= far) n++;
    return n;
  };
}

export type BusyMap = {
  buildings?: readonly Building[];
  green?: number[][];
  sand?: number[][];
  roads?: [number, ...number[]][];
};

/** How busy a stretch of walk is, from 0 to 1. The daytime part is kept for each block. */
export function busynessOf(map: BusyMap, shops: Point[], stations: Point[], landmarks: Point[], roads: Pick<Roads, "near">, walks: readonly (readonly number[])[], squares: readonly (readonly number[])[], parks: ((x: number, z: number) => boolean) | null, ground: (x: number, z: number) => number) {
  const built = builtUpOf(map.buildings ?? []);
  const floors = new Map<string, { x: number; z: number; area: number }[]>();
  for (const building of map.buildings ?? []) {
    const ring = building.slice(2) as number[], at = centerOf(ring), k = key(at.x, at.z);
    const row = { ...at, area: areaOf(ring) * Math.max(3, building[1] || 6) };
    const list = floors.get(k);
    if (list) list.push(row); else floors.set(k, [row]);
  }
  const shopNear = grid(shops), stationNear = grid(stations, 80), landmarkNear = grid(landmarks, 80);
  const walkPoints = walks.flatMap((line) => {
    const out: Point[] = [];
    for (let i = 1; i + 1 < line.length; i += 2) out.push({ x: line[i] / 2, z: -line[i + 1] / 2 });
    return out;
  });
  const walkNear = grid(walkPoints);
  const squarePoints = squares.map((ring) => centerOf(ring));
  const squareNear = grid(squarePoints, 80);
  const day = new Map<string, number>();

  const floorNear = (x: number, z: number) => {
    let sum = 0;
    const i0 = Math.floor(x / BLOCK), j0 = Math.floor(z / BLOCK);
    for (let i = i0 - 3; i <= i0 + 3; i++) for (let j = j0 - 3; j <= j0 + 3; j++)
      for (const b of floors.get(`${i},${j}`) ?? []) if (Math.hypot(b.x - x, b.z - z) <= 100) sum += b.area;
    return sum;
  };

  const base = (x: number, z: number) => {
    const k = key(x, z), had = day.get(k);
    if (had !== undefined) return had;
    const cx = (Math.floor(x / BLOCK) + 0.5) * BLOCK, cz = (Math.floor(z / BLOCK) + 0.5) * BLOCK;
    const floor = floorNear(cx, cz);
    // About 25,000 m² of floor within 100 m is a full downtown block. Buildings alone still decide where few shops are mapped.
    let score = Math.min(1, floor / 25000) * 0.72 + built(cx, cz, 100) * 0.28;
    const shopsHere = shopNear(cx, cz, 60);
    if (shopsHere) score = Math.min(1, score + Math.min(0.28, shopsHere / 18));
    if (stationNear(cx, cz, 90)) score = Math.min(1, score + 0.16);
    if (landmarkNear(cx, cz, 80)) score = Math.min(1, score + 0.08);
    if (squareNear(cx, cz, 50) || walkNear(cx, cz, 28)) score = Math.min(1, score + 0.12);
    if (parks?.(cx, cz)) score = Math.max(score, 0.34);
    const slope = Math.abs(ground(cx + 8, cz) - ground(cx - 8, cz)) / 16;
    if (slope > 0.12) score *= 0.45;
    // A wide, fast road with nothing built beside it stays quiet, even if a landmark sits farther off.
    let wide = 0;
    for (const piece of roads.near(cx, cz, 36)) if (piece.width !== FREEWAY) wide = Math.max(wide, piece.width);
    const freeway = [...roads.near(cx, cz, 36)].some((piece) => piece.width === FREEWAY);
    if ((wide >= 12 || freeway) && floor < 1200 && shopsHere < 2 && !parks?.(cx, cz)) score = Math.min(score, 0.06);
    if (floor < 400 && !shopsHere && !parks?.(cx, cz)) score = Math.min(score, 0.08);
    day.set(k, score);
    return score;
  };

  return (x: number, z: number, night = false, rain = false) => {
    let score = base(x, z);
    if (night) score *= parks?.(x, z) ? 0.25 : 0.42;
    if (rain) score *= 0.7;
    return Math.max(0, Math.min(1, score));
  };
}
