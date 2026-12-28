// Times a fixed route, including the wait for the graphics chip. Not presented fps.
//   node site/scripts/frames.mjs fr/paris gb/london                   this checkout, after `npm run prepare-data -w site`
//   B=../other-checkout node site/scripts/frames.mjs fr/paris         this checkout against another one, taking turns
//   RUNS=7 PHONE=1 OUT=frames.json node site/scripts/frames.mjs fr/paris
//   WALK=1 also walks. Cache /avatars/a.glb and /avatars/clips/{idle,run,jump}.glb from the site under .cache/frames-avatars/ (omit avatars/).
//   ANGLE=swiftshader COUNTS=1 RUNS=1 STEPS=12 to count without painting. RAF=1 for the browser's own frame intervals.
//   ANGLE=vulkan CHROMIUM=/usr/bin/chromium on Asahi Linux
// It serves the finished files itself, compressed like the real site. Compare two versions on the same computer, never two computers.
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright-core";

const here = fileURLToPath(new URL("../..", import.meta.url)), runs = Number(process.env.RUNS ?? 5), phone = Boolean(process.env.PHONE);
const sides = [["a", resolve(process.env.A ?? here)], ...(process.env.B ? [["b", resolve(process.env.B)]] : [])];
/** How many steps each part of the route takes, and how many at its start don't count. */
const STEPS = Number(process.env.STEPS ?? 120), WARM = Math.min(12, STEPS), walk = !!process.env.WALK, raf = !!process.env.RAF;
const angle = process.env.ANGLE ?? (process.platform === "darwin" ? "metal" : "default");
const countsOnly = !!process.env.COUNTS;
if (!process.argv[2] || ![runs, STEPS].every((n) => Number.isInteger(n) && n > 0)) throw Error("Give a place and positive RUNS and STEPS.");

function serve(root) {
  const TYPES = { ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".html": "text/html" }, kept = new Map();
  return new Promise((done) => {
    const server = createServer((q, r) => {
      const path = normalize(decodeURIComponent(new URL(q.url, "http://x").pathname));
      if (path === "/blank.html") return void r.writeHead(200, { "content-type": "text/html" }).end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">');
      const file = path.startsWith("/avatars/") ? join(here, ".cache/frames-avatars", path.slice(9)) : join(root, "site/public", path);
      let hit = kept.get(file);
      if (!hit) {
        let body; try { body = readFileSync(file); } catch { return void r.writeHead(404).end(); }
        const type = TYPES[extname(file)] ?? "application/octet-stream", small = /json|javascript|wasm/.test(type);
        // A place comes without its neighbors, so what is drawn doesn't depend on when they arrive.
        if (file.endsWith("place.json")) body = JSON.stringify({ ...JSON.parse(body), beside: undefined });
        kept.set(file, hit = { type, small, body: small ? gzipSync(body) : body });
      }
      r.writeHead(200, { "content-type": hit.type, "content-length": hit.body.length, ...(hit.small && { "content-encoding": "gzip" }) }).end(hit.body);
    }).listen(0, "127.0.0.1", () => done(server));
  });
}

