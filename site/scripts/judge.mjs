// Compares places with open photos of the same spots, and asks two vision models how true and how pleasing they look. A prototype.
//   OUT=.cache/judged node site/scripts/judge.mjs coverage fr/paris us/honolulu     how often a random spot has a usable open photo. Costs cents
//   OUT=.cache/judged node site/scripts/judge.mjs choose fr/paris us/honolulu       choose spots and fetch their photos. Costs cents
//   OUT=.cache/judged node site/scripts/judge.mjs shoot fr/paris us/honolulu        take pictures of the map at those spots. Free
//   OUT=.cache/judged node site/scripts/judge.mjs judge                             score what was shot. Costs money, and stops at CAP dollars
//   OUT=.cache/judged node site/scripts/judge.mjs report                            the numbers so far
// It needs prepared places. PLACES names another folder to look in first. Keys come from GEMINI_API_KEY and OPENAI_API_KEY.
// Photos come from Panoramax, KartaView and Wikimedia Commons only. Never add Google, Apple or Bing: see "Rules on sources" in AGENTS.md.
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import sharp from "sharp";

const root = fileURLToPath(new URL("../..", import.meta.url)), [mode, ...asked] = process.argv.slice(2);
const out = process.env.OUT ?? join(root, ".cache/judged"), folders = [process.env.PLACES, join(root, "site/public/places")].filter(Boolean);
const CAP = Number(process.env.CAP ?? 15), REPEATS = Number(process.env.REPEATS ?? 3), EACH = Number(process.env.EACH ?? 8), DRAWS = Number(process.env.DRAWS ?? 60), NEAR = 50;
const SIZE = { width: 1024, height: 768 }, AGENT = { "user-agent": "OpenCities-judge/0.1 (https://opencities.dev)" };
/** Dollars for a million tokens in and out, read from both price pages on 2026-12-27. Thinking counts as out. */
const MODELS = { "gemini-4-neon": [3, 15], "gpt-6.2-sol": [2, 10] }, SIEVE = "gpt-6-luna", PRICES = { ...MODELS, [SIEVE]: [0.1, 0.5] }, SINCE = 2005;
mkdirSync(out, { recursive: true });
const file = (name) => join(out, name), json = (path) => JSON.parse(readFileSync(path, "utf8")), save = (name, data) => writeFileSync(file(name), JSON.stringify(data, null, 1));
const placeFile = (id, name) => { const found = folders.map((f) => join(f, id, name)).find(existsSync); if (!found) throw new Error(`${id} isn't prepared: no ${name}`); return found; };

/** The same numbers every time for the same words, so a run can be repeated and nobody picks the spots. */
function dice(words) {
  let a = [...words].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
}
const RAD = Math.PI / 180, turn = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
const metres = ([a, b], [c, d]) => Math.hypot((c - a) * 111320, (d - b) * 111320 * Math.cos(a * RAD));
const bearing = ([a, b], [c, d]) => (Math.atan2((d - b) * Math.cos(a * RAD), c - a) / RAD + 360) % 360;
const pool = async (list, many, work) => { const left = list.map((x, i) => [x, i]), done = []; await Promise.all(Array.from({ length: many }, async () => { for (let next; (next = left.shift());) done[next[1]] = await work(...next); })); return done; };

// ---- Spots

/** Random spots, before anyone knows whether they have a photo: along the streets by their length, or at a building. */
function spots(id, kind, many) {
  const place = json(placeFile(id, "place.json")), scene = json(placeFile(id, "scene.json")), roll = dice(`${process.env.SEED ?? "spike"} ${id} ${kind}`), [lat0, lon0] = place.center;
  const earth = (x, y) => [lat0 + y / 2 / 111320, lon0 + x / 2 / (111320 * Math.cos(lat0 * RAD))], inside = ([x, y]) => Math.max(Math.abs(x), Math.abs(y)) / 2 < place.reach * 0.95;
  if (kind === "building") {
    const all = [...scene.buildings.map((b) => [b[2], b[3]]), ...new Map((scene.parts ?? []).map((p) => [p[8], [p[10], p[11]]])).values()].filter(inside);
    return Array.from({ length: many }, () => earth(...all[Math.floor(roll() * all.length)]));
  }
  const lines = scene.roads.flatMap(([, ...r]) => Array.from({ length: r.length / 2 - 1 }, (_, i) => r.slice(i * 2, i * 2 + 4))).filter((l) => inside(l) && inside(l.slice(2)));
  const long = lines.map(([a, b, c, d]) => Math.hypot(c - a, d - b)), total = long.reduce((a, b) => a + b, 0);
  return Array.from({ length: many }, () => { let at = roll() * total, i = 0; while (at > long[i] && i < long.length - 1) at -= long[i++]; const [a, b, c, d] = lines[i], t = long[i] ? at / long[i] : 0; return earth(a + (c - a) * t, b + (d - b) * t); });
}

