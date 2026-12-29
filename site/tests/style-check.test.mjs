import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { checkOtherStyles } from "../../packages/opencities/src/look.mjs";

test("a place leaving a shared style checks the unchanged place left on it", () => {
  const root = mkdtempSync(join(tmpdir(), "styles-")), a = join(root, "a"), b = join(root, "b");
  const put = (folder, style) => writeFileSync(join(folder, "place.json"), JSON.stringify({ id: folder === a ? "xx/a" : "xx/b", style }));
  try {
    mkdirSync(a); mkdirSync(b);
    put(a, "shared"); put(b, "shared");
    const check = () => checkOtherStyles([a, b], [a], new Set(["shared"]), ["city", "shared"]);
    assert.deepEqual(check(), []);
    put(a, "local");
    assert.match(check().join(), /xx\/b\/style\.json/);
    assert.deepEqual(checkOtherStyles([b], [a], new Set(["shared"]), ["shared"]).length, 1, "deleting a place also leaves one");
    assert.deepEqual(checkOtherStyles([a, b], [a], new Set(), ["shared"]), []);
    put(b, "city");
    assert.deepEqual(checkOtherStyles([a, b], [a], new Set(["city"]), ["city"]), []);
  } finally { rmSync(root, { recursive: true }); }
});
