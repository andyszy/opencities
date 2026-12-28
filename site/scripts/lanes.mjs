// Says which way a pull request can go, from the names of the files it changes alone. It never reads or runs them, and it merges nothing: a lane only says which checks can stand in for a person. docs/reviewing.md has today's rules.
//   node site/scripts/lanes.mjs LIST.json   counts the lanes in a list of [{ number, files: [{ path, change }], live: ["us/boston"] }]
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { reasonFor } from "./auto-merge.mjs";

export const LANES = {
  small: "merges by itself today",
  "new-place": "one new place, with data only",
  "new-place-code": "one new place, with code that only it uses",
  model: "detailed models in one place that is live",
  "live-place": "other data of one place that is live",
  person: "a person reviews it",
};
const PLACE = /^places\/([a-z]{2}\/[a-z0-9-]+)\/(.+)$/;
// The files that `npm run check` knows. Anything else could be something that no check reads.
const DATA = /^(?:(?:place|scene|facts|street|furniture|signs|road-facts|about|border|sights|sites|christmas|rails|postboxes|gardens)\.json|trees\.bin|(?:near|mid|far|beyond)(?:-small)?\.webp|preview(?:-small\.webp|\.jpg)|(?:SOURCES|LESSONS)\.md|(?:buildings|businesses|bridges|models)\/[a-z0-9-]+\.json|near\/[a-z0-9-]+\.bin)$/;
const MODEL = /^(?:models\/|near\/)/, BESIDE_MODEL = /^(?:(?:models|near|buildings)\/|(?:scene|facts|place)\.json$|(?:SOURCES|LESSONS)\.md$)/;
/** Today's own rule for small changes, asked about the names alone, as if everything else about them were fine. */
const small = (files) => reasonFor({ labels: [], files: files.map((f) => ({ ...f, mode: "100644", text: "{}" })), checks: ["places", "tests", "build"].map((name) => ({ name, app: "github-actions", result: "SUCCESS" })), review: "SUCCESS" });
/** Code that only one place uses: its file for the builder, and its drawing scripts, which start with its name. */
const ownCode = (path, id) => { const [country, name] = id.split("/"); return path === `packages/opencities/src/builder/cities/${country}-${name}.mjs` || new RegExp(`^site/scripts/art/${name}(?:-[a-z0-9-]+)?\\.(?:mjs|json)$`).test(path); };

/** The lane of a pull request and why. `files` have a path and a change, as GitHub names them, and `live` tells whether main has a place. `total` is how many files GitHub counts, because it lists at most 3,000. */
export function laneOf({ files, total = files.length, live }) {
  const person = (why) => ({ lane: "person", why });
  if (!files.length || files.length < total) return person("GitHub doesn't list all its files");
  if (!small(files) && live(PLACE.exec(files[0].path)[1])) return { lane: "small", place: PLACE.exec(files[0].path)[1], why: LANES.small };
  const inside = files.map((f) => PLACE.exec(f.path)), places = [...new Set(inside.filter(Boolean).map((m) => m[1]))];
  if (places.length !== 1) return person(places.length ? `it changes ${places.length} places` : "it changes no place");
  const [place] = places, fresh = !live(place), other = files.filter((_, i) => !inside[i]), strange = inside.find((m) => m && !DATA.test(m[2]));
  if (strange) return person(`it has a kind of file that no check knows: ${strange[0]}`);
  const lane = (name) => ({ lane: name, place, why: LANES[name] });
  if (!fresh) {
    if (other.length) return person(`it changes ${other[0].path}`);
    const gone = files.find((f) => !["ADDED", "MODIFIED"].includes(f.change));
    if (gone) return person(`it removes or renames ${gone.path}`);
    return lane(inside.some((m) => MODEL.test(m[2])) && inside.every((m) => BESIDE_MODEL.test(m[2])) ? "model" : "live-place");
  }
  if (!files.some((f) => f.path === `places/${place}/place.json`)) return person("it has no place.json");
  const shared = other.find((f) => f.change !== "ADDED" || !ownCode(f.path, place));
  if (shared) return person(`it changes ${shared.path}`);
  if (files.some((f) => f.change !== "ADDED")) return person("it changes files that a new place can't have yet");
  return lane(other.length ? "new-place-code" : "new-place");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const found = JSON.parse(readFileSync(process.argv[2], "utf8")).map((p) => ({ number: p.number, ...laneOf({ ...p, live: (id) => p.live.includes(id) }) }));
  for (const lane of Object.keys(LANES)) { const own = found.filter((p) => p.lane === lane); console.log(`${lane.padEnd(15)} ${String(own.length).padStart(4)}  ${own.slice(0, 12).map((p) => `#${p.number}`).join(" ")}`); }
}
