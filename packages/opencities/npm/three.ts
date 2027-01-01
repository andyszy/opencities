import * as THREE from "three";
import { buildingGeometry, flatGeometry, roadGeometry } from "../src/engine/build.ts";
import { applyEdits, flatten, howKnown } from "../src/engine/data.ts";
import { pairs } from "../src/engine/facades.ts";
import { deckGeometry, type Ground } from "../src/engine/hills.ts";
import { hutsIn, roofed } from "../src/engine/huts.ts";
import { sandOnIslands } from "../src/engine/islets.ts";
import { type Beam3, landmarkGeometry, type Taper } from "../src/engine/landmarks.ts";
import { modelGeometry } from "../src/engine/models.ts";
import { tilesOf } from "../src/engine/house-roofs.ts";
import { type Part, partGeometry } from "../src/engine/parts.ts";
import { zeroOf } from "../src/engine/sea.mjs";
import { LIGHT } from "../src/engine/shaders.ts";
import { numbersOf } from "../src/engine/squares.ts";
import { lookOf } from "../src/engine/styles.ts";
import { CONE, PALM } from "../src/engine/tree-shapes.mjs";
import { buildingsOf } from "./data.ts";
import { colored, hash, hillsIn, level } from "./geometry.ts";
import { clipAll, clipLine, cornersIn, inside, read, treesIn } from "./source.ts";
import type { Layer, LoadCity } from "./three-types.ts";
import type { Building } from "./types.ts";