/** One visit: open the place, wait until everything is in, then fly the route and time every frame. */
async function visit(browser, site, place) {
  const context = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await context.newPage(), wire = await context.newCDPSession(page), problems = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => { if (/THREE.WebGLProgram|WebGL: INVALID|Street sign font:/.test(m.text())) problems.push(m.text()); });
  await page.addInitScript((skip) => {
    // London's map squares can fill the default list before the first street request.
    performance.setResourceTimingBufferSize(4000);
    const m = (window.measured = { triangles: 0, draws: 0, plate: false }), GL = WebGL2RenderingContext.prototype;
    // Did the new Gerrard Street lettering actually reach the sign painter?
    const pen = CanvasRenderingContext2D.prototype, oldText = pen.fillText;
    pen.fillText = function (...a) { if (/爵|祿/.test(a[0])) m.plate = true; return oldText.apply(this, a); };
    for (const [name, at, many] of [["drawElements", 1], ["drawArrays", 2], ["drawElementsInstanced", 1, 4], ["drawArraysInstanced", 2, 3]]) {
      const old = GL[name];
      GL[name] = function (...a) {
        m.draws++;
        m.triangles += (a[at] * (many ? a[many] : 1)) / 3;
        if (!skip) return old.apply(this, a);
      };
    }
  }, countsOnly);
  await page.goto(`${site}/blank.html`);
  if (phone) await wire.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const result = await page.evaluate(async ({ place, STEPS, WARM, raf, walk }) => {
    document.body.innerHTML = '<div id="city" style="position:fixed;inset:0"></div>';
    const { mountCity } = await import("/opencities.js"), m = window.measured;
    const request = requestAnimationFrame.bind(window), frame = () => new Promise(request);
    // During each timed pass the same amount of game time goes by, even on a slower chip.
    let queue = null, next = 0, clock = performance.now();
    const cancel = cancelAnimationFrame.bind(window);
    window.requestAnimationFrame = (fn) => queue ? (queue.set(--next, fn), next) : request(raf ? fn : () => fn(clock));
    window.cancelAnimationFrame = (id) => id < 0 ? queue?.delete(id) : cancel(id);
    const from = performance.now();
    const city = await new Promise((done, fail) => mountCity("#city", { place, base: "/places", trafficUrl: "/drive/traffic", onReady: done, onError: fail }));
    const opens = performance.now() - from;
    await city.complete?.();
    await new Promise((r) => setTimeout(r, 4000));
    const gl = document.querySelector("#city canvas").getContext("webgl2"), names = gl.getExtension("WEBGL_debug_renderer_info");
    const chip = names ? gl.getParameter(names.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const home = city.place.view ?? {}, at = home.at ?? city.place.center, far = home.distance ?? Math.min(2400, city.place.reach * 0.55), facing = home.facing ?? 0, rise = home.rise ?? 0.34;
    const meter = 1 / 111320, wide = Math.cos((at[0] * Math.PI) / 180);
    // Three parts: a full turn at the opening view, a low and close turn among the buildings, and a straight flight across the center.
    const route = {
      turn: (t) => ({ at, facing: facing + 360 * t, rise, distance: far }),
      low: (t) => ({ at, facing: facing + 360 * t, rise: 0.12, distance: 260 }),
      across: (t) => ({ at: [at[0] + (t - 0.5) * 1600 * meter, at[1] + (t - 0.5) * 1600 * meter / wide], facing: facing + 45, rise: 0.3, distance: 600 }),
    };
    const parts = {}, pixel = new Uint8Array(4);
    let walker;
    if (walk) route.walk = () => walker.held.add("up");
    for (const [name, pose] of Object.entries(route)) {
      if (name === "walk") {
        city.setCamera(route.turn(0));
        // Start by the bilingual plates on Gerrard Street, not a kilometre away at Westminster.
        walker = await city.explore("/avatars", "a", place === "gb/london" ? [51.51141, -0.13212] : undefined, 60);
        if (!walker) throw Error("Couldn't enter street mode.");
        await new Promise((r) => setTimeout(r, 2500));
      } else city.setCamera(pose(0));
      const times = [], counts = [], startAt = walker?.at.clone();
      if (!raf) queue = new Map();
      let before = await frame();
      for (let i = -WARM; i < STEPS; i++) {
        m.draws = m.triangles = 0;
        const start = performance.now();
        if (walker) { if (i >= 0) pose(); }
        else city.setCamera(pose(Math.max(0, i) / STEPS));
        if (raf) {
          const now = await frame();
          if (i >= 0) times.push(now - before);
          before = now;
        } else {
          const batch = queue;
          queue = new Map();
          clock += 1000 / 30;
          for (const draw of batch.values()) draw(clock);
          // Reading one pixel makes Chrome wait for this picture, not just queue the work.
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          if (i >= 0) times.push(performance.now() - start);
        }
        if (!m.draws || gl.isContextLost()) throw Error(`Missing frame: ${name} ${i}`);
        if (i >= 0) counts.push([m.draws, m.triangles]);
      }
      if (queue) { const batch = queue; queue = null; for (const draw of batch.values()) requestAnimationFrame(draw); }
      const mean = (k) => counts.reduce((n, c) => n + c[k], 0) / STEPS;
      parts[name] = { times, draws: mean(0), triangles: mean(1), counts, meters: walker?.at.distanceTo(startAt) };
    }
    const assets = performance.getEntriesByType("resource").filter((r) => /\/(street|signs|road-facts)\.json$/.test(r.name) && r.decodedBodySize && r.responseStatus === 200).map((r) => r.name.split("/").pop());
    return { opens, chip, parts, buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight], assets, plate: m.plate };
  }, { place, STEPS, WARM, raf, walk });
  await context.close();
  if (problems.length) throw Error(problems.join("; "));
  if (angle !== "swiftshader" && /swiftshader|llvmpipe/i.test(result.chip)) throw Error(`Software renderer: ${result.chip}`);
  return result;
}