// ---- Open photos

async function ask(url, tries = 5) {
  for (let i = 0; ; i++) try {
    const r = await fetch(url, { headers: AGENT, signal: AbortSignal.timeout(30_000) });
    if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`);
    return r;
  } catch (e) { if (i >= tries - 1) throw e; await new Promise((r) => setTimeout(r, 2000 * 2 ** i)); }
}
const words = (html) => (html ?? "").replace(/<[^>]*>/g, "").trim().slice(0, 120);

/** Photos taken within a distance of a spot, each with where it was taken, which way it looks if known, and whom to credit. */
const SOURCES = {
  async panoramax([lat, lon], within) {
    const dy = within / 111320, dx = dy / Math.cos(lat * RAD), { features } = await (await ask(`https://api.panoramax.xyz/api/search?bbox=${[lon - dx, lat - dy, lon + dx, lat + dy].map((n) => n.toFixed(6))}&limit=100`)).json();
    return features.map((f) => ({ source: "panoramax", id: f.id, at: [f.geometry.coordinates[1], f.geometry.coordinates[0]], facing: f.properties["view:azimuth"], wide: f.properties["pers:interior_orientation"]?.field_of_view ?? null, by: f.properties["geovisio:producer"] ?? f.providers?.[0]?.name, license: f.properties.license, taken: f.properties.datetime, url: f.assets.sd?.href ?? f.assets.hd.href, page: `https://api.panoramax.xyz/#focus=pic&pic=${f.id}` }));
  },
  async kartaview([lat, lon], within) {
    const { result } = await (await ask(`https://api.kartaview.org/2.0/photo/?lat=${lat}&lng=${lon}&radius=${within}&itemsPerPage=50`)).json();
    // Two fields hold a heading, and each is 0 when it is unknown.
    return (result?.data ?? []).filter((p) => p.projection === "PLANE").map((p) => ({ source: "kartaview", id: p.id, at: [+p.lat, +p.lng], facing: +p.heading || +p.headers || undefined, wide: null, by: "Grab and the KartaView contributors", license: "CC-BY-SA-4.0", taken: p.shotDate, url: p.imageLthUrl, page: `https://kartaview.org/details/${p.sequenceId}/${p.sequenceIndex}` }));
  },
  async commons([lat, lon], within) {
    const { query } = await (await ask(`https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=geosearch&ggscoord=${lat}|${lon}&ggsradius=${Math.max(10, within)}&ggsnamespace=6&ggslimit=50&prop=imageinfo|coordinates|revisions&colimit=50&iiprop=url|mime|extmetadata&iiurlwidth=1024&iiextmetadatafilter=LicenseShortName|Artist|DateTimeOriginal&rvprop=content&rvslots=main`)).json();
    return Object.values(query?.pages ?? {}).filter((p) => p.imageinfo?.[0].mime === "image/jpeg" && p.coordinates).map((p) => {
      const i = p.imageinfo[0], text = p.revisions?.[0].slots.main["*"] ?? "", spot = text.match(/\{\{\s*Location[^}]*\}\}/i)?.[0], way = spot?.match(/heading:\s*([\d.]+)/i)?.[1];
      return { source: "commons", id: p.title, at: [p.coordinates[0].lat, p.coordinates[0].lon], facing: way === undefined ? undefined : +way, camera: Boolean(spot), wide: null, by: words(i.extmetadata.Artist?.value), license: i.extmetadata.LicenseShortName?.value, taken: words(i.extmetadata.DateTimeOriginal?.value), url: i.thumburl, page: i.descriptionurl };
    });
  },
};
const failed = [];
const photosNear = async (at, within) => (await Promise.all(Object.entries(SOURCES).map(([name, find]) => find(at, within).catch((e) => { failed.push(`${name}: ${e.message}`); return []; })))).flat().map((p) => ({ ...p, away: Math.round(metres(at, p.at)) })).filter((p) => p.away <= within);

