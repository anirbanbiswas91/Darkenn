import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const ASSETS_IGNORE = fs.readFileSync(".assetsignore", "utf8");

function getPublishedBrowserJs() {
  return [...ASSETS_IGNORE.matchAll(/^!\/(src\/[^\s]+\.js)$/gm)]
    .map((match) => match[1])
    .filter((file) => file !== "src/scoreSubmission.js" && file !== "src/supabase.js");
}

function getEntryToken() {
  const indexHtml = fs.readFileSync("index.html", "utf8");
  const cssMatch = indexHtml.match(/href="styles\.css\?v=([^"]+)"/);
  const jsMatch = indexHtml.match(/src="src\/main\.js\?v=([^"]+)"/);
  assert.ok(cssMatch, "index.html must version styles.css with ?v=");
  assert.ok(jsMatch, "index.html must version src/main.js with ?v=");
  assert.equal(cssMatch[1], jsMatch[1], "index.html styles.css and main.js must share one ?v= token");
  return jsMatch[1];
}

test("HTML entrypoints and all published browser modules share one ?v= cache-bust token", () => {
  const token = getEntryToken();

  const indexHtml = fs.readFileSync("index.html", "utf8");
  for (const match of indexHtml.matchAll(/(?:href|src)="(src\/[^"?]+\.js)(\?v=([^"]+))?"/g)) {
    assert.equal(match[3], token, `index.html asset ${match[1]} must use ?v=${token}`);
  }

  const leaderboardHtml = fs.readFileSync("leaderboard.html", "utf8");
  assert.match(leaderboardHtml, new RegExp(`href="styles\\.css\\?v=${token}"`));
  assert.match(leaderboardHtml, new RegExp(`src="src/leaderboardPage\\.js\\?v=${token}"`));

  const callbackHtml = fs.readFileSync("auth-callback.html", "utf8");
  assert.match(callbackHtml, new RegExp(`src="src/authCallback\\.js\\?v=${token}"`));

  for (const file of getPublishedBrowserJs()) {
    const content = fs.readFileSync(file, "utf8");
    for (const match of content.matchAll(/(?:import|export)\b[^"']*from\s+["'](\.\/[^"'\s?]+\.js)(?:\?v=([^"']+))?["']/g)) {
      assert.equal(
        match[2],
        token,
        `${file} must import ${match[1]} with ?v=${token} (found ${match[2] ?? "none"})`,
      );
    }
  }
});

test("Cloudflare _headers policy and slim asset invariants are intact", () => {
  assert.ok(fs.existsSync("_headers"), "_headers file must exist at repo root");
  assert.match(ASSETS_IGNORE, /^!\/_headers$/m, ".assetsignore must allow _headers");

  const headersText = fs.readFileSync("_headers", "utf8");
  assert.match(headersText, /Cache-Control:\s*public,\s*max-age=0,\s*must-revalidate/);
  assert.match(headersText, /Cache-Control:\s*public,\s*max-age=31536000,\s*immutable/);

  assert.equal(fs.existsSync("assets/theme-zen/art/sound-icon.png"), false, "sound-icon.png must stay removed");
  assert.equal(fs.existsSync("assets/theme-zen/art/mist-bottom-left-o.webp"), false, "mist-bottom-left-o.webp must stay removed");
});
