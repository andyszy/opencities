import * as THREE from "three";
import type { Ground } from "../hills.ts";
import type { Solid } from "../pick.ts";

/** How far the picture of rooftops reaches from its middle, in meters, and how many cells it has across. */
const REACH = 256, ACROSS = 128, CELL = (2 * REACH) / ACROSS;
/** Lower than any ground around, where nothing stands. */
const NOTHING = -500;
/** How far apart the ground is compared, in meters. Wide enough that the creases between its triangles don't show. */
const SPAN = 6;

/** How the ground lies at a spot: how fast it rises toward the east and the south, and how far it sinks below what is around it, in meters. Rain stands where it is level or sunken, and runs off everywhere else. */
export function lieOf(ground: Ground, x: number, z: number): [east: number, south: number, sunken: number] {
  const w = ground(x - SPAN, z), e = ground(x + SPAN, z), n = ground(x, z - SPAN), s = ground(x, z + SPAN);
  return [(e - w) / (2 * SPAN), (s - n) / (2 * SPAN), (w + e + n + s) / 4 - ground(x, z)];
}

/** Marks how high the buildings stand in each cell around a spot, row by row from the north. */
export function rooftops(solids: Solid[], x: number, z: number) {
  const high = new Float32Array(ACROSS * ACROSS).fill(NOTHING), x0 = x - REACH, z0 = z - REACH;
  for (const { ring, box, high: top, open } of solids) {
    if (open || box.max.x < x0 || box.min.x > x + REACH || box.max.z < z0 || box.min.z > z + REACH) continue;
    const from = Math.max(0, Math.ceil((box.min.z - z0) / CELL - 0.5)), to = Math.min(ACROSS - 1, Math.floor((box.max.z - z0) / CELL - 0.5));
    for (let j = from; j <= to; j++) {
      const north = -(z0 + (j + 0.5) * CELL), cuts: number[] = [];
      for (let i = 0, k = ring.length - 1; i < ring.length; k = i++) { const a = ring[i], b = ring[k]; if (a.y > north !== b.y > north) cuts.push(((b.x - a.x) * (north - a.y)) / (b.y - a.y) + a.x); }
      cuts.sort((a, b) => a - b);
      for (let k = 0; k + 1 < cuts.length; k += 2) for (let i = Math.max(0, Math.ceil((cuts[k] - x0) / CELL - 0.5)); i <= Math.min(ACROSS - 1, Math.floor((cuts[k + 1] - x0) / CELL - 0.5)); i++) high[j * ACROSS + i] = Math.max(high[j * ACROSS + i], top);
    }
  }
  return high;
}

/** What puddles mirror: how high the buildings around a person stand. Only rain looks at it. */
export function mirrorOf() {
  const data = new Uint16Array(ACROSS * ACROSS).fill(THREE.DataUtils.toHalfFloat(NOTHING));
  const roofs = new THREE.DataTexture(data, ACROSS, ACROSS, THREE.RedFormat, THREE.HalfFloatType);
  roofs.minFilter = roofs.magFilter = THREE.LinearFilter;
  roofs.needsUpdate = true;
  /** The middle of the picture, and half its width. */
  const where = new THREE.Vector3(0, 0, REACH);
  return {
    uniforms: { uRoofs: { value: roofs }, uRoofsAt: { value: where } },
    draw(solids: Solid[], x: number, z: number) {
      where.set(x, z, REACH);
      rooftops(solids, x, z).forEach((h, i) => { data[i] = THREE.DataUtils.toHalfFloat(h); });
      roofs.needsUpdate = true;
    },
    dispose() { roofs.dispose(); },
  };
}
