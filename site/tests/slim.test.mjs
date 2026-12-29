import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { bring, slimOf } from "../scripts/bring.mjs";
import { codeOf, fingerprintOf, keeperOf } from "../scripts/kept.mjs";
import { sendMaps } from "../scripts/maps.mjs";
import { pretendR2 } from "../scripts/pretend-r2.mjs";
import { forward, isBig, releaseReady, slim } from "../scripts/slim.mjs";

const git = (cwd, ...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.org", "-c", "core.autocrlf=false", ...args], { cwd, encoding: "utf8" }).trim();
/** A small project with two places, a copy of it without file contents, as on GitHub's job, and a folder for the slim copy. */
async function around(work) {
  const dir = mkdtempSync(join(tmpdir(), "slim-test-")), root = join(dir, "main"), thin = join(dir, "thin"), copy = join(dir, "copy");
  const put = (files, message) => { for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text); } git(root, "add", "-A"); git(root, "commit", "-qm", message); return git(root, "rev-parse", "HEAD"); };
  mkdirSync(root); git(root, "init", "-q", "-b", "main"); git(root, "config", "uploadpack.allowFilter", "true"); git(root, "config", "uploadpack.allowAnySHA1InWant", "true");
  const first = put({ "README.md": "hello", "places/aa/one/place.json": "{}", "places/aa/one/scene.json": "[1]", "places/aa/one/far-small.webp": "photo", "places/aa/one/street.json": "{}", "places/aa/two/place.json": "{}", "places/aa/two/scene.json": "[2]" }, "first");
  const url = pathToFileURL(root).href, checkout = (commit) => { rmSync(copy, { recursive: true, force: true }); git(thin, "push", "-q", "origin", `${commit}:refs/heads/slim`); git(dir, "clone", "-q", "--depth=1", "-b", "slim", url, copy); };
  git(dir, "clone", "-q", "--filter=blob:none", "--no-checkout", url, thin);
  try { await work({ root, thin, copy, put, first, url, checkout }); } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("only the largest kinds of map files are left out", () => {
  for (const f of ["places/fr/paris/scene.json", "places/fr/paris/trees.bin", "places/fr/paris/near.webp", "places/fr/paris/beyond-small.webp", "examples/bay/bridge/scene.json"]) assert.ok(isBig(f), f);
  for (const f of ["places/fr/paris/place.json", "places/fr/paris/preview-small.webp", "places/fr/paris/buildings/1.json", "places/fr/paris/models/a.bin", "site/public/drive/near.webp", "scene.json"]) assert.ok(!isBig(f), f);
});

test("release waits for the live version and only moves forward on main", () => around(async ({ root, thin, put, first }) => {
  const bin = join(dirname(root), "bin"), runs = join(bin, "runs.json");
  mkdirSync(bin);
  writeFileSync(join(bin, "gh"), '#!/bin/sh\ncat "$SLIM_TEST_RUNS"\n');
  chmodSync(join(bin, "gh"), 0o755);
  const second = put({ "README.md": "second" }, "second");
  git(root, "branch", "release", first);
  git(thin, "fetch", "-q", "origin");
  const current = slim(thin, second, null);
  git(thin, "push", "-q", "origin", `${current}:refs/heads/slim`);
  const script = fileURLToPath(new URL("../scripts/slim.mjs", import.meta.url));
  const run = (...args) => execFileSync(process.execPath, [script, ...args], { cwd: thin, encoding: "utf8", env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, SLIM_TEST_RUNS: runs } });
  assert.match(run("--release", "--go"), /has not caught up/);
  assert.equal(git(root, "rev-parse", "slim"), current);
  git(root, "branch", "-f", "release", second);
  assert.match(run("--release", "--go"), /already has/);
  const third = put({ "README.md": "third" }, "third");
  git(root, "branch", "-f", "release", third);
  const fourth = put({ "README.md": "fourth" }, "fourth");
  const check = (sha, conclusion) => ({ head_sha: sha, status: "completed", conclusion, created_at: "2026-12-29T00:00:00Z" });
  assert.throws(() => run("--release", "--go"), /Command failed/);
  assert.equal(git(root, "rev-parse", "slim"), current);
  writeFileSync(runs, JSON.stringify({ workflow_runs: [check(fourth, "failure"), check(third, "success")] }));
  assert.match(run("--release", "--go"), /checks or release changed/);
  assert.equal(git(root, "rev-parse", "slim"), current);
  git(root, "branch", "-f", "release", fourth);
  writeFileSync(runs, JSON.stringify({ workflow_runs: [check(fourth, "failure")] }));
  assert.match(run("--release", "--go"), /checks or release changed/);
  assert.equal(git(root, "rev-parse", "slim"), current);
  writeFileSync(runs, JSON.stringify({ workflow_runs: [check(fourth, "success")] }));
  assert.match(run("--release", "--go"), /Moved/);
  const next = git(root, "rev-parse", "slim");
  assert.equal(git(root, "rev-parse", `${next}^`), current);
  assert.equal(JSON.parse(git(root, "show", `${next}:slim.json`)).commit, fourth);
  const stale = slim(thin, third, current);
  assert.throws(() => git(thin, "push", "-q", "origin", `${stale}:refs/heads/slim`));
  assert.equal(git(root, "rev-parse", "slim"), next);
  assert.throws(() => forward(thin, fourth, null), /slim is missing/);
  git(root, "checkout", "-q", "-b", "other", first);
  const other = put({ "README.md": "other" }, "other");
  git(thin, "fetch", "-q", "origin", other);
  assert.throws(() => forward(thin, other, next), /not on main/);
  assert.equal(forward(thin, fourth, slim(thin, other, null)), false);
}));

