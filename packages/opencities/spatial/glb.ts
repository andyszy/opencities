import { type BufferGeometry, Color, Vector3 } from "three";
import { tileOf } from "../src/engine/grid.ts";

export type Kind = "ground" | "green" | "water" | "roads" | "buildings" | "landmarks" | "sand" | "piers" | "bridges";
export type Tier = "overview" | "district" | "street";
type Piece = { geometry: BufferGeometry; id?: string; color?: Color; indices: number[] };
type Tile = { layers: Map<Kind, Piece[]>; trees: number[][] };

/** Assign each triangle once, without clipping facades or inventing new corners. */
export function grid(center: [number, number], tier: Tier) {
  const tiles = new Map<string, Tile>(), zoom = { overview: 12, district: 15, street: 17 }[tier];
  const wide = 111320 * Math.cos(center[0] * Math.PI / 180);
  function at(x: number, z: number) {
    const [i, j] = tileOf([center[0] - z / 111320, center[1] + x / wide], zoom);
    const key = `${zoom}_${i}_${j}`;
    let tile = tiles.get(key);
    if (!tile) tiles.set(key, tile = { layers: new Map(), trees: [] });
    return tile;
  }
  function add(kind: Kind, geometry: BufferGeometry, tone?: string, id?: string) {
    const p = geometry.getAttribute("position"), index = geometry.index?.array;
    const pieces = new Map<Tile, Piece>(), color = tone ? new Color(tone) : undefined;
    for (let i = 0; i < (index?.length ?? p.count); i += 3) {
      const a = index?.[i] ?? i, b = index?.[i + 1] ?? i + 1, c = index?.[i + 2] ?? i + 2;
      const tile = at((p.getX(a) + p.getX(b) + p.getX(c)) / 3, (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3);
      let piece = pieces.get(tile);
      if (!piece) {
        pieces.set(tile, piece = { geometry, color, id, indices: [] });
        const layer = tile.layers.get(kind);
        if (layer) layer.push(piece);
        else tile.layers.set(kind, [piece]);
      }
      piece.indices.push(a, b, c);
    }
  }
  // A coarse terrain triangle can cover a cell without its centroid being there.
  // Attach those trees to the nearest occupied cell instead of emitting an empty GLB.
  function finish() {
    const cells = [...tiles].filter(([, tile]) => tile.layers.size).map(([key, tile]) => {
      const [, x, y] = key.split("_").map(Number);
      return { x, y, tile };
    });
    for (const [key, tile] of tiles) if (!tile.layers.size) {
      const [, x, y] = key.split("_").map(Number);
      const distance = (c: typeof cells[number]) => (c.x - x) ** 2 + (c.y - y) ** 2;
      const nearest = cells.reduce((a, b) => distance(a) <= distance(b) ? a : b);
      for (const tree of tile.trees) nearest.tile.trees.push(tree);
      tiles.delete(key);
    }
    return tiles;
  }
  return { finish, add, at };
}

export function encode(tile: Tile, credit: string) {
  const chunks: Buffer[] = [], accessors: object[] = [], bufferViews: object[] = [], meshes = [], materials = [];
  let bytes = 0, vertices = 0, triangles = 0;
  const bounds = [Infinity, Infinity, -Infinity, -Infinity];
  function include(x: number, z: number) {
    bounds[0] = Math.min(bounds[0], x); bounds[1] = Math.min(bounds[1], z);
    bounds[2] = Math.max(bounds[2], x); bounds[3] = Math.max(bounds[3], z);
  }
  for (const [x, , z] of tile.trees) include(x, z);
  function accessor(data: Float32Array | Uint32Array, width: number, range = {}) {
    const indices = data instanceof Uint32Array;
    if (!indices && !data.every(Number.isFinite)) throw new Error("Non-finite GLB attribute");
    const bufferView = bufferViews.push({ buffer: 0, byteOffset: bytes, byteLength: data.byteLength, target: indices ? 34963 : 34962 }) - 1;
    chunks.push(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
    bytes += data.byteLength;
    return accessors.push({ bufferView, componentType: indices ? 5125 : 5126, count: data.length / width, type: width === 1 ? "SCALAR" : `VEC${width}`, ...range }) - 1;
  }
  for (const [name, pieces] of tile.layers) {
    const pick = name === "buildings" || name === "landmarks";
    const count = pieces.reduce((n, p) => n + p.indices.length, 0);
    const order = new Uint32Array(count), positions = new Float32Array(count * 3), normals = new Float32Array(count * 3), colors = new Float32Array(count * 3);
    const ids = new Map<string, number>(), building = new Float32Array(pick ? count : 0);
    const wall = new Float32Array(building.length * 2), build = new Float32Array(building.length * 4);
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity], normal = new Vector3();
    let n = 0, k = 0;
    for (const { geometry, indices, id, color } of pieces) {
      const { position, normal: direction, color: rgb, aWall, aBuild } = geometry.attributes;
      const remap = new Map<number, number>();
      if (pick && !id) throw new Error(`Missing identity in ${name}`);
      if (id && !ids.has(id)) ids.set(id, ids.size);
      for (const i of indices) {
        const old = remap.get(i);
        if (old !== undefined) { order[k++] = old; continue; }
        remap.set(i, n);
        order[k++] = n;
        normal.fromBufferAttribute(direction, i).normalize();
        if (!normal.lengthSq()) normal.set(0, 1, 0);
        normal.toArray(normals, n * 3);
        for (let j = 0; j < 3; j++) {
          const v = position.getComponent(i, j);
          min[j] = Math.min(min[j], v); max[j] = Math.max(max[j], v);
          positions[n * 3 + j] = v;
        }
        if (color) color.toArray(colors, n * 3);
        else colors.set([rgb.getX(i), rgb.getY(i), rgb.getZ(i)], n * 3);
        if (id) {
          building[n] = ids.get(id)!;
          wall.set([aWall.getX(i), aWall.getY(i)], n * 2);
          build.set([aBuild.getX(i), aBuild.getY(i), aBuild.getZ(i), aBuild.getW(i)], n * 4);
        }
        n++;
      }
    }
    include(min[0], min[2]); include(max[0], max[2]);
    vertices += n; triangles += count / 3;
    const attributes = {
      POSITION: accessor(positions.subarray(0, n * 3), 3, { min, max }),
      NORMAL: accessor(normals.subarray(0, n * 3), 3), COLOR_0: accessor(colors.subarray(0, n * 3), 3),
      ...(pick && { _BUILDING: accessor(building.subarray(0, n), 1), _WALL: accessor(wall.subarray(0, n * 2), 2), _BUILD: accessor(build.subarray(0, n * 4), 4) }),
    };
    const material = materials.push({ name, doubleSided: true, pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: name === "water" ? 0.35 : 1 } }) - 1;
    meshes.push({ name, primitives: [{ mode: 4, attributes, material, indices: accessor(order, 1), ...(pick && { extras: { buildings: [...ids.keys()] } }) }] });
  }
  if (!meshes.length) throw new Error("A GLB tile needs geometry");
  const json = Buffer.from(JSON.stringify({
    asset: { version: "2.0", copyright: credit, extras: { trees: tile.trees } },
    scene: 0, scenes: [{ nodes: meshes.map((_, i) => i) }], nodes: meshes.map(({ name }, mesh) => ({ name, mesh })),
    meshes, materials, accessors, bufferViews, buffers: [{ byteLength: bytes }],
  }));
  const padding = Buffer.alloc((4 - json.length % 4) % 4, 32), size = json.length + padding.length;
  const words = (...values: number[]) => Buffer.from(new Uint32Array(values).buffer);
  const data = Buffer.concat([words(0x46546c67, 2, 28 + size + bytes, size, 0x4e4f534a), json, padding, words(bytes, 0x004e4942), ...chunks]);
  return { data, bounds, vertices, triangles, bytes: data.length };
}