/** A full circle photo becomes an ordinary one that looks one way. */
async function flat(buffer, wide = 70) {
  const { data, info } = await sharp(buffer).removeAlpha().raw().toBuffer({ resolveWithObject: true }), { width: W, height: H } = SIZE, result = Buffer.alloc(W * H * 3), f = W / 2 / Math.tan((wide / 2) * RAD);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = x - W / 2, b = H / 2 - y, side = Math.atan2(a, f), up = Math.atan2(b, Math.hypot(a, f));
    const u = Math.min(info.width - 1, Math.floor((side / (2 * Math.PI) + 0.5) * info.width)), v = Math.min(info.height - 1, Math.floor((0.5 - up / Math.PI) * info.height));
    data.copy(result, (y * W + x) * 3, (v * info.width + u) * 3, (v * info.width + u) * 3 + 3);
  }
  return sharp(result, { raw: { width: W, height: H, channels: 3 } });
}
async function keepPhoto(photo, name) {
  const raw = Buffer.from(await (await ask(photo.url, 2)).arrayBuffer());
  await (photo.wide === 360 ? await flat(raw) : sharp(raw).rotate().resize({ ...SIZE, fit: "inside" })).jpeg({ quality: 78 }).toFile(file(name));
}
/** The first of a few photos that can really be fetched and that a cheap model finds usable, trying each source in turn. Many listed photos are gone, indoors, blurred or of one sign. */
async function fetched(photos, name, landmark) {
  const turns = Object.keys(SOURCES).map((s) => photos.filter((p) => p.source === s && p.url && !(parseInt(p.taken) < SINCE))), line = Array.from({ length: landmark ? 6 : 3 }, (_, i) => turns.map((t) => t[i])).flat().filter(Boolean);
  let got = 0;
  for (const p of line) {
    try { await keepPhoto(p, name); got++; } catch (e) { failed.push(`${p.source} photo: ${e.cause?.code ?? e.message}`); continue; }
    const { answer, cost } = await call(SIEVE, "sieve", [name], landmark && ` The landmark is ${landmark}. Here the photo may also show mainly that landmark, if it stands in its surroundings and can be seen whole or nearly so.`);
    appendFileSync(file("sieve.jsonl"), `${JSON.stringify({ photo: p.page, ...answer, cost })}\n`);
    if (answer?.usable && (!landmark || answer.landmark_visible)) return { photo: { ...p, shows: answer.shows }, got };
  }
  rmSync(file(name), { force: true });
  return { photo: null, got };
}

/** Random street spots that have a photo with a known direction, and photos that look toward the five landmarks. */
async function choose(id) {
  const place = json(placeFile(id, "place.json")), found = [], tried = { landmarks: 0, landmarksWith: 0, random: 0, randomWith: 0 };
  for (const l of place.landmarks ?? []) {
    tried.landmarks++;
    const toward = (p) => { const way = bearing(p.at, l.at); return p.facing !== undefined ? (turn(p.facing, way) < 18 ? p : null) : null; };
    // A circle photo could be turned toward the landmark, but there is no need so far.
    // Commons gives only the nearest 50, so a famous spot is asked about from around it too.
    const around = [0, 90, 180, 270].map((a) => [l.at[0] + (220 * Math.cos(a * RAD)) / 111320, l.at[1] + (220 * Math.sin(a * RAD)) / (111320 * Math.cos(l.at[0] * RAD))]), near = [];
    for (const at of [l.at, ...around]) near.push(...(await photosNear(at, at === l.at ? 450 : 120)).map((p) => ({ ...p, away: Math.round(metres(l.at, p.at)) })));
    const good = [...new Map(near.map((p) => [p.page, p])).values()].filter((p) => p.away >= 50 && p.wide !== 360).map(toward).filter(Boolean).sort((a, b) => Math.abs(a.away - 180) - Math.abs(b.away - 180));
    const photoFile = `${id.replace("/", "-")}-landmark-${tried.landmarks}-photo.jpg`, { photo } = found.length < EACH / 2 ? await fetched(good, photoFile, l.name) : {};
    if (good[0]) tried.landmarksWith++;
    if (photo) found.push({ kind: "landmark", name: l.name, photo, photoFile, of: good.length });
  }
  const random = [];
  for (const at of spots(id, "street", 250)) {
    if (random.length >= EACH - found.length) break;
    tried.random++;
    const best = (await photosNear(at, NEAR)).filter((p) => p.facing !== undefined).sort((a, b) => a.away - b.away), photoFile = `${id.replace("/", "-")}-random-${tried.random}-photo.jpg`, { photo } = await fetched(best, photoFile);
    if (photo) { tried.randomWith++; random.push({ kind: "random", photo, photoFile, drawn: at }); }
  }
  return { tried, points: [...found, ...random].map((p, i) => ({ key: `${id.replace("/", "-")}-${i + 1}`, place: id, ...p })) };
}

