import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const directory = new URL("../supabase/migrations/", import.meta.url);
const migrations = readdirSync(directory).filter((name) => name.endsWith(".sql")).sort();

// SHA-256 of the 13 migration bodies recorded by the production ledger on
// 2026-12-13. Ignore only CRLF differences and surrounding newlines.
const applied = new Map([
  ["20260611144926_create_players_profile.sql", "a754b6456ec64bd3cbb751c1a1ea3b35a1069204b51c209bbe7a90f2282faa78"],
  ["20260611173303_create_daily_competition_schema.sql", "eb07bcb5818adafb9a05e1501e1d536be78998b6d823f26c25ac372c852723f9"],
  ["20260612042109_add_daily_score_validation_helpers.sql", "c2c452af7cd6e13125b7e4f343c8ea53427becc113ad64c5b8cec221144fc8cf"],
  ["20260612223108_add_daily_v2_calibrated_generator.sql", "d511081a7035c93bbe16c6c56f22029a42b8a22aaf980bd21d995cdc5fdf3f5b"],
  ["20261213153243_harden_daily_release_schema.sql", "c2c010b02bf72bbef96850c22245eadcf173f52d546a21cef3df56b531958595"],
  ["20261213153305_add_ranked_daily.sql", "b3e216946730c7ef117f4080821addb6185cd31f87e945155a0b595fcc6a2819"],
  ["20261213153318_publish_ranked_daily_score.sql", "36d90db9646533e507b474f947eb982807745a3493f26c3e185483b9b93af70b"],
  ["20261213153408_add_ranked_daily_size_brackets.sql", "79ac843b3fc59c9b56443676a40107f575e22874fc6ca41ec6f0ee2d7a1901fc"],
  ["20261213153422_create_daily_launch_catalogue.sql", "1ff9265bd90f687df9217a842200a6b4771b3522419aaef19fec08d76f54541f"],
  ["20261213153441_process_daily_launch.sql", "ada00777207a48d1173481b62c24c4bf302628d37df10a49707fc59127c109db"],
  ["20261213153547_prepare_daily_launch_reset.sql", "e2c0d413fc86691d17af5505dbf9988453847d504fccc2be97ab39f26f9c12db"],
  ["20261213153601_import_daily_launch.sql", "11f825939c42351c134d05e88eeb6e23b3ec77fa15cac7a14dd48829cac3993b"],
  ["20261213153836_daily_launch_attempts_per_grid.sql", "eb30c917c16a603eb84e34fec18f5d30d6505e7eb76b75caa9d3fa0ec3aafedf"],
]);

test("migration history starts with the exact deployed June and December versions and SQL", () => {
  assert.deepEqual(migrations.slice(0, applied.size), [...applied.keys()]);
  for (const [file, expected] of applied) {
    const source = readFileSync(new URL(file, directory), "utf8")
      .replaceAll("\r", "").replace(/^\n+|\n+$/g, "");
    assert.equal(createHash("sha256").update(source).digest("hex"), expected, file);
  }
});

test("V3 migrations follow the June baseline and never invoke the reset at install time", () => {
  const versions = migrations.map((name) => name.split("_")[0]);
  assert.equal(new Set(versions).size, versions.length);
  for (const file of migrations) assert.match(file, /^\d{14}_[a-z0-9_]+\.sql$/);
  const launchFiles = migrations.slice(4);
  assert.equal(launchFiles[0], "20261213153243_harden_daily_release_schema.sql");
  for (const file of launchFiles) {
    const sql = readFileSync(new URL(file, directory), "utf8");
    assert.doesNotMatch(sql, /\b(?:select|perform|call)\s+private\.reset_daily_launch\s*\(/i, file);
    assert.doesNotMatch(sql, /\b(?:delete\s+from|truncate(?:\s+table)?|drop\s+table)\s+auth\./i, file);
  }
});
