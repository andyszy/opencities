// Everything street level needs beyond the map itself. `npm run new` runs this, so no place needs work by hand.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import timeZoneAt from "@photostructure/tz-lookup";
import { CLOSED } from "../sources.mjs";
import { overpass, RECENT } from "./net.mjs";
import { number } from "./sections.mjs";
import { project } from "./geo.mjs";
import { streetPaths } from "./copenhagen-streets.mjs";

const AMENITY = "restaurant|cafe|fast_food|bar|pub|ice_cream|food_court|pharmacy|bank|cinema|theatre|nightclub", ISSHOP = new RegExp(`^(${AMENITY})$`);
/** Some places list a page this project can't link to. */
const web = (v) => { try { const u = new URL(/^https?:/i.test(v) ? v : `https://${v}`); return /^https?:$/.test(u.protocol) && u.hostname.includes(".") && !u.username && !CLOSED.test(u.hostname) ? u.href : undefined; } catch { return undefined; } };
const said = (v) => v !== undefined && v !== "no";

/** The shops, restaurants and services with a name. Nothing is guessed, so a missing field stays missing. */
export function shopsFrom(elements) {
  const seen = new Set(), shops = [];
  for (const { type, id, tags: t = {}, ...e } of elements) {
    const at = e.center ?? e, name = (t["name:en"] ?? t.name)?.trim(), kind = ISSHOP.test(t.amenity ?? "") ? t.amenity : t.shop;
    if (!name || !kind || /^(vacant|no)$/.test(kind) || !Number.isFinite(at.lat) || t.opening_hours === "closed") continue;
    if (Object.keys(t).some((k) => /^(disused|abandoned|demolished|closed):(shop|amenity)$/.test(k))) continue;
    // The same shop is sometimes drawn twice, as a point and as a building.
    const same = `${name.toLowerCase()} ${at.lat.toFixed(4)} ${at.lon.toFixed(4)}`;
    if (seen.has(same)) continue;
    seen.add(same);
    shops.push({
      id: `${type[0]}${id}`, name, kind, at: [at.lat, at.lon].map((n) => Math.round(n * 1e5) / 1e5), cuisine: t.cuisine,
      address: t["addr:street"] ? [t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" ") : undefined,
      website: web(t.website ?? t["contact:website"] ?? ""), hours: t.opening_hours, level: t.level, checked: /^\d{4}-\d{2}-\d{2}$/.test(t["check_date:opening_hours"] ?? t.check_date ?? "") ? t["check_date:opening_hours"] ?? t.check_date : undefined,
    });
  }
  return shops.sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Buildings that stand above the street, such as elevated stations and skyways, with how high their underside is when
 * the map says. Otherwise "bridge", or 0 for a station, which counts only where a street runs beneath it. Also buildings that are underground.
 */
export function liftedFrom(elements) {
  const raised = {}, buried = [];
  for (const { type, id, tags: t = {} } of elements) {
    if (!said(t.building)) continue;
    const key = `${type[0]}${id}`, layer = number(t.layer) ?? 0, base = number(t.min_height) ?? (number(t["building:min_level"]) ?? 0) * 3.4;
    if (t.location === "underground" || layer < 0) buried.push(key);
    // A layer alone isn't enough. People also give one to ordinary buildings that stand over a tunnel.
    else if (base >= 2.5 || t.building === "bridge" || said(t.bridge) || (layer > 0 && (said(t.railway) || said(t.public_transport) || /^(train_station|transportation)$/.test(t.building)))) raised[key] = base >= 2.5 ? Math.round(base * 10) / 10 : t.building === "bridge" || said(t.bridge) ? "bridge" : 0;
  }
  return { raised, buried };
}

/** The middle of the box around an outline, which is what the free service calls an element's center. */
const withCenter = (e) => {
  const line = (e.geometry ?? e.members?.flatMap((m) => m.geometry ?? []) ?? []).filter(Boolean), mid = (k) => { const v = line.map((p) => p[k]); return (Math.min(...v) + Math.max(...v)) / 2; };
  return line.length ? { ...e, center: { lat: mid("lat"), lon: mid("lon") } } : e;
};

function bounds({ center: [lat, lon], reach }) {
  const dLat = reach / 111320, dLon = dLat / Math.cos((lat * Math.PI) / 180), edges = [lat - dLat, lon - dLon, lat + dLat, lon + dLon].map((n) => n.toFixed(5));
  return { dLat, dLon, edges, box: `(${edges.join(",")})` };
}

async function pathsFor(place, { extract, ways, query = overpass }, tracks) {
  const { edges, box } = bounds(place);
  const filters = ['way["highway"~"^(footway|pedestrian|path)$"]'];
  if (tracks) filters.push('way["highway"="cycleway"]', ...["cycleway", "cycleway:left", "cycleway:right", "cycleway:both"].map((k) => `way["highway"]["${k}"]`));
  const source = ways ?? (extract ? (await import("./extract.mjs")).readExtract(extract, [filters], edges.map(Number))[0]
    : await query(`[out:json][timeout:180];(${filters.map((f) => f + box + ";").join("")});out body geom;`, { maxAge: RECENT }));
  const sidewalks = new Set(), paths = streetPaths(source, project(place.center), place.reach * 2, sidewalks);
  if (!tracks) { paths.cycles = []; paths.blue = []; }
  return { paths, sidewalks };
}

function saveStreet(folder, { shops, ...about }, sidewalks, say) {
  const limit = 6 * 1024 * 1024, paths = about.paths;
  const tail = `,"shops":[\n${shops.map((s) => JSON.stringify(s)).join(",\n")}\n]}\n`;
  const encode = () => JSON.stringify(about).slice(0, -1) + tail;
  let text = encode(), excess = Buffer.byteLength(text) - limit;
  if (excess > 0) {
    if (!sidewalks) throw new Error(`${folder}/street.json would exceed 6 MB; existing file unchanged`);
    // Roam can infer sidewalks from roads. Within each priority, keep the most
    // usable walking distance per byte. Coordinates are in half meters.
    const ranked = paths.walk.map((line) => {
      let length = 0;
      for (let i = 3; i < line.length; i += 2) {
        const segment = Math.hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1]);
        if (segment >= 12) length += segment;
      }
      const bytes = JSON.stringify(line).length + 1;
      return { line, bytes, priority: sidewalks.has(line) ? 0 : 1, value: length / bytes };
    }).sort((a, b) => a.priority - b.priority || a.value - b.value);
    const skip = new Set();
    for (const { line, bytes } of ranked) {
      if (excess <= 0) break;
      skip.add(line);
      excess -= bytes;
    }
    paths.walk = paths.walk.filter((line) => !skip.has(line));
    text = encode();
    if (Buffer.byteLength(text) > limit || (!paths.walk.length && !paths.plazas.length)) throw new Error(`${folder}/street.json cannot fit walking routes within 6 MB; not written`);
    say(`Street level: omitted ${skip.size} walking lines to fit 6 MB, starting with sidewalks. All squares kept.`);
  }
  writeFileSync(join(folder, "street.json"), text);
}