const sorted = (list) => [...list].sort((a, b) => a - b), at = (list, share) => sorted(list)[Math.min(list.length - 1, Math.floor(list.length * share))];
const middle = (list) => at(list, 0.5), round = (n, d = 2) => +n.toFixed(d);
/** How far the runs of one number are apart, as a share of their middle. */
const spread = (list) => { const mid = middle(list); return mid ? (at(list, 1) - sorted(list)[0]) / mid : 0; };

const servers = await Promise.all(sides.map(([, root]) => serve(root)));
// Let RAF mode run faster than the screen.
const args = [`--use-angle=${angle}`, "--enable-gpu", "--ignore-gpu-blocklist", "--disable-frame-rate-limit", "--disable-gpu-vsync"];
if (angle === "swiftshader") args.push("--enable-unsafe-swiftshader", "--disable-dev-shm-usage");
if (angle === "vulkan") args.push("--enable-features=Vulkan");
const browser = await chromium.launch({ channel: process.env.CHANNEL, executablePath: process.env.CHROMIUM, headless: !process.env.HEADED, args });
const rows = [], all = [], began = Date.now();
for (const place of process.argv.slice(2)) {
  const seen = Object.fromEntries(sides.map(([side]) => [side, []]));
  // The first visit also compresses the files on the server. Leave it out of repeated tests.
  for (let run = runs > 1 ? -1 : 0; run < runs; run++) {
    // a b, then b a, so neither side always goes first on a computer that is warming up.
    const order = run % 2 ? [...sides.keys()].reverse() : [...sides.keys()];
    for (const i of order) {
      const v = await visit(browser, `http://127.0.0.1:${servers[i].address().port}`, place);
      if (run >= 0) seen[sides[i][0]].push(v);
      if (!countsOnly) console.error(place, sides[i][0], run + 1, Math.round(v.opens), Object.values(v.parts).map((p) => round(middle(p.times))));
    }
  }
  for (const [side] of sides) {
    const visits = seen[side], opens = visits.map((v) => v.opens);
    const row = { place, side, chip: visits[0].chip };
    if (!countsOnly) Object.assign(row, { "opens ms": Math.round(middle(opens)), "opens range %": round(spread(opens) * 100) });
    for (const part of Object.keys(visits[0].parts)) {
      const mids = visits.map((v) => middle(v.parts[part].times)), slow = visits.map((v) => at(v.parts[part].times, 0.95));
      const counts = new Set(visits.map((v) => JSON.stringify(v.parts[part].counts)));
      if (!countsOnly) Object.assign(row, { [`${part} ms`]: round(middle(mids)), [`${part} p95`]: round(middle(slow)), [`${part} range %`]: `${round(spread(mids) * 100)}/${round(spread(slow) * 100)}` });
      Object.assign(row, { [`${part} draws`]: round(middle(visits.map((v) => v.parts[part].draws))), [`${part} Mtri`]: round(middle(visits.map((v) => v.parts[part].triangles)) / 1e6), [`${part} count sets`]: counts.size });
    }
    rows.push(row);
    all.push({ place, side, visits: visits.map(({ parts, opens, ...v }) => ({
      ...v, opens: countsOnly ? undefined : opens,
      parts: Object.fromEntries(Object.entries(parts).map(([k, { times, ...p }]) => [k, countsOnly ? p : { middle: middle(times), p95: at(times, 0.95), p99: at(times, 0.99), ...p }])),
    })) });
  }
  if (sides.length === 2 && !countsOnly) for (const part of Object.keys(seen.a[0].parts)) {
    const delta = (q) => seen.b.map((v, i) => at(v.parts[part].times, q) / at(seen.a[i].parts[part].times, q) - 1);
    const pairs = delta(0.5);
    console.log(`${place} ${part}: paired change p50 ${round(middle(pairs) * 100)}%, p95 ${round(middle(delta(0.95)) * 100)}%; B faster in ${pairs.filter((x) => x < 0).length}/${runs}`);
  }
  if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify({ when: new Date().toISOString(), seconds: (Date.now() - began) / 1000, browser: browser.version(), phone, raf, countsOnly, runs, steps: STEPS, results: all }));
}
await browser.close();
servers.forEach((s) => s.close());
console.table(rows);
