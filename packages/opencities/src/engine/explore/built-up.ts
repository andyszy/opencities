/** Scene rings are half meters east and north. Explore uses meters east and south. */
type Ring = readonly number[];
export type Building = readonly [string | 0, number, ...number[]];

const CELL = 48;
const key = (i: number, j: number) => i * 65536 + j;
const cell = (v: number) => Math.floor(v / CELL);

function ringOf(building: Building): Ring {
  return building.slice(2) as number[];
}

function inside(x: number, z: number, ring: Ring) {
  const u = x * 2, v = -z * 2;
  let hit = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const yi = ring[i + 1], yj = ring[j + 1];
    if (yi > v !== yj > v && u < ring[i] + ((ring[j] - ring[i]) * (v - yi)) / (yj - yi)) hit = !hit;
  }
  return hit;
}

/** Distance in meters from a spot to a building outline, or 0 inside it. */
function gap(x: number, z: number, ring: Ring) {
  if (inside(x, z, ring)) return 0;
  let best = Infinity;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const ax = ring[j] / 2, az = -ring[j + 1] / 2, bx = ring[i] / 2, bz = -ring[i + 1] / 2;
    const dx = bx - ax, dz = bz - az, span = dx * dx + dz * dz;
    const t = span ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / span)) : 0;
    best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
  }
  return best;
}

/**
 * How built-up the map is, from building outlines already loaded.
 * `builtUp(x, z)` is 0 in open country and 1 in a dense block of buildings.
 * A later change can use the same score for how many people walk a street.
 */
export function builtUpOf(buildings: readonly Building[] = []) {
  const cells = new Map<number, Ring[]>();
  for (const building of buildings) {
    const ring = ringOf(building);
    if (ring.length < 6) continue;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < ring.length; i += 2) {
      const x = ring[i] / 2, z = -ring[i + 1] / 2;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    for (let i = cell(x0 - 12); i <= cell(x1 + 12); i++) for (let j = cell(z0 - 12); j <= cell(z1 + 12); j++) {
      const k = key(i, j), list = cells.get(k);
      if (list) list.push(ring); else cells.set(k, [ring]);
    }
  }
  const near = (x: number, z: number) => cells.get(key(cell(x), cell(z))) ?? [];
  const covered = (x: number, z: number, room: number) => near(x, z).some((ring) => gap(x, z, ring) <= room);

  return (x: number, z: number, reach = 72) => {
    if (!buildings.length) return 0;
    let built = 0, samples = 0;
    const step = reach / 3;
    for (let dx = -reach; dx <= reach; dx += step) for (let dz = -reach; dz <= reach; dz += step) {
      if (dx * dx + dz * dz > reach * reach) continue;
      samples++;
      if (covered(x + dx, z + dz, 6)) built++;
    }
    return samples ? built / samples : 0;
  };
}

/** One score, for a caller that does not keep the index. */
export function builtUp(x: number, z: number, buildings: readonly Building[] = [], reach = 72) {
  return builtUpOf(buildings)(x, z, reach);
}
