// The day's numbers about pull requests and the map, as a small page, a card for link previews and a few lines to send to the developers' chat. A prototype.
//   node site/scripts/coverage.mjs --json coverage.json
//   node site/scripts/pulse.mjs --coverage coverage.json --out pulse --url https://example.org/pulse/
// It writes pulse.json, index.html, card.png, snippet.txt and history.jsonl (one line a day, so keep the folder) to --out.
// It only reads GitHub, with the `gh` login or GH_TOKEN, and sends nothing. --url is where index.html will be.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { crc32, deflateSync } from "node:zlib";
import { reasonFor, stopped } from "./auto-merge.mjs";
import { REPO, run } from "./pull-request.mjs";

const { values: args } = parseArgs({ options: { coverage: { type: "string" }, out: { type: "string", default: "pulse" }, url: { type: "string", default: `https://${REPO.split("/")[0]}.github.io/opencities/` } } });
const HOUR = 3_600_000, DAY = 24 * HOUR, now = Date.now(), root = fileURLToPath(new URL("../..", import.meta.url));

/** Asks GitHub for every page of a list of pull requests, up to three times each. */
async function all(filter, fields, size) {
  const [owner, name] = REPO.split("/"), list = [];
  for (let after = "null"; after;) {
    const query = `query={ repository(owner: "${owner}", name: "${name}") { pullRequests(first: ${size}, after: ${after}${filter}) { nodes { ${fields} } pageInfo { hasNextPage endCursor } } } }`;
    let answer;
    for (let left = 2; !answer; left--) {
      const r = await run("gh", ["api", "graphql", "-f", query]);
      if (r.ok) answer = JSON.parse(r.said).data.repository.pullRequests;
      else if (!left) throw new Error(`GitHub didn't answer: ${r.out.split("\n").at(-1)}`);
      else await new Promise((done) => setTimeout(done, 10_000));
    }
    list.push(...answer.nodes);
    after = answer.pageInfo.hasNextPage ? JSON.stringify(answer.pageInfo.endCursor) : null;
  }
  return list;
}

const names = (p) => p.labels.nodes.map((l) => l.name);
const everything = await all(", orderBy: { field: CREATED_AT, direction: ASC }", "number createdAt mergedAt author { login } labels(first: 20) { nodes { name } }", 100);
const open = await all(", states: OPEN", `number title isDraft mergeable createdAt headRefOid author { login } labels(first: 20) { nodes { name } } assignees { totalCount }
  comments(last: 50) { nodes { author { login } authorAssociation } } reviews(last: 20) { nodes { author { login } } } files(first: 41) { totalCount nodes { path changeType } }
  commits(last: 1) { nodes { commit { oid statusCheckRollup { contexts(first: 60) { nodes { ... on CheckRun { name conclusion checkSuite { app { slug } } } ... on StatusContext { context state creator { login } } } } } } } }`, 25);

const round = (n) => (n === null ? null : Math.round(n * 10) / 10);
const average = (l) => (l.length ? round(l.reduce((a, b) => a + b, 0) / l.length) : null);
const median = (l) => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length ? round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
const within = (at, from, to) => at && Date.parse(at) > from && Date.parse(at) <= to;
/** Each author's first merged pull request. */
const first = new Map();
for (const p of everything.filter((p) => p.mergedAt && p.author).sort((a, b) => a.mergedAt.localeCompare(b.mergedAt))) if (!first.has(p.author.login)) first.set(p.author.login, p);