/** How much higher each flat layer is than the one below it, in meters, so they don't flicker. */
const STEP = 0.06;
export const loadCity: LoadCity = async (id, { windows = true, trees = true, ...area } = {}) => {
  const all = await read(id, area), { place, box, zero, reach, middle } = all, look = lookOf(place);
  const scene = applyEdits(all.scene, all.edits, place.center), group = new THREE.Group(), layers: Partial<Record<Layer, THREE.Mesh>> = {};
  group.name = `OpenCities ${place.id}`;
  const add = (name: Layer, geometry: THREE.BufferGeometry, material: THREE.Material, shadow = false) => {
    if (!geometry.getAttribute("position")?.count) { geometry.dispose(); material.dispose(); return; }
    geometry.translate(-zero[0], 0, zero[1]);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    layers[name] = mesh;
    group.add(mesh);
  };

  // The ground first, because everything stands on it.
  const coastal = !scene.inland && scene.land.length > 0;
  const land = scene.hills ? hillsIn({ ...scene.hills, pits: undefined }, box, coastal ? scene.land : null) : null, ground: Ground = land?.at ?? (() => 0);
  let order = 0;
  /** From far away the graphics chip can't tell layers this close apart, so each one also asks to win over those before it. */
  const paint = (color: string, rough = 1) => { const k = order++; return new THREE.MeshStandardMaterial({ color, roughness: rough, polygonOffset: k > 0, polygonOffsetFactor: -k, polygonOffsetUnits: -4 * k }); };
  const [west, north, east, south] = [box[0] / 2, -box[3] / 2, box[2] / 2, -box[1] / 2];
  const plain = () => new THREE.PlaneGeometry(east - west, south - north).rotateX(-Math.PI / 2).translate((west + east) / 2, 0, (north + south) / 2);
  const floor = paint(coastal ? LIGHT.water : look.ground, coastal ? 0.35 : 1);
  if (land?.dry) {
    // The ground below the land has its color too, so the sea can't show through a hillside.
    const sea = floor.color.clone(), soil = new THREE.Color(look.ground), tones = new Float32Array(land.dry.length * 3);
    land.dry.forEach((dry, i) => (dry ? soil : sea).toArray(tones, i * 3));
    land.geometry.setAttribute("color", new THREE.BufferAttribute(tones, 3));
    floor.color.set("#ffffff");
    floor.vertexColors = true;
  }
  add("ground", land?.geometry ?? plain(), floor);
  let above = 0;
  const lay = (name: Layer, flat: THREE.BufferGeometry, color: string, rough = 1) => { above += STEP; add(name, land ? land.drape(flat, above) : level(flat, above), paint(color, rough)); };
  const rings = (list?: number[][]) => flatGeometry(clipAll(list, box).map(pairs));
  if (coastal) lay("land", rings(scene.land), look.ground);
  lay("parks", rings(scene.green), look.green);
  // Beaches go below the water, because one around a lagoon is often drawn right across it. Those on islands come once more on top.
  const beaches = [scene.sand, sandOnIslands(scene.sand, scene.islands)].map(rings), high = [above + STEP, above + STEP * 4];
  above += STEP;
  lay("water", rings(scene.water), LIGHT.water, 0.35);
  lay("islands", rings(scene.islands), look.green);
  add("sand", joined(beaches.map((g, i) => (land ? land.drape(g, high[i]) : level(g, high[i])))), paint(LIGHT.sand));
  above += STEP;
  lay("piers", rings(scene.piers), look.ground);
  lay("roads", roadGeometry(scene.roads.flatMap(([width, ...line]) => clipLine(line, box, 2).map((own): [number, ...number[]] => [width, ...own]))), look.road);

  const which = (scene.decks ?? []).flatMap((_, i) => (inside(scene.decks![i].slice(1), box, 3) ? [i] : [])), place2 = new Map(which.map((i, k) => [i, k]));
  if (which.length) add("bridges", colored(deckGeometry(which.map((i) => scene.decks![i]), look.road, (scene.deckColors ?? scene.decks!.map(() => "")).length ? which.map((i) => scene.deckColors?.[i] ?? "") : undefined, {
    ground, banks: scene.banks?.flatMap((i) => place2.get(i) ?? []), posts: scene.posts?.filter((p) => inside(p.slice(0, 2), box)),
    paths: scene.deckPaths && Object.fromEntries(which.flatMap((i, k) => (scene.deckPaths![i] ? [[k, scene.deckPaths![i]]] : []))),
  }), look, true), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), true);

  // Buildings keep the number they have in the whole map, so one looks the same however large the square is.
  const numbers = numbersOf(scene.buildings.length, scene.gone), here = scene.buildings.flatMap((b, i) => (inside(b.slice(2) as number[], box) ? [i] : []));
  const mine = here.map((i) => scene.buildings[i]), own = here.map((i) => numbers[i]), lone = hutsIn(scene, (id) => howKnown(id, all.facts, all.edits)), { flat, tiled, numbers: kept } = roofed(mine, tilesOf(look), own, new Set(here.flatMap((i, k) => (lone.has(i) ? [k] : []))));
  const groups = new Map<number, Part[]>();
  for (const p of scene.parts ?? []) { const g = groups.get(p[8]); if (g) g.push(p); else groups.set(p[8], [p]); }
  const parts = [...groups.values()].filter((g) => inside(g.flatMap((p) => p.slice(10) as number[]), box)).flat();
  /** What contributors shaped keeps its own windows, as on the site. */
  const known = (id: string | 0) => (id && all.edits.buildings[id] ? 3 : 0);
  const models = (scene.models ?? []).flatMap((m, i) => (inside(cornersIn(m.corners).map((v) => v * 2), box, 3) ? [i] : []));
  const tapers = (scene.tapers ?? []).filter((t: Taper) => inside(t.levels[0].slice(1), box)), beams = (scene.beams ?? []).filter((b: Beam3) => inside([b[2], b[3], b[5], b[6]], box));
  add("buildings", merge([
    buildingGeometry({ buildings: flat, stadiums: scene.stadiums.filter(([, ...r]) => inside(r, box)), joinedFrom: scene.joinedFrom }, ground, known, look, kept, true),
    partGeometry([...parts, ...tiled], known, ground, look),
    modelGeometry(models.map((i) => scene.models![i]), known, models),
    landmarkGeometry(tapers, beams, ground),
  ].map((g) => colored(g, look))), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, map: windows ? windowsOn() : null }), true);

  if (trees) add("trees", forest(treesIn(all.trees, box), ground, Boolean(look.conifers)), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), true);

  const buildings = buildingsOf(all), to = flatten(place.center);
  const at = (x: number, z: number) => ground(x + zero[0], z - zero[1]);
  return {
    id: place.id, name: place.name, group, layers, buildings, at: middle, radius: reach, elevation: zeroOf(scene.hills, place), credit: all.credit,
    ground: at,
    toScene(spot, high = 0) { const [e, n] = to(spot), x = e / 2 - zero[0], z = -n / 2 + zero[1]; return new THREE.Vector3(x, at(x, z) + high, z); },
    toLatLon: (spot) => all.toLatLon([spot.x, -spot.z]),
    buildingAt(point) { group.updateWorldMatrix(true, false); const p = group.worldToLocal(point.clone()); return nearest(buildings, p.x, -p.z); },
    dispose() {
      group.removeFromParent();
      for (const mesh of Object.values(layers)) { const m = mesh.material as THREE.MeshStandardMaterial; mesh.geometry.dispose(); m.map?.dispose(); m.dispose(); }
    },
  };
};