// ---- Pictures of the map

/** Serves the finished files like the real site. With `tall`, every plain building is twice as high, as a mistake that a judge should notice. */
function serve(tall = false) {
  const TYPES = { ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".webp": "image/webp", ".jpg": "image/jpeg", ".html": "text/html" }, kept = new Map();
  return new Promise((done) => {
    const server = createServer((q, r) => {
      const path = normalize(decodeURIComponent(new URL(q.url, "http://x").pathname));
      if (path === "/blank.html") return void r.writeHead(200, { "content-type": "text/html" }).end("<!doctype html>");
      let hit = kept.get(path);
      if (!hit) {
        const from = path.startsWith("/places/") ? folders.map((f) => join(f, path.slice(8))) : [join(root, "site/public", path)], real = from.find(existsSync);
        if (!real) return void r.writeHead(404).end();
        let body = readFileSync(real);
        if (path.endsWith("/place.json")) body = JSON.stringify({ ...JSON.parse(body), beside: undefined });
        if (tall && path.endsWith("/scene.json")) { const s = JSON.parse(body); for (const b of s.buildings) b[1] *= 2; for (const p of s.parts ?? []) { p[0] *= 2; p[1] *= 2; } body = JSON.stringify(s); }
        const type = TYPES[extname(path)] ?? "application/octet-stream", small = /json|javascript|wasm/.test(type);
        kept.set(path, hit = { type, small, body: small ? gzipSync(body) : body });
      }
      r.writeHead(200, { "content-type": hit.type, "content-length": hit.body.length, ...(hit.small && { "content-encoding": "gzip" }) }).end(hit.body);
    }).listen(0, () => done(server));
  });
}

/** The ground's height at any spot, from the viewer's own code. */
async function grounds() {
  const { outputFiles: [f] } = await build({ stdin: { contents: 'export { groundOf } from "./hills.ts";', resolveDir: join(root, "packages/opencities/src/engine") }, bundle: true, write: false, format: "esm", platform: "node", logLevel: "warning" });
  const { groundOf } = await import(`data:text/javascript;base64,${Buffer.from(f.contents).toString("base64")}`);
  return (id) => { const { center } = json(placeFile(id, "place.json")), up = groundOf(json(placeFile(id, "scene.json")).hills); return ([lat, lon]) => up((lon - center[1]) * 111320 * Math.cos(center[0] * RAD), (center[0] - lat) * 111320); };
}

/** Opens one place and takes every picture asked of it. */
async function shoot(site, id, ground, wanted, whole) {
  const browser = await chromium.launch({ channel: process.env.CHANNEL ?? "chromium", args: [process.platform === "darwin" ? "--use-angle=metal" : "--use-angle=default", "--enable-gpu", "--ignore-gpu-blocklist"] });
  const page = await (await browser.newContext({ viewport: SIZE })).newPage(), problems = [];
  page.on("pageerror", (e) => problems.push(e.message));
  await page.goto(`${site}/blank.html`);
  const chip = await page.evaluate(async ({ id, whole }) => {
    document.body.innerHTML = '<style>#city *:not(canvas):not(:has(canvas)){visibility:hidden!important}</style><div id="city" style="position:fixed;inset:0"></div>';
    const { mountCity } = await import("/opencities.js");
    window.city = await new Promise((done, fail) => mountCity("#city", { place: id, base: "/places", ...(whole && { streamBuildings: false }), onReady: done, onError: fail }));
    await city.complete?.();
    city.time("afternoon");
    const gl = document.querySelector("#city canvas").getContext("webgl2"), more = gl.getExtension("WEBGL_debug_renderer_info");
    return gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  }, { id, whole });
  await page.waitForTimeout(3000);
  const take = (name) => page.screenshot({ path: file(name), type: "jpeg", quality: 80 });
  for (const w of wanted.filter((w) => w.above)) {
    await page.evaluate(({ at, facing }) => city.setCamera({ at, facing, rise: 0.55, distance: 420 }), w);
    await page.waitForTimeout(3500);
    await take(w.above);
  }
  // The viewer's vehicle camera is the only one that may come down to the street. Its car is hidden, and it is tilted so the view is level.
  if (wanted.some((w) => w.eye)) {
    await page.evaluate(async () => { window.ride = await city.attachVehicle("/drive/car.bin", (scene) => { window.stage = scene; window.before = new Set(scene.children); return () => {}; }); });
    for (const w of wanted.filter((w) => w.eye)) {
      const slope = 1.75 / 9.3, way = w.facing * RAD, at = [w.at[0] + (6.5 * Math.cos(way)) / 111320, w.at[1] + (6.5 * Math.sin(way)) / (111320 * Math.cos(w.at[0] * RAD))];
      const pose = { at, heading: w.facing, height: ground(w.at) + 1.7 - 2.5 + 6.5 * slope, slope, speed: 0, wheel: 0, dt: 0 };
      const ready = await page.evaluate(async (pose) => {
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        // The car is what joined the scene after the road was asked for.
        const show = () => { ride.pose(pose); for (const o of stage.children) if (!before.has(o) && o.type === "Group") o.visible = false; };
        for (let i = 0; i < 60; i++) { show(); await wait(250); if (i > 14 && ride.ready()) break; }
        show(); await wait(1500);
        return ride.ready();
      }, pose);
      if (!ready) problems.push(`${w.eye}: not ready`);
      await take(w.eye);
    }
  }
  await browser.close();
  // An error in the page stops the drawing, and every later picture would be the same one.
  if (problems.some((p) => !p.endsWith("not ready"))) throw new Error(`${id}: ${problems[0]}`);
  return { chip, problems };
}

