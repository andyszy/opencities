import * as THREE from "three";
import { type Ground, groundOf, type Hills } from "../src/engine/hills.ts";
import { FACADE, type Look } from "../src/engine/shaders.ts";
import { roofTones } from "../src/engine/styles.ts";
import type { Box } from "./source.ts";

/** The most corners the ground may have along one side. */
const FINEST = 320;
/** Meters from floor to floor. */
const FLOOR = 3.3;

export function level(flat: THREE.BufferGeometry, up: number) {
  const at = flat.getAttribute("position");
  return flat.setAttribute("normal", new THREE.Float32BufferAttribute(Array.from({ length: at.count * 3 }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3)).translate(0, up, 0);
}

type Corner = [x: number, z: number];
/** The ground of the square as triangles. `at` reads those same triangles, and `drape` cuts flat shapes along them, so nothing floats or sinks. */
export function hillsIn(hills: Hills, [west, south, east, north]: Box, shores: number[][] | null, finest = FINEST) {
  const real = groundOf(hills), cell = (2 * hills.half) / (hills.across - 1), x0 = west / 2, z0 = -north / 2, wide = (east - west) / 2;
  const n = Math.max(8, Math.min(finest, Math.ceil(wide / (hills.fine ? cell / hills.fine.across : cell)))), size = wide / n, row = n + 1, up = new Float32Array(row * row);
  for (let j = 0; j < row; j++) for (let i = 0; i < row; i++) up[j * row + i] = real(x0 + i * size, z0 + j * size);
  // Height data has bumps out at sea, so everything outside the coastline is level water.
  const dry = shores && new Uint8Array(row * row);
  if (dry) {
    for (const ring of shores) {
      const cuts = new Map<number, number[]>();
      for (let a = 0; a < ring.length; a += 2) {
        const b = (a + 2) % ring.length, [ax, az, bx, bz] = [ring[a] / 2, -ring[a + 1] / 2, ring[b] / 2, -ring[b + 1] / 2];
        for (let j = Math.max(0, Math.ceil((Math.min(az, bz) - z0) / size)); j < row && z0 + j * size < Math.max(az, bz); j++) { const x = ax + ((bx - ax) * (z0 + j * size - az)) / (bz - az), own = cuts.get(j); if (own) own.push(x); else cuts.set(j, [x]); }
      }
      for (const [j, xs] of cuts) { xs.sort((a, b) => a - b); for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil((xs[k] - x0) / size)); i < row && x0 + i * size <= xs[k + 1]; i++) dry[j * row + i] = 1; }
    }
    for (let k = 0; k < up.length; k++) if (!dry[k]) up[k] = 0;
  }
  const at: Ground = (x, z) => {
    const c = Math.min(n - 1e-6, Math.max(0, (x - x0) / size)), r = Math.min(n - 1e-6, Math.max(0, (z - z0) / size)), i = Math.floor(c), j = Math.floor(r), u = c - i, v = r - j, k = j * row + i;
    return u + v <= 1 ? up[k] + (up[k + 1] - up[k]) * u + (up[k + row] - up[k]) * v : up[k + row + 1] + (up[k + row] - up[k + row + 1]) * (1 - u) + (up[k + 1] - up[k + row + 1]) * (1 - v);
  };
  const position = new Float32Array(row * row * 3), order = new Uint32Array(n * n * 6);
  for (let j = 0; j < row; j++) for (let i = 0; i < row; i++) position.set([x0 + i * size, up[j * row + i], z0 + j * size], (j * row + i) * 3);
  for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * row + i; for (const v of [k, k + row, k + 1, k + 1, k + row, k + row + 1]) order[o++] = v; }
  const geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(position, 3)).setIndex(new THREE.BufferAttribute(order, 1));
  geometry.computeVertexNormals();
  const soft = geometry.getAttribute("normal"), normal = new THREE.Vector3(), one = new THREE.Vector3();
  const normalAt = (x: number, z: number) => {
    const c = Math.min(n - 1e-6, Math.max(0, (x - x0) / size)), r = Math.min(n - 1e-6, Math.max(0, (z - z0) / size)), i = Math.floor(c), j = Math.floor(r), u = c - i, v = r - j, k = j * row + i;
    normal.set(0, 0, 0);
    for (const [a, w] of u + v <= 1 ? [[k, 1 - u - v], [k + 1, u], [k + row, v]] : [[k + row + 1, u + v - 1], [k + row, 1 - u], [k + 1, 1 - v]]) normal.addScaledVector(one.fromBufferAttribute(soft, a), w);
    return normal.normalize();
  };
  /** Keeps the side of a line where `f` is 0 or more. */
  const keep = (shape: Corner[], f: (p: Corner) => number) => {
    const out: Corner[] = [];
    shape.forEach((a, i) => { const b = shape[(i + 1) % shape.length], p = f(a), q = f(b); if (p >= 0) out.push(a); if (p >= 0 !== q >= 0) { const t = p / (p - q); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } });
    return out;
  };
  const drape = (flat: THREE.BufferGeometry, lift: number) => {
    const from = flat.getAttribute("position").array, spots: number[] = [], normals: number[] = [];
    const put = (shape: Corner[]) => {
      for (let k = 1; k + 1 < shape.length; k++) for (const [x, z] of [shape[0], shape[k], shape[k + 1]]) { const m = normalAt(x, z); spots.push(x, at(x, z) + lift, z); normals.push(m.x, m.y, m.z); }
    };
    for (let t = 0; t < from.length; t += 9) {
      const tri: Corner[] = [[from[t], from[t + 2]], [from[t + 3], from[t + 5]], [from[t + 6], from[t + 8]]], cs = tri.map((p) => (p[0] - x0) / size), rs = tri.map((p) => (p[1] - z0) / size);
      const [i0, i1, j0, j1] = [Math.min(...cs), Math.max(...cs), Math.min(...rs), Math.max(...rs)].map((v) => Math.min(n - 1, Math.max(0, Math.floor(v))));
      for (let j = j0; j <= j1; j++) {
        const z = z0 + j * size, band = j0 === j1 ? tri : keep(keep(tri, (p) => p[1] - z), (p) => z + size - p[1]);
        if (band.length < 3) continue;
        for (let i = i0; i <= i1; i++) {
          const x = x0 + i * size, part = i0 === i1 ? band : keep(keep(band, (p) => p[0] - x), (p) => x + size - p[0]);
          if (part.length < 3) continue;
          const side = (p: Corner) => size - (p[0] - x) - (p[1] - z);
          for (const half of [keep(part, side), keep(part, (p) => -side(p))]) if (half.length > 2) put(half);
        }
      }
    }
    flat.dispose();
    return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(spots, 3)).setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  };
  return { geometry, at, drape, dry };
}