/** One window and the wall around it, repeated along every wall. */
function windowsOn() {
  const wide = 32, high = 32, data = new Uint8Array(wide * high * 4);
  for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) { const pane = x > 7 && x < 25 && y > 8 && y < 26, tone = pane ? [96, 112, 128] : [255, 255, 255]; data.set([...tone, 255], (y * wide + x) * 4); }
  const map = new THREE.DataTexture(data, wide, high);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  map.needsUpdate = true;
  return map;
}

/** Puts several shapes into one, so the whole city takes one draw. Each has the same attributes and an index. */
function merge(list: THREE.BufferGeometry[]) {
  const all = list.filter((g) => g.getAttribute("position").count), out = new THREE.BufferGeometry();
  if (!all.length) return out;
  for (const name of ["position", "normal", "color", "uv"]) {
    const size = name === "uv" ? 2 : 3, own = new Float32Array(all.reduce((n, g) => n + g.getAttribute(name).count * size, 0));
    let to = 0;
    for (const g of all) { own.set(g.getAttribute(name).array, to); to += g.getAttribute(name).count * size; }
    out.setAttribute(name, new THREE.BufferAttribute(own, size));
  }
  const order = new Uint32Array(all.reduce((n, g) => n + (g.index?.count ?? g.getAttribute("position").count), 0));
  let to = 0, from = 0;
  for (const g of all) { const count = g.getAttribute("position").count, n = g.index?.count ?? count; for (let i = 0; i < n; i++) order[to++] = (g.index ? g.index.getX(i) : i) + from; from += count; g.dispose(); }
  return out.setIndex(new THREE.BufferAttribute(order, 1));
}

/** Loose triangles of two flat layers in one shape. */
function joined(list: THREE.BufferGeometry[]) {
  const out = new THREE.BufferGeometry();
  for (const name of ["position", "normal"]) {
    const own = new Float32Array(list.reduce((n, g) => n + g.getAttribute(name).array.length, 0));
    let to = 0;
    for (const g of list) { own.set(g.getAttribute(name).array, to); to += g.getAttribute(name).array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(own, 3));
  }
  for (const g of list) g.dispose();
  return out;
}