/** Refresh only the pedestrian layer, keeping the original shop survey and cycle tracks. */
export async function refreshPaths(folder, say, options = {}) {
  const place = JSON.parse(readFileSync(join(folder, "place.json"), "utf8"));
  const street = JSON.parse(readFileSync(join(folder, "street.json"), "utf8"));
  const { paths: { walk, plazas }, sidewalks } = await pathsFor(place, options, false);
  if (!walk.length && !plazas.length) throw new Error(`No public walking paths or squares found in ${folder}; street.json unchanged`);
  const paths = { cycles: [], blue: [], ...street.paths, walk, plazas, read: new Date().toISOString().slice(0, 10) };
  saveStreet(folder, { ...street, paths }, sidewalks, say);
  say(`Street level: ${paths.walk.length} walking paths and ${plazas.length} squares.`);
}

/** Writes `street.json`. Running it again fills the gap if the map was busy. `extract` is a downloaded map, which saves asking at all. */
export async function addStreet(folder, say, { extract, query = overpass } = {}) {
  const json = (f) => JSON.parse(readFileSync(join(folder, f), "utf8")), place = json("place.json"), scene = json("scene.json"), [lat, lon] = place.center, today = new Date().toISOString().slice(0, 10);
  const { dLat, dLon, edges, box } = bounds(place);
  const readExtract = extract && (await import("./extract.mjs")).readExtract;
  const ask = async (filters, out) => extract ? readExtract(extract, [filters.flatMap((f) => ["node", "way", "relation"].map((type) => type + f))], edges.map(Number))[0].map(withCenter) : query(`[out:json][timeout:180];(${filters.map((f) => `nwr${f}${box};`).join("")});out ${out};`, { maxAge: RECENT });
  let missing = false;
  try {
    const shops = shopsFrom(await ask([`["name"]["amenity"~"^(${AMENITY})$"]`, '["name"]["shop"]'], "tags center"))
      // A mall can touch the edge of the map while its middle lies outside.
      .filter((s) => !place.private?.includes(s.id) && Math.abs(s.at[0] - lat) <= dLat && Math.abs(s.at[1] - lon) <= dLon), drawn = new Set([...scene.buildings.map((b) => b[0]), ...(scene.parts ?? []).map((p) => p[9])]);
    const { raised, buried } = liftedFrom(await ask(['["building"]["layer"]', '["building"]["min_height"]', '["building"]["building:min_level"]', '["building"="bridge"]', '["building"]["bridge"]', '["building"]["location"="underground"]'], "tags"));
    const { drawsPaths } = await import("./records.mjs");
    let paths, sidewalks;
    try {
      ({ paths, sidewalks } = await pathsFor(place, { extract, query }, drawsPaths(place.center)));
    } catch (e) {
      if (extract) throw e;
      if (existsSync(join(folder, "street.json"))) {
        const old = json("street.json");
        if (old.paths) paths = { read: old.read, ...old.paths };
      }
      say(`Walking paths couldn't be refreshed: ${e.message}. ${paths ? "Keeping previous paths" : "No paths available"}. Retry: npm run street -- ${folder}`);
    }
    const about = { paths, source: "OpenStreetMap contributors", license: "ODbL", read: today, timeZone: timeZoneAt(lat, lon), raised: Object.fromEntries(Object.entries(raised).filter(([id]) => drawn.has(id))), buried: buried.filter((id) => drawn.has(id)) };
    saveStreet(folder, { ...about, shops }, sidewalks, say);
    const up = Object.keys(about.raised).length;
    say(`Street level: ${shops.length} shops and restaurants, ${shops.filter((s) => s.hours).length} with opening hours, and ${up === 1 ? "1 building that stands" : `${up} buildings that stand`} above the street.`);
    if (paths) say(`Street level: ${paths.walk.length} walking paths and ${paths.plazas.length} squares.`);
  } catch (e) { missing = true; say(`Street level couldn't be built: ${e.message}`); }
  if (missing) say(`Street level still works without them. To try again: npm run street -- ${folder}`);
}
