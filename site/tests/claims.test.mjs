import assert from "node:assert/strict";
import { test } from "node:test";
import { claimsFrom, placeClaimed, readClaims } from "../src/lib/claims.ts";

const form = (name, who = "I am building it now") => `### Place, with its state or province\n\n${name}\n\n### Who will build it?\n\n${who}\n\n### Why does it belong on the map?\n\n_No response_\n`;
const older = (name) => form(name).replace("Place, with its state or province", "Place and country");
const now = Date.parse("2026-12-25T20:00:00Z");
const open = (number, body, more = {}) => ({ number, body, html_url: `https://github.com/x/y/issues/${number}`, created_at: "2026-12-25T19:00:00Z", updated_at: "2026-12-25T19:00:00Z", user: { login: `user${number}`, type: "User" }, ...more });

test("a claim made with the form names its place", () => {
  assert.equal(placeClaimed(form("San Diego, California, United States")), "San Diego, California, United States");
  assert.equal(placeClaimed(older("Oslo, Norway")), "Oslo, Norway");
  assert.equal(placeClaimed(form("Kraków, Poland").replaceAll("\n", "\r\n")), "Kraków, Poland");
});
test("a suggestion, another issue, a link or a long text isn't shown", () => {
  for (const body of [form("Oslo, Norway", "I'd like someone else to build it"), "The map is broken", null, form("https://example.com"), form("a".repeat(80)), form("<b>Oslo</b>")]) assert.equal(placeClaimed(body), null);
});
test("a claim lapses after a week, and a pull request takes its place", () => {
  assert.deepEqual(claimsFrom([open(1, form("Oslo, Norway"), { created_at: "2026-12-17T00:00:00Z" })], {}, now), []);
  const list = claimsFrom([open(3, "Adds it", { pull_request: {} }), open(2, form("San Diego, California")), open(4, form("Oslo, Norway")), open(5, form("oslo"), { created_at: "2026-12-25T19:30:00Z" })], { 3: ["us/san-diego"] }, now);
  assert.deepEqual(list.map((c) => [c.name, c.user]), [["San Diego", "user3"], ["Oslo", "user4"]]);
  // Search still finds it by its country.
  assert.match(list[1].full, /Norway/);
});

test("a claim on the second page of open issues counts", async () => {
  const first = Array.from({ length: 100 }, (_, i) => open(i + 1, null));
  const list = await readClaims(async (path) => {
    if (path === "issues?state=open&per_page=100&page=1") return first;
    assert.equal(path, "issues?state=open&per_page=100&page=2");
    return [open(101, form("Oslo, Norway"))];
  }, now);
  assert.deepEqual(list.map((c) => [c.name, c.user]), [["Oslo", "user101"]]);
});

test("a place added on the second page of a pull request's files counts", async () => {
  const pull = open(3, null, { pull_request: {} });
  const list = await readClaims(async (path) => {
    if (path === "issues?state=open&per_page=100&page=1") return [pull];
    if (path === `pulls/3/files?per_page=100&page=1&v=${pull.updated_at}`) return Array.from({ length: 100 }, (_, i) => ({ filename: `places/us/fort-myers/buildings/w${i}.json`, status: "added" }));
    assert.equal(path, `pulls/3/files?per_page=100&page=2&v=${pull.updated_at}`);
    return [{ filename: "places/us/fort-myers/place.json", status: "added" }];
  }, now);
  assert.deepEqual(list.map((c) => [c.name, c.user]), [["Fort Myers", "user3"]]);
});

test("a short page ends the list of issues and the list of files", async () => {
  const pull = open(3, null, { pull_request: {} }), calls = [];
  await readClaims(async (path) => {
    calls.push(path);
    return path.startsWith("issues?") ? [pull] : [];
  }, now);
  assert.deepEqual(calls, ["issues?state=open&per_page=100&page=1", `pulls/3/files?per_page=100&page=1&v=${pull.updated_at}`]);
});

test("a pull request shifted onto a second page is read once and never duplicated", async () => {
  const pull = open(100, null, { pull_request: {} }), fileCalls = [];
  const first = [...Array.from({ length: 99 }, (_, i) => open(i + 1, null)), pull];
  const list = await readClaims(async (path) => {
    if (path === "issues?state=open&per_page=100&page=1") return first;
    if (path === "issues?state=open&per_page=100&page=2") return [pull];
    fileCalls.push(path);
    return [{ filename: "places/us/fort-myers/place.json", status: "added" }];
  }, now);
  assert.deepEqual(fileCalls, [`pulls/100/files?per_page=100&page=1&v=${pull.updated_at}`]);
  assert.deepEqual(list.map((c) => [c.name, c.user]), [["Fort Myers", "user100"]]);
});

test("bot and missing-user pull requests skip file fetches, and an exact page of 100 stops on an empty next page", async () => {
  const calls = [];
  const first = [
    open(1, null, { pull_request: {}, user: { login: "dependabot[bot]", type: "Bot" } }),
    open(2, null, { pull_request: {}, user: null }),
    ...Array.from({ length: 98 }, (_, i) => open(i + 3, null)),
  ];
  const list = await readClaims(async (path) => {
    calls.push(path);
    return path.endsWith("page=1") ? first : [];
  }, now);
  assert.deepEqual(list, []);
  assert.deepEqual(calls, ["issues?state=open&per_page=100&page=1", "issues?state=open&per_page=100&page=2"]);
});
