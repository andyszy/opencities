// Makes the slim copy that Vercel builds the live site from: main, or release with --release, without its largest map files. GitHub keeps every file on main, so nothing changes for contributors.
//   node site/scripts/slim.mjs          says what it would do
//   node site/scripts/slim.mjs --go     moves the branch `slim`. Only the job in .github/workflows/slim.yml runs this
// It works from git's own lists and never downloads a map. `bring.mjs` gets a large file from GitHub when a place has to be made again.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { LIST } from "./bring.mjs";
import { joined } from "./joined.mjs";

/** The kinds of files that are most of the download: 70% of it on December 28, 2026. */
const BIG = /^(places|examples)\/.+\/(scene\.json|trees\.bin|(near|mid|far|beyond)(-small)?\.webp)$/;
export const isBig = (path) => BIG.test(path);

/** A newer failed check holds publishing until a later version passes. */
export function releaseReady({ from, tip, list, whole }, expected) {
  const latest = list.find((r) => r.passed || r.failed);
  return from === expected && !latest?.failed && (whole || !!latest || tip === from);
}

/** A release can be published only when it is on main and no older than the version already on slim. */
export function forward(cwd, from, parent) {
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  const ancestor = (a, b) => {
    const r = spawnSync("git", ["merge-base", "--is-ancestor", a, b], { cwd, encoding: "utf8" });
    if (r.error || (r.status !== 0 && r.status !== 1)) throw new Error(r.error?.message || r.stderr || "Cannot compare versions");
    return r.status === 0;
  };
  if (!parent) throw new Error("Cannot verify the live version: slim is missing");
  const previous = JSON.parse(git("show", `${parent}:${LIST}`)).commit;
  if (typeof previous !== "string" || !/^[0-9a-f]{40,64}$/.test(previous)) throw new Error("Cannot verify the live version in slim.json");
  if (!ancestor(from, "refs/remotes/origin/main")) throw new Error("Release is not on main");
  return ancestor(previous, from);
}

/** A new commit after `parent` that holds `sha` without its large files. `slim.json` says which ones are missing and what is in them. Null when `parent` is made from `sha` already. */
export function slim(cwd, sha, parent) {
  const git = (args, more = {}) => execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["pipe", "pipe", "inherit"], ...more }).trim();
  const [full, at] = git(["log", "-1", "--format=%H %cI", sha]).split(" ");
  if (parent && JSON.parse(git(["show", `${parent}:${LIST}`])).commit === full) return null;
  const files = Object.fromEntries(git(["ls-tree", "-r", "-z", full]).split("\0").filter(Boolean).map((line) => { const [about, path] = line.split("\t"); return [path, about.split(" ")[2]]; }).filter(([path]) => isBig(path)));
  const dir = mkdtempSync(join(tmpdir(), "slim-")), env = { ...process.env, GIT_INDEX_FILE: join(dir, "index") };
  try {
    const list = git(["hash-object", "-w", "--stdin"], { input: `${JSON.stringify({ commit: full, joined: joined(cwd, full), files })}\n` });
    git(["read-tree", full], { env });
    git(["update-index", "-z", "--force-remove", "--stdin"], { env, input: Object.keys(files).map((f) => `${f}\0`).join("") });
    git(["update-index", "--add", "--cacheinfo", `100644,${list},${LIST}`], { env });
    // The maps' contents aren't on this computer, and don't have to be.
    const tree = git(["write-tree", "--missing-ok"], { env });
    return git(["-c", "user.name=github-actions[bot]", "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com", "commit-tree", tree, ...(parent ? ["-p", parent] : []), "-m", `${full.slice(0, 9)} without its largest map files`, "-m", `Made by site/scripts/slim.mjs from ${full}. Change main instead.`], { env: { ...env, GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at } });
  } finally { rmSync(dir, { recursive: true }); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cwd = process.cwd(), go = process.argv.includes("--go"), release = process.argv.includes("--release"), git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  git("fetch", "-q", "--no-tags", "--prune", "origin", "+refs/heads/main:refs/remotes/origin/main", "+refs/heads/slim*:refs/remotes/origin/slim*", ...(release ? ["+refs/heads/release:refs/remotes/origin/release"] : []));
  const from = git("rev-parse", `refs/remotes/origin/${release ? "release" : "main"}`), parent = git("for-each-ref", "--format=%(objectname)", "refs/remotes/origin/slim") || null;
  if (release && !forward(cwd, from, parent)) console.log("`release` has not caught up with `slim`; the live site stays where it is.");
  else {
    const same = release && JSON.parse(git("show", `${parent}:${LIST}`)).commit === from;
    let ready = true;
    if (release && !same) {
      const { api, look, still } = await import("./release.mjs");
      const state = await look(cwd), runs = await api(`actions/workflows/check.yml/runs?branch=main&event=push&head_sha=${from}&per_page=100`);
      ready = releaseReady(state, from) && !!runs.workflow_runs[0] && still(runs.workflow_runs[0], from) && forward(cwd, from, parent);
    }
    if (!ready) console.log("The checks or release changed; the live site stays where it is.");
    else {
      const made = slim(cwd, from, parent);
      if (!made) console.log(`\`slim\` already has ${from.slice(0, 9)}.`);
      else {
        // Without force, so git itself refuses to go sideways.
        if (go) git("push", "-q", "origin", `${made}:refs/heads/slim`);
        console.log(`${go ? "Moved" : "Would move"} \`slim\` to ${from.slice(0, 9)}, as ${made.slice(0, 9)}.`);
      }
    }
  }
}
