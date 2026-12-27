import type { Ground } from "../hills.ts";
import { treeVariation } from "../scenery-format.mjs";
import { OPEN, shapeIn, PALM, SPREADING, tallOf } from "../tree-shapes.mjs";
import type { Roads } from "./roads.ts";

/** An upright post: a trunk, a lamp, a traffic light or a street sign. */
export type Post = { x: number; z: number; r: number; tall: number; /** A plate at knee height reaches from this post to here. */ to?: { x: number; z: number } };
/** A hydrant, bin, bench or planter. Before it turns, its front faces -z. */
export type Furnishing = { kind: "hydrant" | "bin" | "bench" | "planter"; x: number; y: number; z: number; turn: number; posts: Post[] };
/** A car in traffic. `sin` and `cos` point where it goes. */
export type Block = { x: number; y: number; z: number; sin: number; cos: number };
type Spot = { x: number; y: number; z: number };
const CELL = 16;
/** Half of a traffic car's width and length, and its height, in meters. */
export const CAR = { wide: 0.95, long: 2.2, tall: 1.4 };

/** The things in the street that stop people and cars, besides buildings. */
export function thingsOf(ground: Ground, roads: Roads) {
  const trees = new Map<number, Post[]>(), posts = new Map<number, Post[]>(), signs = new Map<number, Post[]>(), onRoad = new Map<Post, boolean>();
  const furniture = new Map<number, Post[]>();
  let cars: Block[] = [], lamps: Post[] = [], namesAt: Post[] = [], furnishings: Furnishing[] = [], revision = 0, signRevision = 0, planting = 0;
  /** One number for each square. Text took twice as long, and Warsaw has 178,000 trees to sort when someone starts to walk. */
  const square = (i: number, j: number) => i * 65536 + j, key = (x: number, z: number) => square(Math.floor(x / CELL), Math.floor(z / CELL));
  const put = (into: Map<number, Post[]>, p: Post) => { const k = key(p.x, p.z), l = into.get(k); if (l) l.push(p); else into.set(k, [p]); };
  /** A few recorded trees stand in the drawn road, where they would only be in the way. */
  const skip = (p: Post) => { let is = onRoad.get(p); if (is === undefined) onRoad.set(p, (is = roads.edge(p.x, p.z) < 0)); return is; };
  return {
    /** The place's trees, three numbers each: east and north in half meters, and height in tenths of a meter with the shape of the crown. The numbers match how trees are drawn. */
    plant(list: Int16Array | null, streamed = false) {
      revision++; planting++;
      trees.clear();
      onRoad.clear();
      if (!list) return;
      for (let i = 0; i < list.length; i += 3) {
        const east = list[i], north = list[i + 1], height = tallOf(list[i + 2]) / 10, shape = shapeIn(list[i + 2]);
        // Match the tree vertex shader's fract after multiplying the stored float.
        const grain = streamed ? Math.fround(treeVariation(east, north) * Math.fround(17.3)) : ((i * 0.137) % 1) * 17.3;
        const radius = height * (shape === PALM ? 0.019 : 0.028) * (0.85 + 0.4 * (grain % 1));
        put(trees, { x: east / 2, z: -north / 2, r: radius, tall: height * (shape === PALM ? 0.87 : shape === SPREADING || shape === OPEN ? 0.56 : 0.45) });
      }
    },
    /** Street signs change more often than lamps and lights. Neither replaces the other. */
    stand(list: Post[], names = false) {
      const into = names ? signs : posts;
      if (names) { namesAt = list; signRevision++; } else { lamps = list; revision++; }
      into.clear();
      for (const p of list) put(into, p);
    },
    get revision() { return revision; },
    get signRevision() { return signRevision; },
    get planting() { return planting; },
    get lamps() { return lamps; },
    get signs() { return namesAt; },
    /** The street furniture within about 150 m, farther than it is drawn, so people can plan their way around it. */
    furnish(list: Furnishing[]) { furnishings = list; furniture.clear(); for (const { posts } of list) for (const p of posts) put(furniture, p); },
    get furniture() { return furnishings; },
    /** Signs get first choice of a corner. Leave room across the face of a low sign too. */
    room(x: number, z: number) {
      if (!this.clear(x, z)) return false;
      for (const a of namesAt) {
        const u = x - a.x, v = z - a.z;
        if (u * u + v * v < 1.44) return false;
        if (!a.to) continue;
        // Between the legs, or within 1 m of the plate they carry.
        const dx = a.to.x - a.x, dz = a.to.z - a.z, d = dx * dx + dz * dz, along = u * dx + v * dz;
        if (along >= 0 && along <= d && (u * dz - v * dx) ** 2 <= d) return false;
      }
      return true;
    },
    /** Leave room for the real lamp and signal positions, and for tree trunks. */
    clear(x: number, z: number, half = 0) {
      const room = 1.2 + half;
      for (let i = Math.floor((x - room) / CELL); i <= Math.floor((x + room) / CELL); i++) for (let j = Math.floor((z - room) / CELL); j <= Math.floor((z + room) / CELL); j++) for (const from of [trees, posts]) {
        for (const p of from.get(square(i, j)) ?? []) if (Math.hypot(x - p.x, z - p.z) < room) return false;
      }
      return true;
    },
    /** The traffic close enough to touch. */
    drive(list: Block[]) { cars = list; },
    /** Moves a round body out of anything it is in. Returns whether it touched something. */
    push(p: Spot, radius: number, tall: number) {
      let touched = false;
      const reach = Math.max(2, radius + 1.3);
      for (let i = Math.floor((p.x - reach) / CELL); i <= Math.floor((p.x + reach) / CELL); i++) for (let j = Math.floor((p.z - reach) / CELL); j <= Math.floor((p.z + reach) / CELL); j++) for (const from of [trees, posts, signs, furniture]) for (const t of from.get(square(i, j)) ?? []) {
        let x = t.x, z = t.z;
        // Nobody walks through the plate between two legs.
        const ex = t.to ? t.to.x - x : 0, ez = t.to ? t.to.z - z : 0, long = Math.hypot(ex, ez);
        if (long) {
          const along = Math.max(0, Math.min(1, ((p.x - x) * ex + (p.z - z) * ez) / long ** 2));
          x += along * ex; z += along * ez;
        }
        const dx = p.x - x, dz = p.z - z, far = Math.hypot(dx, dz), room = radius + t.r;
        if (far >= room) continue;
        const base = ground(t.x, t.z);
        if (p.y > base + t.tall || p.y + tall < base || (from === trees && skip(t))) continue;
        const k = far > 1e-6 ? room / far : 0;
        p.x = k ? x + dx * k : x + (long ? -ez / long : 1) * room;
        p.z = k ? z + dz * k : z + (long ? ex / long : 0) * room;
        touched = true;
      }
      for (const c of cars) {
        if (p.y > c.y + CAR.tall || p.y + tall < c.y) continue;
        const dx = p.x - c.x, dz = p.z - c.z, along = dx * c.sin + dz * c.cos, side = dx * c.cos - dz * c.sin;
        const a = Math.max(-CAR.long, Math.min(CAR.long, along)), s = Math.max(-CAR.wide, Math.min(CAR.wide, side)), off = Math.hypot(along - a, side - s);
        if (off >= radius) continue;
        let toA = along, toS = side;
        // Inside a car, the way out is over the nearest side.
        if (off < 1e-6) { if (CAR.wide - Math.abs(side) < CAR.long - Math.abs(along)) toS = (side < 0 ? -1 : 1) * (CAR.wide + radius); else toA = (along < 0 ? -1 : 1) * (CAR.long + radius); }
        else { toA = a + ((along - a) / off) * radius; toS = s + ((side - s) / off) * radius; }
        p.x = c.x + toA * c.sin + toS * c.cos; p.z = c.z + toA * c.cos - toS * c.sin;
        touched = true;
      }
      return touched;
    },
  };
}
