import { BufferAttribute, BufferGeometry, Color, PlaneGeometry, ShapeUtils } from "three";
import { colored, hillsIn, level } from "../npm/geometry.ts";
import { type Box, clipAll, clipLine, creditOf, treesIn } from "../npm/source.ts";
import { buildingGeometry, flatGeometry, roadGeometry, type SceneData } from "../src/engine/build.ts";
import { applyEdits, type Edits, type Facts, flatten, howKnown, type Place } from "../src/engine/data.ts";
import { pairs } from "../src/engine/facades.ts";
import { deckGeometry } from "../src/engine/hills.ts";
import { tilesOf } from "../src/engine/house-roofs.ts";
import { hutsIn, roofed } from "../src/engine/huts.ts";
import { sandOnIslands } from "../src/engine/islets.ts";
import { landmarkGeometry } from "../src/engine/landmarks.ts";
import { type Model, modelGeometry } from "../src/engine/models.ts";
import { readNear } from "../src/engine/near.ts";
import { type Part, partGeometry } from "../src/engine/parts.ts";
import { zeroOf } from "../src/engine/sea.mjs";
import { LIGHT } from "../src/engine/shaders.ts";
import { numbersOf } from "../src/engine/squares.ts";
import { lookOf } from "../src/engine/styles.ts";
import { SHAPES } from "../src/engine/tree-shapes.mjs";
import { encode, grid, type Kind, type Tier } from "./glb.ts";

type Source = {
  place: Place; scene: SceneData; edits: Edits; facts: Record<string, Facts>; trees: Int16Array;
  near: (name: string) => ArrayBuffer;
};

/** Bake the transform normally applied by near.ts, without its WebGL materials and image loader. */
function detail(model: Model, file: ArrayBuffer) {
  const { head, index, place, normal, color } = readNear(file), n = head.corners;
  const offset = [model.near![0] / 10, model.foot / 10, -model.near![1] / 10];
  const positions = new Float32Array(n * 3), normals = new Float32Array(n * 3), colors = new Float32Array(n * 3);
  const rgb = new Color(), build = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const k = i * 4;
    for (let j = 0; j < 3; j++) {
      positions[i * 3 + j] = offset[j] + head.low[j] + head.step * place[k + j];
      normals[i * 3 + j] = normal[k + j];
    }
    rgb.setRGB(color[k] / 255, color[k + 1] / 255, color[k + 2] / 255).convertSRGBToLinear().toArray(colors, i * 3);
    build[k + 2] = -1 - (place[k + 3] & 15);
  }
  return new BufferGeometry().setIndex(new BufferAttribute(index, 1))
    .setAttribute("position", new BufferAttribute(positions, 3)).setAttribute("normal", new BufferAttribute(normals, 3))
    .setAttribute("color", new BufferAttribute(colors, 3)).setAttribute("aBuild", new BufferAttribute(build, 4))
    .setAttribute("aWall", new BufferAttribute(new Float32Array(n * 2), 2));
}