// ---- The judges

const score = { type: "integer", description: "0 to 100" }, why = { type: "string", description: "One short line" };
const strict = (properties) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const PARTS = { recognisable: "would someone who knows this spot recognise it", massing: "the right buildings, in the right places, with the right heights and proportions", surfaces: "roofs, walls, materials and colors", streets: "the width, direction and layout of streets, water and open ground", plants: "trees and greenery, or their absence" };
const TASKS = {
  sieve: {
    text: `Will this photo do as a reference for checking a 3D map of a city? It is usable only if it is outdoors, in daylight, sharp, taken from near the ground, and shows a view along a street or across an open space with at least two lasting things, such as buildings, a bridge or a clear street layout. It is not usable if it shows mainly one sign, statue, person, vehicle, plant or event, if things in the way hide most of the surroundings, or if it is a painting, map or old print.`,
    form: strict({ usable: { type: "boolean" }, shows: why, landmark_visible: { type: "boolean", description: "Whether the landmark named above can plainly be seen. False if none is named" } }),
  },
  realism: {
    text: `The FIRST picture is a real photo. The SECOND is a simplified 3D map of what should be the same spot, seen from about the same place and direction. The map never draws people, parked cars, weather or signs, its position can be a few meters off, and its lens may differ: ignore all that. Judge only how true the map is to the lasting things in the photo.
First decide the verdict. "same" if both plausibly show the same spot. "different" if the lasting things contradict each other so much that they show different spots. "cannot_judge" if the photo is too blurred, blocked, close-up, indoors, or otherwise shows too little of the lasting surroundings.
Then score each part from 0 to 100. 90: as good as a careful model made for this spot. 70: clearly this spot, with small faults. 50: the right kind of place, but generic. 30: large things wrong or missing. 10: nothing matches. If the verdict is "different", overall must be 20 or less. If it is "cannot_judge", give 0 everywhere; it is not counted.
${Object.entries(PARTS).map(([k, v]) => `${k}: ${v}`).join("\n")}`,
    form: strict({ verdict: { type: "string", enum: ["same", "different", "cannot_judge"] }, ...Object.fromEntries(Object.keys(PARTS).flatMap((k) => [[k, score], [`${k}_why`, why]])), overall: score, overall_why: why }),
  },
  delight: {
    text: `Two pictures of one spot in a stylised 3D map of a real city that people explore for fun: from the street, then from the air. You have no photo, so don't guess whether it is accurate.
Score from 0 to 100. 90: you would share it. 70: pleasant and inviting. 50: fine but plain. 30: dull or untidy. 10: ugly or empty.
pleasing: light, color and composition. interesting: things to discover, variety, a reason to go around the corner. care: does it look finished rather than like a placeholder.
Then list only faults that are plainly visible as something BROKEN in the map itself: floating or sunken things, false hills or cliffs, holes, buildings standing in a road or in water, flickering or torn surfaces. Say which picture. Simple shapes and low detail are not faults. An empty list is a good answer.`,
    form: strict({ pleasing: score, pleasing_why: why, interesting: score, interesting_why: why, care: score, care_why: why, overall: score, broken: { type: "array", items: strict({ what: why, picture: { type: "string", enum: ["street", "air"] }, sure: { type: "string", enum: ["low", "medium", "high"] } }) } }),
  },
  pair: {
    text: `The FIRST picture is a real photo. The SECOND and THIRD are two versions, A and B, of a simplified 3D map. Which version is closer to the photo in its lasting things: buildings, heights, roofs, street layout, greenery? Ignore people, cars, weather and small shifts of the camera. Answer "neither" only if you truly can't tell.`,
    form: strict({ closer: { type: "string", enum: ["A", "B", "neither"] }, sure: score, why }),
  },
};