function period(from, to) {
  const merged = everything.filter((p) => within(p.mergedAt, from, to));
  const auto = merged.filter((p) => names(p).includes("merged-by-itself")), person = merged.filter((p) => !auto.includes(p));
  const lane = (l) => { const hours = l.map((p) => (Date.parse(p.mergedAt) - Date.parse(p.createdAt)) / HOUR); return { merged: l.length, averageHours: average(hours), medianHours: median(hours) }; };
  return {
    opened: everything.filter((p) => within(p.createdAt, from, to)).length, merged: merged.length, automationPercent: merged.length ? round((auto.length / merged.length) * 100) : null,
    all: lane(merged), auto: lane(auto), person: lane(person), firstTimeContributors: [...first.values()].filter((p) => within(p.mergedAt, from, to)).length,
  };
}
// A project younger than a week is averaged over the days it has had.
const days = Math.min(7, Math.max(1, (now - Date.parse(everything[0]?.createdAt ?? new Date(now).toISOString())) / DAY));
const week = period(now - 7 * DAY, now);
const trend = Array.from({ length: 7 }, (_, i) => { const to = now - (6 - i) * DAY, p = period(to - DAY, to); return { to: new Date(to).toISOString(), opened: p.opened, merged: p.merged, automationPercent: p.automationPercent, medianHours: p.all.medianHours }; });

// Waiting for a person: the required checks passed, and by auto-merge's own rules it won't go in by itself.
// Files aren't downloaded, so its rules about what is inside them (closed links, private details) aren't applied here.
const off = stopped(everything.filter((p) => p.mergedAt && names(p).includes("merged-by-itself")).reverse().map(names));
const waiting = [], others = { open: open.length, drafts: 0, checksNotPassed: 0, waitingForClaude: 0, wouldMergeByItself: 0 };
for (const pr of open) {
  if (pr.isDraft) { others.drafts++; continue; }
  const commit = pr.commits.nodes[0]?.commit, contexts = commit?.statusCheckRollup?.contexts.nodes ?? [];
  const checks = contexts.filter((c) => c.name).map((c) => ({ name: c.name, result: c.conclusion, app: c.checkSuite?.app?.slug }));
  if (commit?.oid !== pr.headRefOid || !["places", "tests", "build"].every((n) => checks.some((c) => c.name === n && c.app === "github-actions" && c.result === "SUCCESS"))) { others.checksNotPassed++; continue; }
  const review = contexts.find((c) => c.context === "claude-review" && c.creator?.login === "github-actions")?.state;
  const helper = pr.comments.nodes.find((c) => /^(OWNER|MEMBER|COLLABORATOR)$/.test(c.authorAssociation) && c.author?.login !== pr.author?.login && c.author?.login !== "github-actions") ?? pr.reviews.nodes.find((r) => r.author?.login !== pr.author?.login);
  const files = Array.from({ length: pr.files?.totalCount ?? 0 }, (_, i) => ({ path: pr.files.nodes[i]?.path ?? "", change: pr.files.nodes[i]?.changeType, mode: "100644", text: "{}" }));
  const rules = (state) => reasonFor({ draft: false, conflicts: pr.mergeable === "CONFLICTING", labels: names(pr), touched: helper?.author?.login, checks, review: state, files });
  let why = off ? "auto-merge has stopped itself" : rules(review);
  const newPlace = !why && files.some((f) => !existsSync(join(root, f.path.split("/").slice(0, 3).join("/"), "place.json")));
  if (newPlace) why = "its place isn't on the map yet";
  if (!why) others.wouldMergeByItself++;
  else if (!off && review !== "SUCCESS" && review !== "FAILURE" && !rules("SUCCESS")) others.waitingForClaude++;
  else waiting.push({ number: pr.number, title: pr.title, hoursOpen: round((now - Date.parse(pr.createdAt)) / HOUR), assigned: pr.assignees.totalCount > 0, conflicts: pr.mergeable === "CONFLICTING", why });
}
waiting.sort((a, b) => b.hoursOpen - a.hoursOpen);

let places = null;
if (args.coverage) {
  const c = JSON.parse(readFileSync(args.coverage, "utf8")), day = (ago) => new Date(now - ago * DAY).toISOString().slice(0, 10);
  // Places only keep the day they were added, so these count calendar days in UTC.
  const added = (from) => c.days.filter((d) => d.date && d.date >= from).reduce((t, d) => ({ places: t.places + d.places, km2: t.km2 + d.groundKm2 }), { places: 0, km2: 0 });
  places = { measured: c.made, places: c.totals.places, groundKm2: Math.round(c.totals.groundKm2), buildings: c.totals.buildings, addedSinceYesterday: added(day(1)), addedIn7Days: added(day(6)) };
}