function tierOf(source: Source, scene: SceneData, tier: Tier) {
  const { place, edits, facts } = source, { center, reach } = place, look = lookOf(place);
  const { finish, add, at } = grid(center, tier), overview = tier === "overview", street = tier === "street";
  const r = reach * 2, box: Box = [-r, -r, r, r], coastal = !scene.inland && scene.land.length > 0;
  const resolution = overview ? 56 : street ? 320 : 144;
  const land = scene.hills && hillsIn(scene.hills, box, coastal ? scene.land : null, resolution);
  const ground = land ? land.at : () => 0;
  const base = land ? land.geometry : new PlaneGeometry(r, r, resolution, resolution).rotateX(-Math.PI / 2);
  let left = overview ? 200_000 : Infinity;
  function draw(kind: Kind, g: BufferGeometry, color?: string, id?: string) {
    const cost = (g.index?.count ?? g.getAttribute("position").count) / 3;
    if (cost > left) return;
    left -= cost;
    add(kind, g, color, id);
  }
  if (land && land.dry) {
    const soil: number[] = [], sea: number[] = [], a = base.index!.array;
    for (let i = 0; i < a.length; i += 3) {
      const dry = land.dry[a[i]] + land.dry[a[i + 1]] + land.dry[a[i + 2]];
      (dry >= 2 ? soil : sea).push(a[i], a[i + 1], a[i + 2]);
    }
    draw("ground", base.clone().setIndex(soil), look.ground);
    draw("water", base.setIndex(sea), LIGHT.water);
  } else draw(coastal ? "water" : "ground", base, coastal ? LIGHT.water : look.ground);

  let lift = 0;
  function lay(kind: Kind, g: BufferGeometry, color: string) {
    lift += 0.06;
    draw(kind, land ? land.drape(g, lift) : level(g, lift), color);
  }
  const rings = (list?: number[][]) => flatGeometry(clipAll(list, box).map(pairs));
  if (coastal) lay("ground", rings(scene.land), look.ground);
  lay("green", rings(scene.green), look.green);
  lay("sand", rings(scene.sand), LIGHT.sand);
  lay("water", rings(scene.water), LIGHT.water);
  lay("green", rings(scene.islands), look.green);
  lay("sand", rings(sandOnIslands(scene.sand, scene.islands)), LIGHT.sand);
  lay("piers", rings(scene.piers), look.ground);
  const roads = scene.roads.filter(([w]) => w >= (overview ? 13 : street ? 0 : 7));
  lay("roads", roadGeometry(roads.flatMap(([w, ...line]) => clipLine(line, box, 2).map((points): [number, ...number[]] => [w, ...points]))), look.road);

  const known = (id: string | 0) => howKnown(id, facts, edits);
  const tour = new Set(place.landmarks?.flatMap(l => [l.id, ...l.also ?? []]));
  function shape(kind: "buildings" | "landmarks", g: BufferGeometry, id: string) {
    const { aWall, aBuild } = g.attributes;
    colored(g, look).setAttribute("aWall", aWall).setAttribute("aBuild", aBuild);
    draw(kind, g, undefined, id);
  }
  scene.models?.forEach((m, i) => {
    if (overview && !(m.id && tour.has(m.id)) && !m.open) return;
    const id = m.id || `local:model:${m.name ?? i}`;
    if (street && m.near && m.name) draw("landmarks", detail(m, source.near(m.name)), undefined, id);
    else shape("landmarks", modelGeometry([m], known, [i]), id);
  });
  if (scene.decks?.length) {
    const decks = deckGeometry(scene.decks, look.road, scene.deckColors, {
      ground, banks: scene.banks, posts: overview ? [] : scene.posts, paths: scene.deckPaths, floors: scene.floors,
    });
    // The deck's top is enough at city scale. Keep the original faces, not a second road generator.
    if (overview) {
      const wall = decks.getAttribute("aWall");
      decks.setIndex(Array.from(decks.index!.array).filter(i => wall.getY(i) < 0));
    }
    draw("bridges", colored(decks, look, true));
  }
  scene.tapers?.forEach((t, i) => shape("landmarks", landmarkGeometry([t], [], ground), `local:taper:${i}`));
  if (scene.beams?.length) shape("landmarks", landmarkGeometry([], scene.beams, ground), "local:beams");
  scene.stadiums.forEach((s, i) => shape("landmarks", buildingGeometry({ buildings: [], stadiums: [s] }, ground, known, look), `local:stadium:${i}`));

  const own = numbersOf(scene.buildings.length, scene.gone);
  const { flat, tiled, numbers } = roofed(scene.buildings, tilesOf(look), own, hutsIn(scene, known));
  const groups = new Map<number, Part[]>();
  for (const p of [...scene.parts ?? [], ...tiled]) {
    const group = groups.get(p[8]);
    if (group) group.push(p); else groups.set(p[8], [p]);
  }
  const jobs: { score: number; make: () => void }[] = [];
  function queue(id: string, height: number, outline: number[], make: () => BufferGeometry) {
    const important = tour.has(id) || !!edits.buildings[id];
    if (!important && tier === "district" && height < 16) return;
    const score = important ? Infinity : overview ? height * Math.sqrt(Math.abs(ShapeUtils.area(pairs(outline)))) : 0;
    jobs.push({ score, make: () => shape(important ? "landmarks" : "buildings", make(), id) });
  }
  for (const [group, parts] of groups) {
    const [p] = parts;
    queue(p[9] || `local:part:${group}`, Math.max(...parts.map(a => a[0])), p.slice(10) as number[], () => partGeometry(parts, known, ground, look));
  }
  flat.forEach((b, i) => queue(b[0] || `local:block:${numbers[i]}`, b[1], b.slice(2) as number[],
    () => buildingGeometry({ buildings: [b], stadiums: [], joinedFrom: street ? scene.joinedFrom : 0 }, ground, known, look, [numbers[i]], true)));
  if (overview) jobs.sort((a, b) => b.score - a.score);
  for (const job of jobs) {
    if (left < 8) break;
    job.make();
  }
  if (!overview) for (const { x, y, height, shape } of treesIn(source.trees, box)) {
    if (!street && height < 12) continue;
    at(x, -y).trees.push([x, ground(x, -y), -y, height, shape || (look.conifers ? 2 : 1)]);
  }
  return finish();
}

export function bake(source: Source, write: (file: string, data: Buffer) => void, tiers: Tier[] = ["overview", "district", "street"]) {
  const { place, edits } = source, scene = applyEdits(source.scene, edits, place.center);
  const credit = [creditOf(place).text, ...new Set(place.sources.filter(s => /public domain/i.test(s.license)).map(s => s.name))].join("; ");
  const tiles = [];
  for (const tier of tiers) {
    for (const [key, tile] of tierOf(source, scene, tier)) {
      const file = `${tier}/${key}.glb`, { data, ...stats } = encode(tile, credit);
      write(file, data);
      tiles.push({ tier, file, ...stats });
    }
  }
  const photos = place.photos?.map((half, i) => {
    const name = (["near", "mid", "far"] as const)[i];
    const spot = name !== "far" && place.photoSpots?.[name];
    const [x, y] = spot ? flatten(place.center)(spot) : [0, 0];
    return { file: `${name}.webp`, bounds: [x / 2 - half, -y / 2 - half, x / 2 + half, -y / 2 + half] };
  });
  return { version: 1, place: place.id, origin: place.center, elevation: zeroOf(scene.hills, place), credit, sources: place.sources, photos, treeShapes: SHAPES, tiles };
}
