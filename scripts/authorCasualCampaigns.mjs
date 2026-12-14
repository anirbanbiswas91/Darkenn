import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { actionGroups, buildFoldAuthoringRules, canonicalBoard, distances4, sampleFoldRoute } from "./authorFoldExpansion.mjs";
import { PUZZLES } from "../src/foldGame.js";
import { applySolution, getMinimumMoveCount } from "../src/solver.js";
import { evaluateChaseResistance } from "../src/strategyResistance.js";

const OUTPUT = fileURLToPath(new URL("../src/campaignCatalogues.js", import.meta.url));
const HALF_TARGETS = { 5: [8, 9, 10, 11], 6: [11, 12, 13, 14], 7: [14, 15, 16, 17], 8: [20, 21, 22, 23] };
const FULL_TARGETS = {
  5: [5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
  6: [8, 10, 12, 14, 16, 18, 20, 22, 24, 26],
  7: [11, 13, 15, 17, 19, 21, 23, 25, 27, 29],
};

function makeRandom(seed) {
  return (limit) => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) % limit;
  };
}

function bits(mask, size) {
  return Array.from({ length: size * size }, (_, index) => Number((mask >> BigInt(index)) & 1n));
}

function keyFor(board, size) {
  const rows = Array.from({ length: size }, (_, row) => board.slice(row * size, (row + 1) * size).join(""));
  return `${size}:${canonicalBoard(rows.join("/"))}`;
}

function sampleIndices(length, count, random) {
  const indices = Array.from({ length }, (_, index) => index);
  for (let index = 0; index < count; index++) {
    const pick = index + random(length - index);
    [indices[index], indices[pick]] = [indices[pick], indices[index]];
  }
  return indices.slice(0, count);
}

function addStage(entries, seen, board, size, target, solution) {
  seen.add(keyFor(board, size));
  const entry = [size, target, board.join("")];
  if (solution) entry.push(solution.map(({ layout, index }) => [layout, index]));
  entries.push(entry);
}

function fullStages(seen, random) {
  const entries = [];
  for (const size of [3, 4]) {
    const distances = distances4(actionGroups(size).none);
    const pool = [];
    const unique = new Set(seen);
    for (let mask = 1; mask < 2 ** (size * size); mask++) {
      const par = distances[mask];
      if (par < 1) continue;
      const board = bits(BigInt(mask), size);
      const key = keyFor(board, size);
      if (unique.has(key)) continue;
      unique.add(key);
      if (size === 4 && par >= 3 && evaluateChaseResistance(board, size).eligible) {
        seen.add(key);
      } else {
        pool.push({ par, board, order: random(2 ** 32) });
      }
    }
    pool.sort((a, b) => a.par - b.par || a.order - b.order);
    assert.ok(pool.length >= 60);
    for (let index = 0; index < 60; index++) {
      const { par, board } = pool[Math.floor(index * (pool.length - 1) / 59)];
      addStage(entries, seen, board, size, par);
    }
  }

  for (const size of [5, 6, 7]) {
    for (const par of FULL_TARGETS[size]) {
      for (let found = 0, draws = 0; found < 6; draws++) {
        assert.ok(draws < 4096, `Full Light could not populate ${size}×${size} par ${par}.`);
        const board = applySolution(Array(size * size).fill(0), sampleIndices(size * size, par, random), size);
        if (seen.has(keyFor(board, size)) || getMinimumMoveCount(board, size) !== par) continue;
        addStage(entries, seen, board, size, par);
        found++;
      }
    }
  }
  return entries;
}

function halfSmallStages(entries, seen, random) {
  const rules = buildFoldAuthoringRules(4, 5);
  const flat = distances4(rules.groups.none);
  for (const [par, count] of [[5, 35], [6, 1]]) {
    const positions = [];
    for (let mask = 1; mask < rules.distances.length; mask++) {
      if (rules.distances[mask] === par && (flat[mask] === -1 || flat[mask] >= par + 2)) positions.push(mask);
    }
    const order = sampleIndices(positions.length, positions.length, random);
    let found = 0;
    for (const index of order) {
      let mask = positions[index];
      const board = bits(BigInt(mask), 4);
      if (seen.has(keyFor(board, 4))) continue;
      const first = rules.genuineDouble.find(({ mask: tap }) => rules.distances[mask ^ Number(tap)] === par - 1);
      if (!first) continue;
      const route = [first];
      mask ^= Number(first.mask);
      while (mask) {
        const move = rules.all.find(({ mask: tap }) => rules.distances[mask ^ Number(tap)] === rules.distances[mask] - 1);
        route.push(move);
        mask ^= Number(move.mask);
      }
      addStage(entries, seen, board, 4, par, route);
      if (++found === count) break;
    }
    assert.equal(found, count, `Half Light could not populate 4×4 par ${par}.`);
  }
}

function halfStages(seen, random) {
  const entries = [];
  halfSmallStages(entries, seen, random);
  const routes = [
    ["none", "vertical", "both"], ["none", "horizontal", "both"],
    ["vertical", "horizontal", "both"], ["none", "vertical", "horizontal", "both"],
  ];
  for (const size of [5, 6, 7, 8]) {
    const rules = buildFoldAuthoringRules(size, size - 1);
    HALF_TARGETS[size].forEach((target, band) => {
      for (let found = 0, draws = 0; found < 9; draws++) {
        assert.ok(draws < 4096, `Half Light could not populate ${size}×${size} target ${target}.`);
        const route = sampleFoldRoute(rules, routes[band], target, random);
        const mask = route.reduce((board, { mask: tap }) => board ^ tap, 0n);
        if (mask === 0n || rules.hasShortRoute(mask)) continue;
        const board = bits(mask, size);
        if (seen.has(keyFor(board, size))) continue;
        const flat = getMinimumMoveCount(board, size);
        if (flat !== null && flat < target + 2) continue;
        addStage(entries, seen, board, size, target, route);
        found++;
      }
    });
  }
  return entries;
}

export function generateCasualCampaigns() {
  const seen = new Set(PUZZLES.map(({ initialBoard, size }) => keyFor(initialBoard, size)));
  return {
    full: fullStages(seen, makeRandom(6635275)),
    half: halfStages(seen, makeRandom(5731943)),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { full, half } = generateCasualCampaigns();
  const source = [
    "// Generated by scripts/authorCasualCampaigns.mjs. Published stages are stable.",
    "export const FULL_LIGHT_STAGE_DATA = [", ...full.map((entry) => `  ${JSON.stringify(entry)},`), "];", "",
    "export const HALF_LIGHT_STAGE_ADDITIONS = [", ...half.map((entry) => `  ${JSON.stringify(entry)},`), "];", "",
  ].join("\n");
  if (process.argv.includes("--verify")) assert.equal(readFileSync(OUTPUT, "utf8").replaceAll("\r\n", "\n"), source);
  else if (process.argv.includes("--write")) writeFileSync(OUTPUT, source);
  else throw new Error("Use --verify or --write.");
  console.log(`Verified ${full.length} Full Light stages and ${half.length + PUZZLES.length} Half Light stages.`);
}