const pulse = {
  made: new Date(now).toISOString(), repo: REPO, last24h: period(now - DAY, now), last7d: week,
  perDay7d: { days: round(days), opened: round(week.opened / days), merged: round(week.merged / days) }, trend,
  waiting: { count: waiting.length, assigned: waiting.filter((w) => w.assigned).length, conflicting: waiting.filter((w) => w.conflicts).length, oldestHours: waiting[0]?.hoursOpen ?? null, list: waiting }, others, places,
  // PLACEHOLDERS: fill these from judge.mjs and frames.mjs once their numbers are trusted.
  realism: { score: null, status: "placeholder: not measured yet" },
  frameTimes: { parisMs: null, londonMs: null, status: "placeholder: not measured yet" },
};

const url = args.url.endsWith("/") ? args.url : `${args.url}/`, date = pulse.made.slice(0, 10), link = `${url}?d=${date}`;
const n = (v) => (v === null ? "–" : v.toLocaleString("en-US")), hours = (v) => (v === null ? "–" : `${n(v)} h`), percent = (v) => (v === null ? "–" : `${Math.round(v)}%`);
const d = pulse.last24h, w = pulse.waiting;
const label = new Date(now).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const title = `${label}: ${n(d.merged)} merged, ${percent(d.automationPercent)} by itself, ${w.count} waiting`;
const snippet = [
  `OpenCities pulse, ${label}. Last 24 h: ${n(d.opened)} PRs opened, ${n(d.merged)} merged, ${percent(d.automationPercent)} by itself (7 days: ${percent(week.automationPercent)}).`,
  `Median open to merge: auto ${hours(d.auto.medianHours)}, by a person ${hours(d.person.medianHours)} (7 days: ${hours(week.all.medianHours)} overall).`,
  `Waiting for a person: ${w.count} (${w.assigned} assigned, ${w.conflicting} with conflicts), oldest open ${hours(w.oldestHours)}.`,
  ...(places ? [`Map: ${n(places.places)} places, ${n(places.groundKm2)} km². ${n(d.firstTimeContributors)} first-time contributors.`] : []),
  link,
].join("\n");

