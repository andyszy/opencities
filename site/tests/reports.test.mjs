import assert from "node:assert/strict";
import test from "node:test";
import { DAY, HOUR } from "../src/lib/limits.ts";
import { parse, TAGS } from "../src/lib/report.ts";
import { clean, KEPT, LIMITS, newest, receive } from "../src/lib/reports.ts";
import { linesOf } from "../scripts/reports.mjs";

const places = new Set(["pt/lisbon"]), id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const report = { id: id(1), place: "pt/lisbon", on: "w123", tags: ["shape", "name"], version: "" };

/** A database in memory with the same rules: all of it or none. */
function base() {
  const docs = new Map(), b = { docs, secret: "s", clock: 1_800_000_000_000, now: () => b.clock, list: () => [...docs.keys()].filter((k) => k.startsWith("reports/")) };
  b.store = {
    async get(path) { return docs.get(path) ?? null; },
    async find(list, field, is, value, limit, most) {
      const all = [...docs].filter(([k, d]) => k.startsWith(`${list}/`) && (is === "LESS_THAN" ? d[field] < value : d[field] > value)).map(([k, data]) => ({ id: k.split("/")[1], data }));
      return (most ? all.sort((x, y) => y.data[field] - x.data[field]) : all).slice(0, limit);
    },
    async commit(writes) {
      if (writes.some((w) => ("add" in w && docs.has(w.add)) || ("drop" in w && !docs.has(w.drop)))) return null;
      return writes.flatMap((w) => { if ("add" in w) docs.set(w.add, w.data); else if ("drop" in w) docs.delete(w.drop); else { const n = (docs.get(w.count)?.n ?? 0) + w.by; docs.set(w.count, { ...docs.get(w.count), ...w.data, n }); return [n]; } return []; });
    },
  };
  return b;
}
const send = (b, body, { site = "same-origin", from = "1.2.3.4" } = {}) => receive(new Request("https://x.test/api/reports", { method: "POST", headers: { "Sec-Fetch-Site": site, "x-real-ip": from }, body: typeof body === "string" ? body : JSON.stringify(body) }), b, async () => places);
const nth = (n) => ({ ...report, id: id(n) });

test("a report is read only when every part of it makes sense", () => {
  assert.deepEqual(parse({ ...report, note: "hello" }, places), report, "words are left out");
  assert.deepEqual(parse({ ...report, tags: ["name", "shape", "name"] }, places), report, "a tag counts once");
  assert.deepEqual(parse({ ...report, tags: [...TAGS], version: "a".repeat(40) }, places)?.tags, [...TAGS]);
  for (const [why, x] of Object.entries({ nothing: null, text: "hi", "a bad id": { ...report, id: "../own/secret" }, "an unknown place": { ...report, place: "pt/porto" }, "a map id with words": { ...report, on: "w12 hi" }, "no building": { ...report, on: "" }, "no tags": { ...report, tags: [] }, "an unknown tag": { ...report, tags: ["shape", "ugly"] }, "tags as text": { ...report, tags: "shape" }, "too many tags": { ...report, tags: Array(8).fill("shape") }, "words as the version": { ...report, version: "hello" } })) assert.equal(parse(x, places), null, why);
});
test("a report is kept once, and nothing says who sent it", async () => {
  const b = base();
  assert.deepEqual(await Promise.all([send(b, report), send(b, report)]), [202, 202]);
  assert.equal(await send(b, report), 202);
  assert.deepEqual(await newest(b.store, 5), [{ report, at: b.clock }]);
  assert.ok(!JSON.stringify([...b.docs]).includes("1.2.3.4"));
  for (let i = 2; i <= LIMITS.hour; i++) assert.equal(await send(b, nth(i)), 202, "it counted once");
  assert.equal(await send(b, nth(99)), 429);
});
test("other sites, long texts and nonsense are refused, and without a database nothing is taken", async () => {
  const b = base();
  assert.equal(await send(b, report, { site: "cross-site" }), 403);
  assert.equal(await send(b, { ...report, note: "x".repeat(1000) }), 403);
  assert.equal(await send(b, "{"), 400);
  assert.equal(await send(null, report), 503);
  assert.equal(b.docs.size, 0);
});
test("one connection has a limit for an hour and a day, also when all come at once", async () => {
  const b = base();
  b.clock = Math.ceil(b.clock / DAY) * DAY;
  const got = await Promise.all(Array.from({ length: 25 }, (_, i) => send(b, nth(i))));
  assert.ok(got.filter((s) => s === 202).length <= LIMITS.hour); assert.equal(b.list().length, got.filter((s) => s === 202).length);
  let n = 100;
  for (let h = 1; h < 8; h++) { b.clock += HOUR; for (let i = 0; i < LIMITS.hour; i++) await send(b, nth(n++)); }
  assert.equal(b.list().length, LIMITS.day);
  assert.equal(await send(b, nth(998), { from: "9.9.9.9" }), 202, "others go on");
  b.clock += DAY; assert.equal(await send(b, nth(999)), 202);
});
test("everybody together has a limit for a day, and whoever is refused uses up nothing", async () => {
  const b = base();
  for (let i = 0; i < LIMITS.all; i++) assert.equal(await send(b, nth(i), { from: `c${i % 60}` }), 202);
  assert.equal(await send(b, nth(900), { from: "new" }), 429);
  assert.equal([...b.docs.values()].filter((d) => d.n > 0).reduce((sum, d) => sum + d.n, 0), LIMITS.all * 3);
});
test("reports go after 180 days", async () => {
  const b = base(); await send(b, report); b.clock += KEPT; assert.equal(await clean(b), 0); b.clock += 1; assert.equal(await clean(b), 1); assert.equal(b.list().length, 0);
});
test("maintainers read one line for each building, the most reported first", () => {
  const at = Date.UTC(2026, 11, 29), one = (n, on, tags) => ({ report: { ...nth(n), on, tags }, at });
  assert.deepEqual(linesOf([one(1, "w5", ["name"]), one(2, "w9", ["shape"]), one(3, "w9", ["place", "shape"])], "https://x.test"), ["2  shape x2, place  2026-12-29  https://x.test/lisbon?building=w9", "1  name  2026-12-29  https://x.test/lisbon?building=w5"]);
});