test("a failed newer check holds publishing, and incomplete history fails closed", () => {
  const state = { from: "a", tip: "c", whole: true };
  assert.equal(releaseReady({ ...state, list: [{ failed: true }, { passed: true }] }, "a"), false);
  assert.equal(releaseReady({ ...state, list: [{}, { passed: true }, { failed: true }] }, "a"), true);
  assert.equal(releaseReady({ ...state, list: [{}], whole: false }, "a"), false);
  assert.equal(releaseReady({ ...state, list: [] }, "other"), false);
});

test("the release copy is opt-in and runs inside the existing release job", () => {
  const release = readFileSync(new URL("../../.github/workflows/release.yml", import.meta.url), "utf8");
  const slimWorkflow = readFileSync(new URL("../../.github/workflows/slim.yml", import.meta.url), "utf8");
  assert.match(release, /if: vars\.SLIM_RELEASE == 'on' && vars\.SLIM == 'on' && vars\.RELEASE == 'on'\n\s+run: node site\/scripts\/slim\.mjs --go --release/);
  assert.match(slimWorkflow, /vars\.SLIM_RELEASE != 'on'/);
  assert.match(slimWorkflow, /run: node site\/scripts\/slim\.mjs --go\s*$/);
});

test("without release mode slim still follows main", () => around(async ({ root, thin, put, first }) => {
  git(root, "branch", "release", first);
  const second = put({ "README.md": "second" }, "second");
  const script = fileURLToPath(new URL("../scripts/slim.mjs", import.meta.url));
  assert.match(execFileSync(process.execPath, [script, "--go"], { cwd: thin, encoding: "utf8" }), /Moved/);
  assert.equal(JSON.parse(git(root, "show", "slim:slim.json")).commit, second);
}));

test("the slim copy holds everything else, says what is missing, and never downloads a map", () => around(async ({ root, thin, copy, put, first, checkout }) => {
  const one = slim(thin, first, null);
  const has = (code) => { try { execFileSync("git", ["cat-file", "-e", code], { cwd: thin, env: { ...process.env, GIT_NO_LAZY_FETCH: "1" }, stdio: "ignore" }); return true; } catch { return false; } };
  assert.ok(!has(git(root, "rev-parse", `${first}:places/aa/one/scene.json`)));
  assert.deepEqual(git(thin, "ls-tree", "-r", "--name-only", one).split("\n"), ["README.md", "places/aa/one/place.json", "places/aa/one/street.json", "places/aa/two/place.json", "slim.json"]);
  assert.equal(slim(thin, first, one), null, "the same version isn't made twice");
  const second = put({ "places/aa/one/scene.json": "[1, 1]", "README.md": "hello again" }, "second");
  git(thin, "fetch", "-q", "origin");
  const two = slim(thin, second, one);
  assert.equal(git(thin, "rev-parse", `${two}^`), one, "it only goes forward");
  checkout(two);
  const { commit, files } = slimOf(copy);
  assert.equal(commit, second);
  assert.deepEqual(files, { "places/aa/one/far-small.webp": codeOf(Buffer.from("photo")), "places/aa/one/scene.json": codeOf(Buffer.from("[1, 1]")), "places/aa/two/scene.json": codeOf(Buffer.from("[2]")) });
  assert.equal(readFileSync(join(copy, "README.md"), "utf8"), "hello again");
  assert.equal(slimOf(root), null);
}));

test("missing files come back as they were, and an error is never hidden", () => around(async ({ thin, copy, first, url, checkout }) => {
  checkout(slim(thin, first, null));
  assert.equal(await bring(copy, first, ["places/aa/one/scene.json", "places/aa/one/far-small.webp", "places/aa/one/place.json"], url), 2);
  assert.equal(readFileSync(join(copy, "places/aa/one/scene.json"), "utf8"), "[1]");
  assert.ok(!existsSync(join(copy, "places/aa/two/scene.json")));
  assert.equal(await bring(copy, first, ["places/aa/one/scene.json"], "file:///nowhere"), 0, "nothing is asked for twice");
  await assert.rejects(bring(copy, first, ["places/aa/two/other.json"], url));
  await assert.rejects(bring(copy, "0".repeat(40), ["places/aa/two/scene.json"], url));
  await assert.rejects(bring(copy, first, ["places/aa/two/scene.json"], "file:///nowhere"));
  // Many files come with the whole version, and only those that were asked for are put in place.
  assert.equal(await bring(copy, first, ["places/aa/two/scene.json"], url, 1), 1);
  assert.equal(readFileSync(join(copy, "places/aa/two/scene.json"), "utf8"), "[2]");
}));