let spent = existsSync(file("calls.jsonl")) ? readFileSync(file("calls.jsonl"), "utf8").trim().split("\n").filter(Boolean).reduce((n, l) => n + JSON.parse(l).cost, 0) : 0;
async function call(model, task, pictures, more = "") {
  const { form } = TASKS[task], text = TASKS[task].text + more, data = pictures.map((p) => readFileSync(file(p)).toString("base64")), google = model.startsWith("gemini");
  const [url, headers, body] = google
    ? [`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { "x-goog-api-key": process.env.GEMINI_API_KEY }, { contents: [{ parts: [{ text }, ...data.map((d) => ({ inlineData: { mimeType: "image/jpeg", data: d } }))] }], generationConfig: { responseMimeType: "application/json", responseJsonSchema: form, thinkingConfig: { thinkingLevel: "low" } } }]
    : ["https://api.openai.com/v1/responses", { authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, { model, store: false, reasoning: { effort: "low" }, input: [{ role: "user", content: [{ type: "input_text", text }, ...data.map((d) => ({ type: "input_image", detail: "high", image_url: `data:image/jpeg;base64,${d}` }))] }], text: { format: { type: "json_schema", name: task, strict: true, schema: form } } }];
  for (let i = 0; ; i++) {
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(180_000) }).catch((e) => ({ ok: false, status: e.name, text: async () => "" }));
    if (!r.ok) { if (i < 4 && (r.status === 429 || r.status >= 500 || typeof r.status === "string")) { await new Promise((w) => setTimeout(w, 3000 * 2 ** i)); continue; } throw new Error(`${model} said ${r.status}: ${(await r.text()).slice(0, 200)}`); }
    const a = await r.json(), u = google ? a.usageMetadata : a.usage;
    const tokens = google ? [u.promptTokenCount, (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0)] : [u.input_tokens, u.output_tokens], cost = (tokens[0] * PRICES[model][0] + tokens[1] * PRICES[model][1]) / 1e6;
    spent += cost;
    const said = google ? a.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text).join("") : a.output?.flatMap((o) => o.content ?? []).map((c) => c.text ?? "").join("");
    let answer = null; try { answer = JSON.parse(said); } catch { /* Kept as an answer that couldn't be read. */ }
    return { answer, tokens, cost };
  }
}

// ---- What each word on the command line does

if (mode === "coverage") {
  const rows = [], all = existsSync(file("coverage.json")) ? json(file("coverage.json")) : {};
  for (const id of asked) for (const kind of ["street", "building"]) {
    const seen = await pool(spots(id, kind, DRAWS), 2, async (at, i) => { const photos = await photosNear(at, NEAR); return { at, photos, ...(await fetched(photos.filter((p) => p.facing !== undefined).sort((a, b) => a.away - b.away), `coverage-${i}.jpg`)) }; }), share = (test) => Math.round((100 * seen.filter((s) => s.photos.some(test)).length) / seen.length);
    const row = { place: id, kind, spots: seen.length, "any %": share(() => true), "with direction %": share((p) => p.facing !== undefined), ...Object.fromEntries(Object.keys(SOURCES).map((s) => [`${s} %`, share((p) => p.source === s)])), "could be fetched %": Math.round((100 * seen.filter((s) => s.got).length) / seen.length), "usable %": Math.round((100 * seen.filter((s) => s.photo).length) / seen.length), "since 2020 %": share((p) => p.facing !== undefined && parseInt(p.taken) >= 2020) };
    rows.push(row); all[`${id} ${kind}`] = { ...row, seen: seen.map(({ at, photos }) => [at.map((n) => +n.toFixed(5)), photos.length]) };
  }
  for (let i = 0; i < DRAWS; i++) rmSync(file(`coverage-${i}.jpg`), { force: true });
  save("coverage.json", all); console.table(rows);
  if (failed.length) console.log(`${failed.length} requests failed, counted as no photo:`, [...new Set(failed)].join("; "));
} else if (mode === "choose") {
  const points = existsSync(file("points.json")) ? json(file("points.json")) : { tried: {}, points: [] };
  for (const id of asked) if (!points.tried[id]) {
    const { tried, points: own } = await choose(id);
    points.tried[id] = tried; points.points.push(...own); save("points.json", points);
    console.log(id, JSON.stringify(tried));
  }
} else if (mode === "shoot") {
  const points = json(file("points.json"));
  const [real, tall] = [await serve(), await serve(true)], ground = await grounds();
  for (const id of asked) {
    const own = points.points.filter((p) => p.place === id), up = ground(id), view = (p, more, by = 0) => ({ at: p.photo.at, facing: (p.photo.facing + by) % 360, ...more });
    const first = await shoot(`http://localhost:${real.address().port}`, id, up, own.flatMap((p) => [view(p, { eye: p.eye = `${p.key}-eye.jpg`, above: p.above = `${p.key}-above.jpg` }), view(p, { eye: p.back = `${p.key}-back.jpg` }, 180)]));
    const second = await shoot(`http://localhost:${tall.address().port}`, id, up, own.map((p) => view(p, { eye: p.tall = `${p.key}-tall.jpg` })), true);
    console.log(id, first.chip, [...first.problems, ...second.problems].join("; ")); save("points.json", { ...points, chip: first.chip });
  }
  real.close(); tall.close();
} else if (mode === "judge") {
  for (const k of ["GEMINI_API_KEY", "OPENAI_API_KEY"]) if (!process.env[k]) throw new Error(`Set ${k}`);
  const { points } = json(file("points.json")), done = new Set(existsSync(file("calls.jsonl")) ? readFileSync(file("calls.jsonl"), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l).job) : []), jobs = [];
  for (const [n, p] of points.entries()) {
    // Another place's picture of the same kind stands in for a map of the wrong city.
    const others = points.filter((o) => o.place !== p.place && o.kind === p.kind), other = others[n % others.length];
    for (const model of Object.keys(MODELS)) for (let i = 0; i < REPEATS; i++) {
      const add = (task, name, pictures, more = {}) => jobs.push({ job: [p.key, model, name, i].join(" "), key: p.key, model, task, name, i, pictures, ...more });
      add("realism", "realism", [p.photoFile, p.eye]);
      add("delight", "delight", [p.eye, p.above]);
      for (const [name, bad] of [["back", p.back], ["tall", p.tall], ["other city", other?.eye]]) if (bad) {
        if (i === 0) add("realism", `realism ${name}`, [p.photoFile, bad]);
        const swap = dice(`${p.key} ${model} ${name}`)() < 0.5 ? i % 2 === 0 : i % 2 === 1;
        add("pair", `pair ${name}`, swap ? [p.photoFile, bad, p.eye] : [p.photoFile, p.eye, bad], { right: swap ? "B" : "A" });
      }
    }
  }
  const only = process.env.ONLY, left = jobs.filter((j) => !done.has(j.job) && (!only || j.key.includes(only)));
  let stopped = 0;
  await pool(left, 6, async ({ pictures, ...j }) => {
    // Six calls may be on their way, so it stops a little early.
    if (spent > CAP - 0.5) return void stopped++;
    try { appendFileSync(file("calls.jsonl"), `${JSON.stringify({ ...j, pictures, ...(await call(j.model, j.task, pictures)) })}\n`); } catch (e) { console.log(j.job, e.message); }
  });
  console.log(`${left.length - stopped} calls tried, ${stopped} not made because of the limit, $${spent.toFixed(2)} spent in all`);
}
if (mode === "judge" || mode === "report") {
  const { points } = json(file("points.json")), calls = readFileSync(file("calls.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((c) => c.answer), models = Object.keys(MODELS);
  const mean = (l) => l.length ? l.reduce((a, b) => a + b, 0) / l.length : null, short = (n, d = 0) => (n === null || Number.isNaN(n) ? "-" : +n.toFixed(d)), of = (key, model, name) => calls.filter((c) => c.key === key && c.model === model && c.name === name).map((c) => c.answer);
  const counted = (list) => list.filter((a) => a.verdict !== "cannot_judge").map((a) => a.overall), spread = (l) => (l.length > 1 ? Math.max(...l) - Math.min(...l) : null);
  const rows = points.map((p) => ({ key: p.key, what: p.name ?? "random", photo: p.photo.source, ...Object.fromEntries(models.flatMap((m) => { const r = of(p.key, m, "realism"), d = of(p.key, m, "delight"), s = m.split("-")[0]; return [[`${s} real`, short(mean(counted(r)))], [`${s} says`, r.map((a) => a.verdict[0]).join("")], [`${s} delight`, short(mean(d.map((a) => a.overall)))], [`${s} broken`, d.map((a) => a.broken.filter((b) => b.sure === "high").length).join("")]]; })) }));
  console.table(rows);
  const both = (name, value) => points.map((p) => models.map((m) => mean(value(of(p.key, m, name))))).filter((x) => x.every((v) => v !== null));
  const together = (pairs) => { const [a, b] = [0, 1].map((i) => pairs.map((p) => p[i])), [x, y] = [mean(a), mean(b)], top = mean(pairs.map(([p, q]) => (p - x) * (q - y))), under = Math.sqrt(mean(a.map((v) => (v - x) ** 2)) * mean(b.map((v) => (v - y) ** 2))); return { points: pairs.length, correlation: short(top / under, 2), "mean gap": short(mean(pairs.map(([p, q]) => Math.abs(p - q))), 1) }; };
  const plain = (l) => l.map((a) => a.overall);
  console.log("Two models together"); console.table({ realism: together(both("realism", counted)), delight: together(both("delight", plain)) });
  console.log("One model asked again: highest minus lowest score, middle and worst");
  console.table(Object.fromEntries(models.flatMap((m) => [["realism", counted], ["delight", plain]].map(([name, value]) => { const l = points.map((p) => spread(value(of(p.key, m, name)))).filter((v) => v !== null).sort((a, b) => a - b); return [`${m} ${name}`, { middle: l[l.length >> 1], worst: l.at(-1) }]; }))));
  console.log("By place"); const places = [...new Set(points.map((p) => p.place))], scores = (id, m, name, value) => points.filter((p) => p.place === id).map((p) => mean(value(of(p.key, m, name)))).filter((v) => v !== null);
  console.table(Object.fromEntries(places.map((id) => [id, Object.fromEntries(models.flatMap((m) => [["realism", counted], ["delight", plain]].map(([name, value]) => { const l = scores(id, m, name, value); return [`${m.split("-")[0]} ${name}`, l.length ? `${short(mean(l))} (${short(Math.min(...l))}-${short(Math.max(...l))}, n ${l.length})` : "-"]; })))])));
  console.log("Deliberate mistakes");
  console.table(Object.fromEntries(models.flatMap((m) => ["back", "tall", "other city"].map((name) => {
    const pairs = calls.filter((c) => c.model === m && c.name === `pair ${name}`), one = points.map((p) => [mean(counted(of(p.key, m, "realism"))), of(p.key, m, `realism ${name}`)[0]]).filter(([a, b]) => a !== null && b);
    return [`${m} ${name}`, { "pairs right": `${pairs.filter((c) => c.answer.closer === c.right).length}/${pairs.length}`, neither: pairs.filter((c) => c.answer.closer === "neither").length, "chose the first": pairs.filter((c) => c.answer.closer === "A").length, "true score": short(mean(one.map(([a]) => a))), "mistake's score": short(mean(one.filter(([, b]) => b.verdict !== "cannot_judge").map(([, b]) => b.overall))), "scored lower": `${one.filter(([a, b]) => b.verdict !== "cannot_judge" && b.overall < a).length}/${one.length}`, "said different": one.filter(([, b]) => b.verdict === "different").length }];
  }))));
  const cost = (test) => calls.filter(test).reduce((n, c) => n + c.cost, 0), used = (test) => { const l = calls.filter(test); return l.length ? `$${(cost(test) / l.length).toFixed(4)}` : "-"; };
  console.log(`$${cost(() => true).toFixed(2)} for ${calls.length} calls that could be read. One call:`); console.table(Object.fromEntries(models.map((m) => [m, Object.fromEntries(Object.keys(TASKS).map((t) => [t, used((c) => c.model === m && c.task === t)]))])));
}
