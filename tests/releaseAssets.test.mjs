import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path/posix";
import test from "node:test";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("Cloudflare publishes only the three pages, _headers, and their browser dependencies", () => {
  const files = new Set(["index.html", "leaderboard.html", "auth-callback.html", "_headers"]);
  // Set iteration visits newly discovered modules, including re-exports.
  for (const path of files) {
    if (!/\.(html|js|css)$/.test(path)) continue;
    const source = read(path);
    const refs = path.endsWith(".html")
      ? /(?:href|src|content)=["']([^"']+)["']/g
      : path.endsWith(".css")
        ? /url\(["']?([^"')]+)["']?\)/g
        : /(?:from\s+|import\s*\(?\s*|src:\s*)["']([^"']+)["']/g;
    for (const [, ref] of source.matchAll(refs)) {
      const local = ref.replace(/^https:\/\/darkenn\.com\//, "/").split(/[?#]/)[0];
      if (/^\w+:/.test(local) || !/\.(html|css|js|mp3|png|webp|ico|svg)$/.test(local)) continue;
      files.add(local.startsWith("/") ? local.slice(1) : join(dirname(path), local));
    }
  }

  const expected = new Set();
  for (const path of files) {
    assert.ok(readFileSync(new URL("../" + path, import.meta.url)).length, path);
    expected.add("!/" + path);
    for (let dir = dirname(path); dir !== "."; dir = dirname(dir)) {
      expected.add("!/" + dir + "/");
    }
  }
  const rules = read(".assetsignore").split(/\r?\n/).filter((line) => line && !line.startsWith("#"));
  assert.equal(rules.shift(), "*");
  assert.deepEqual(rules.sort(), [...expected].sort());
});