test("git ending before it has read the list is an ordinary error, not a crash", { skip: process.platform === "win32" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "slim-pipe-")), path = process.env.PATH, many = Array.from({ length: 20_000 }, (_, i) => `places/aa/one/${i}/scene.json`);
  try {
    // A git that says yes to everything and reads nothing.
    writeFileSync(join(dir, "git"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    process.env.PATH = `${dir}:${path}`;
    await assert.rejects(bring(dir, "0".repeat(40), many, "file:///nowhere"), /GitHub didn't have 20000 map files/);
  } finally { process.env.PATH = path; rmSync(dir, { recursive: true, force: true }); }
});

test("a place has the same fingerprint with and without its large files", () => around(async ({ root, thin, copy, first, checkout }) => {
  checkout(slim(thin, first, null));
  const own = "places/aa/one", missing = Object.fromEntries(Object.entries(slimOf(copy).files).filter(([f]) => f.startsWith(`${own}/`)).map(([f, code]) => [f.slice(own.length + 1), code]));
  const whole = fingerprintOf(join(root, own), {}, "code");
  assert.equal(fingerprintOf(join(copy, own), missing, "code"), whole);
  assert.notEqual(fingerprintOf(join(copy, own), { ...missing, "scene.json": codeOf(Buffer.from("[3]")) }, "code"), whole);
  assert.notEqual(fingerprintOf(join(copy, own), {}, "code"), whole);
}));

test("an address on R2 is used only for the same place, while its files are there", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sent-")), store = join(dir, "store"), to = join(dir, "places"), said = [], read = (id) => JSON.parse(readFileSync(join(to, id, "place.json"), "utf8")).files;
  mkdirSync(store);
  const server = pretendR2(store); await new Promise((go) => server.listen(0, "127.0.0.1", go));
  const url = `http://127.0.0.1:${server.address().port}`, env = { MAPS_URL: url, MAPS_ONLY: "1", R2_ENDPOINT: `${url}/bucket`, R2_ACCESS_KEY_ID: "k", R2_SECRET_ACCESS_KEY: "s" }, keeper = keeperOf(env);
  const make = (id, files) => { mkdirSync(join(to, id), { recursive: true }); for (const [f, text] of Object.entries(files)) writeFileSync(join(to, id, f), text); };
  try {
    make("aa/one", { "place.json": "{}", "scene.json": "[1]" }); make("aa/two", { "place.json": "{}", "scene.json": "[2]" });
    await sendMaps(to, ["aa/one", "aa/two"], env, (s) => said.push(s), { tell: (id, at) => keeper.noteSent(id, `finger of ${id}`, at) });
    const at = await keeper.sentTo("aa/one", "finger of aa/one");
    assert.equal(`${url}/${at}`, read("aa/one"));
    assert.equal(await keeper.sentTo("aa/one", "another"), null);
    assert.equal(await keeper.sentTo("aa/none", "any"), null);
    assert.equal(await keeperOf({ ...env, FRESH: "1" }).sentTo("aa/one", "finger of aa/one"), null);
    for (const wrong of [`aa/two/${at.split("/")[2]}`, "aa/one/../two/0123456789abcdef", "aa/one/", `${at}/x`, 7, undefined]) {
      await keeper.noteSent("aa/one", "finger of aa/one", wrong);
      assert.equal(await keeper.sentTo("aa/one", "finger of aa/one"), null, String(wrong));
    }
    await keeper.noteSent("aa/one", "finger of aa/one", at);
    // The next version has only the small files of the place that didn't change.
    make("aa/one", { "place.json": "{}" }); make("aa/two", { "place.json": "{}", "scene.json": "[2, 2]" });
    const told = []; await sendMaps(to, ["aa/one", "aa/two"], env, (s) => said.push(s), { known: new Map([["aa/one", at]]), tell: async (id) => { told.push(id); } });
    assert.equal(read("aa/one"), `${url}/${at}`);
    assert.deepEqual(told, ["aa/two"]);
    assert.match(said.at(-1), /^2 places use R2, 1 of them/);
    rmSync(join(store, at, "done"));
    assert.equal(await keeper.sentTo("aa/one", "finger of aa/one"), null);
  } finally { server.close(); server.closeAllConnections(); rmSync(dir, { recursive: true }); }
});