mkdirSync(args.out, { recursive: true });
const file = (name) => join(args.out, name), historyFile = file("history.jsonl");
const history = (existsSync(historyFile) ? readFileSync(historyFile, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []).filter((h) => h.date !== date);
history.push({ date, opened: d.opened, merged: d.merged, automationPercent: d.automationPercent, medianHours: d.all.medianHours, waiting: w.count, oldestHours: w.oldestHours, places: places?.places ?? null, groundKm2: places?.groundKm2 ?? null, realism: null, parisMs: null, londonMs: null });
history.sort((a, b) => a.date.localeCompare(b.date));

/** A 1200×630 picture of three numbers, in a 3×5 font: five rows of three dots, one octal digit a row. */
function card(tiles) {
  const font = Object.fromEntries("0:75557 1:26227 2:71747 3:71717 4:55711 5:74717 6:74757 7:71111 8:75757 9:75717 A:25755 B:65656 C:34443 D:65556 E:74647 F:74644 G:34553 H:55755 I:72227 J:11152 K:55655 L:44447 M:57755 N:65555 O:25552 P:65644 Q:25563 R:65655 S:34216 T:72222 U:55557 V:55552 W:55775 X:55255 Y:55222 Z:71247 %:51245".split(" ").map((g) => g.split(":")));
  const width = 1200, height = 630, raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) raw.set([16, 34, 52], y * (width * 3 + 1) + 1 + x * 3);
  const write = (text, middle, top, dot, color) => [...text.toUpperCase()].forEach((letter, i) => {
    const left = middle - ((text.length * 4 - 1) * dot) / 2 + i * 4 * dot;
    [...(font[letter] ?? "00000")].forEach((row, r) => { for (let c = 0; c < 3; c++) if (+row & (4 >> c)) for (let y = 0; y < dot; y++) for (let x = 0; x < dot; x++) raw.set(color, (top + r * dot + y) * (width * 3 + 1) + 1 + (Math.round(left) + c * dot + x) * 3); });
  });
  write(`OPENCITIES ${label}`, 600, 80, 14, [255, 255, 255]);
  tiles.forEach(([value, name], i) => { write(value, 200 + i * 400, 260, 26, [255, 205, 90]); write(name, 200 + i * 400, 450, 8, [190, 210, 230]); });
  const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(width); head.writeUInt32BE(height, 4); head.set([8, 2], 8);
  return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

const safe = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const table = (head, rows) => `<div><table><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table></div>`;
const row = (name, key) => [name, key(d), key(week)];
const description = `${n(d.opened)} opened in 24 h. Median ${hours(d.all.medianHours)} to merge.`;
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>OpenCities pulse</title>
<meta property="og:title" content="${safe(title)}"><meta property="og:description" content="${safe(description)}">
<meta property="og:url" content="${safe(url)}"><meta property="og:image" content="${safe(`${url}card.png?d=${date}`)}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:44rem;margin:auto;padding:1rem;color:#102234}div{overflow-x:auto}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:.25rem .5rem;border-bottom:1px solid #ddd}a.send{display:inline-block;background:#102234;color:#fff;padding:.7rem 1rem;border-radius:.5rem;text-decoration:none}</style></head><body>
<h1>OpenCities pulse</h1><p>${safe(pulse.made.slice(0, 16).replace("T", " "))} UTC</p>
<p><a class="send" href="https://wa.me/?text=${encodeURIComponent(snippet)}">Send to WhatsApp</a></p>
<h2>Pull requests</h2>${table(["", "24 hours", "7 days"], [
  row("Opened", (p) => n(p.opened)), row("Merged", (p) => n(p.merged)), row("Merged by itself", (p) => `${n(p.auto.merged)} (${percent(p.automationPercent)})`), row("Merged by a person", (p) => n(p.person.merged)),
  row("Open to merge, median / average: by itself", (p) => `${hours(p.auto.medianHours)} / ${hours(p.auto.averageHours)}`), row("Open to merge, median / average: by a person", (p) => `${hours(p.person.medianHours)} / ${hours(p.person.averageHours)}`), row("First-time contributors", (p) => n(p.firstTimeContributors)),
])}
<h2>Waiting for a person: ${w.count}</h2><p>${w.assigned} assigned. Checks passed, and not going in by itself.</p>${table(["Pull request", "Open", "Assigned"], w.list.slice(0, 10).map((p) => [`<a href="https://github.com/${REPO}/pull/${p.number}">#${p.number}</a> ${safe(p.title)}`, hours(p.hoursOpen), p.assigned ? "yes" : "no"]))}
${places ? `<h2>The map</h2><p>${n(places.places)} places, ${n(places.groundKm2)} km², ${n(places.buildings)} buildings. Added in 7 days: ${n(places.addedIn7Days.places)} places.</p>` : ""}
<h2>Coming</h2><p>Realism score: not measured yet. Frame times in Paris and London: not measured yet.</p>
<h2>Day by day</h2>${table(["Day", "Opened", "Merged", "By itself", "Waiting", "Places"], history.slice(-14).reverse().map((h) => [safe(h.date), n(h.opened), n(h.merged), percent(h.automationPercent), n(h.waiting), n(h.places)]))}
</body></html>
`;

writeFileSync(file("pulse.json"), `${JSON.stringify(pulse, null, 2)}\n`);
writeFileSync(historyFile, history.map((h) => `${JSON.stringify(h)}\n`).join(""));
writeFileSync(file("card.png"), card([[String(d.merged), "merged in 24h"], [d.automationPercent === null ? "0%" : percent(d.automationPercent), "by itself"], [String(w.count), "waiting"]]));
writeFileSync(file("index.html"), html);
writeFileSync(file("snippet.txt"), `${snippet}\n`);
console.log(snippet);