/** Every tree in one shape: a trunk, and a round, pointed or palm crown. */
function forest(list: ReturnType<typeof treesIn>, ground: Ground, conifers: boolean) {
  const stem = new THREE.CylinderGeometry(0.018, 0.028, 0.4, 4, 1, true).translate(0, 0.2, 0), round = new THREE.IcosahedronGeometry(0.3, 0).scale(1, 1.15, 1).translate(0, 0.66, 0), cone = new THREE.ConeGeometry(0.2, 0.85, 6).translate(0, 0.575, 0), fan = new THREE.ConeGeometry(0.26, 0.14, 7).translate(0, 0.93, 0), pole = new THREE.CylinderGeometry(0.014, 0.022, 0.9, 4, 1, true).translate(0, 0.45, 0);
  const loose = (g: THREE.BufferGeometry) => { const o = g.index ? g.toNonIndexed() : g; return { spots: o.getAttribute("position").array, turns: o.getAttribute("normal").array, n: o.getAttribute("position").count }; };
  const [bark, crown, needles, palm] = [["#6b5a48"], ["#5f7a45", "#56713f", "#6b8449"], ["#45603f", "#3e583b"], ["#6d8748"]].map((own) => own.map((h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }));
  const kinds = [[loose(stem), loose(round), crown], [loose(stem), loose(cone), needles], [loose(pole), loose(fan), palm]] as const;
  const kindOf = (shape: number) => (shape === PALM ? 2 : shape === CONE || (!shape && conifers) ? 1 : 0);
  const count = list.reduce((n, t) => { const k = kinds[kindOf(t.shape)]; return n + k[0].n + k[1].n; }, 0), position = new Float32Array(count * 3), normal = new Float32Array(count * 3), color = new Float32Array(count * 3);
  let o = 0;
  for (const { x, y, height, shape } of list) {
    const [low, top, tones] = kinds[kindOf(shape)], turn = hash(x, y, 1) * 6.28, cos = Math.cos(turn), sin = Math.sin(turn), wide = height * (0.85 + 0.3 * hash(x, y, 2)), foot = ground(x, -y), tone = tones[Math.floor(hash(x, y, 3) * tones.length)];
    for (const [part, tint] of [[low, bark[0]], [top, tone]] as const) for (let i = 0; i < part.n * 3; i += 3, o += 3) {
      const [a, b, c] = [part.spots[i], part.spots[i + 1], part.spots[i + 2]], [p, q, r] = [part.turns[i], part.turns[i + 1], part.turns[i + 2]];
      position[o] = x + (a * cos - c * sin) * wide; position[o + 1] = foot + b * height; position[o + 2] = -y + (a * sin + c * cos) * wide;
      normal[o] = p * cos - r * sin; normal[o + 1] = q; normal[o + 2] = p * sin + r * cos;
      color[o] = tint[0]; color[o + 1] = tint[1]; color[o + 2] = tint[2];
    }
  }
  for (const g of [stem, round, cone, fan, pole]) g.dispose();
  return new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(position, 3)).setAttribute("normal", new THREE.BufferAttribute(normal, 3)).setAttribute("color", new THREE.BufferAttribute(color, 3));
}

/** How far a spot is from an outline, or 0 inside it. */
function away(ring: ArrayLike<number>[], x: number, y: number) {
  let on = false, best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay, bx, by] = [ring[j][0], ring[j][1], ring[i][0], ring[i][1]], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) on = !on;
    best = Math.min(best, Math.hypot(ax + dx * t - x, ay + dy * t - y));
  }
  return on ? 0 : best;
}
/** A raycast ends right on a wall, and roofs reach a little past theirs. */
const REACH = 0.8;
function nearest(buildings: Building[], x: number, y: number) {
  let best: Building | null = null, least = REACH;
  for (const b of buildings) {
    const { mesh } = b, shapes = mesh ? Array.from({ length: mesh.indices.length / 3 }, (_, t) => [0, 1, 2].map((k) => { const v = mesh.indices[t * 3 + k] * 3; return [mesh.positions[v], mesh.positions[v + 1]]; })) : b.blocks.map((s) => s.outline);
    if (Math.hypot(b.center[0] - x, b.center[1] - y) > 1500) continue;
    for (const ring of shapes) { const d = away(ring, x, y); if (d < least) { least = d; best = b; } }
    if (best === b && !least) return b;
  }
  return best;
}