export const hash = (a: number, b: number, c: number) => { const v = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return v - Math.floor(v); };
/** Turns what the engine's own shader reads into colors and window positions that any standard material understands. */
export function colored(g: THREE.BufferGeometry, look: Look, bare = false) {
  const position = g.getAttribute("position"), wall = g.getAttribute("aWall"), about = g.getAttribute("aBuild"), paint = g.getAttribute("aPaint"), count = position.count;
  const color = new Float32Array(count * 3), uv = new Float32Array(count * 2), made = new Map<string, number[]>(), c = new THREE.Color(), rgb = { r: 0, g: 0, b: 0 };
  const hex = (own: string) => { c.set(own).getRGB(rgb, THREE.SRGBColorSpace); return [rgb.r, rgb.g, rgb.b]; }, walls = look.walls.map(hex), roofs = roofTones(look.roofs).map(hex);
  for (let i = 0; i < count; i++) {
    const roof = wall.getY(i) < 0, seed = about.getX(i), facade = about.getZ(i), tall = about.getW(i), own = paint && paint.getX(i) >= 0;
    const key = `${roof ? 1 : 0} ${seed} ${facade} ${tall > 80 ? 80 : tall < 40 ? 0 : tall} ${own ? `${paint.getX(i)} ${paint.getY(i)} ${paint.getZ(i)}` : ""}`;
    let done = made.get(key);
    if (!done) {
      const pick = hash(seed, 1.7, 4.2), shade = 0.93 + 0.14 * hash(seed, 8.1, 2.6), list = roof ? roofs : walls;
      let tone: number[];
      if (own) { c.setRGB(paint.getX(i), paint.getY(i), paint.getZ(i)).getRGB(rgb, THREE.SRGBColorSpace); const gray = rgb.r * 0.3 + rgb.g * 0.59 + rgb.b * 0.11; tone = [rgb.r, rgb.g, rgb.b].map((v) => (bare ? v : v * 0.75 + gray * 0.25)); }
      else if (facade === FACADE.plant) tone = [0.6, 0.61, 0.62].map((v) => v * (0.85 + 0.3 * pick));
      else {
        tone = list[Math.floor(pick * list.length)].map((v) => v * shade);
        // The same fade to gray as on the roofs of the viewer's own towers.
        if (roof) { const t = Math.min(1, Math.max(0, (tall - 45) / 35)), k = (facade === FACADE.glass ? 1 : t * t * (3 - 2 * t)) * 0.8, gray = tone[0] * 0.3 + tone[1] * 0.59 + tone[2] * 0.11; tone = tone.map((v) => v + (gray - v) * k); }
        // Towers are mostly stone, concrete and metal, rarely brick.
        if (!roof) { const t = Math.min(1, Math.max(0, (tall - 40) / 35)), k = t * t * (3 - 2 * t) * 0.8, gray = (tone[0] * 0.3 + tone[1] * 0.59 + tone[2] * 0.11) * 0.7 + 0.2; tone = tone.map((v, j) => v + ([1.03, 1, 0.95][j] * gray - v) * k); }
        if (!roof && facade === FACADE.glass) tone = tone.map((v, j) => v * 0.45 + [0.45, 0.55, 0.63][j] * 0.55);
      }
      c.setRGB(...(tone.map((v) => Math.min(1, v)) as [number, number, number]), THREE.SRGBColorSpace);
      made.set(key, (done = [c.r, c.g, c.b]));
    }
    color.set(done, i * 3);
    // The corner of the picture is plain wall.
    if (!roof && facade !== FACADE.plain && facade !== FACADE.plant) uv.set([wall.getX(i), wall.getY(i) / FLOOR], i * 2);
  }
  for (const name of ["aWall", "aBuild", "aPaint"]) if (g.getAttribute(name)) g.deleteAttribute(name);
  return g.setAttribute("color", new THREE.BufferAttribute(color, 3)).setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}
