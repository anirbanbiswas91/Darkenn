import { computeRankedScore } from "./rankedScore.js?v=polish-feedback-r1";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

// Sample solves spanning every scheduled grid for each style, ranked by score.
const BRACKETS = {
  "full-light": [
    ["MossLumen", 7, 12, 0, 54],
    ["PixelFern", 7, 12, 2, 71],
    ["LanternMoth", 6, 10, 0, 39],
    ["StillRiver", 6, 10, 2, 58],
    ["DuskCircuit", 5, 8, 0, 29],
    ["GlowTrail", 5, 8, 1, 46],
    ["MarbleSky", 5, 8, 3, 84],
    ["AmberSteps", 4, 4, 0, 22],
    ["OakSignal", 4, 4, 1, 41],
    ["NightQuill", 4, 4, 2, 65],
  ],
  "half-light": [
    ["CloudSeam", 8, 7, 0, 48],
    ["ShaleWisp", 7, 6, 0, 36],
    ["SpruceInk", 8, 7, 2, 79],
    ["AshTern", 6, 5, 0, 28],
    ["FogDancer", 5, 5, 0, 24],
    ["RainMarker", 7, 6, 2, 68],
    ["DriftFawn", 6, 5, 2, 59],
    ["FoldFox", 4, 4, 0, 21],
    ["HushPetal", 5, 5, 2, 62],
    ["QuietOrbit", 4, 4, 1, 38],
  ],
};

export function getDemoLeaderboard(location, { ruleset, limit = 100 } = {}) {
  if (!LOOPBACK_HOSTS.has(location?.hostname) || new URLSearchParams(location.search).get("preview") === "off") {
    return null;
  }
  if (!Object.hasOwn(BRACKETS, ruleset)) return null;

  const entries = BRACKETS[ruleset].map(([nickname, gridSize, par, extraTaps, elapsedSeconds]) => {
    const moves = par + extraTaps;
    const timeMs = elapsedSeconds * 1000;
    return {
      nickname,
      ruleset,
      gridSize,
      moves,
      par,
      elapsedSeconds,
      timeMs,
      score: computeRankedScore({ ruleset, size: gridSize, par, moves, elapsedMs: timeMs }),
    };
  });

  entries.sort((left, right) =>
    right.score - left.score ||
    left.timeMs - right.timeMs ||
    left.moves - right.moves ||
    left.nickname.localeCompare(right.nickname));

  const rowLimit = Number.isInteger(limit) ? Math.max(1, limit) : 100;
  return entries.slice(0, rowLimit).map((entry, index) => ({
    rankPosition: index + 1,
    ...entry,
  }));
}
