import { HALF_LIGHT, rankedGridSizes } from "./rankedDaily.js?v=launch-r3";
import { computeRankedScore } from "./rankedScore.js?v=launch-r3";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

// Each ruleset's sample results represent clears of the same board.
const BRACKETS = {
  "full-light": {
    gridSize: 4,
    runs: [
      ["MossLumen", 0, 34],
      ["PixelFern", 0, 51],
      ["LanternMoth", 2, 43],
      ["StillRiver", 2, 43],
      ["DuskCircuit", 2, 77],
      ["GlowTrail", 4, 64],
      ["MarbleSky", 4, 111],
      ["AmberSteps", 6, 104],
      ["OakSignal", 8, 143],
      ["NightQuill", 10, 196],
    ],
  },
  "half-light": {
    gridSize: 4,
    par: 4,
    runs: [
      ["FoldFox", 0, 28],
      ["QuietOrbit", 0, 43],
      ["CinderKite", 2, 39],
      ["InkCedar", 2, 54],
      ["PaperComet", 2, 54],
      ["WillowArc", 4, 59],
      ["RippleInk", 4, 82],
      ["CopperFinch", 6, 96],
      ["LotusDrift", 8, 126],
      ["BlueCrease", 10, 169],
    ],
  },
};

const HALF_LIGHT_VARIANTS = {
  5: { par: 5, players: ["FogDancer", "HushPetal", "FoldWren", "SagePaper", "MicaLake", "EvenKnoll", "ClayMoon", "HazeDawn", "WarmFlint", "LeafGlass"] },
  6: { par: 5, players: ["AshTern", "DriftFawn", "SiltGrove", "ElmThread", "LightVale", "PeachSlate", "ReedBrook", "DewCipher", "MintCove", "HollowPine"] },
  7: { par: 6, players: ["ShaleWisp", "RainMarker", "GlassMoth", "CoveShade", "DuneFable", "CedarLoom", "SoftGale", "SilverReed", "PineTrace", "SnowTalon"] },
  8: { par: 7, players: ["CloudSeam", "SpruceInk", "WillowHaze", "CalmBeacon", "DustLyric", "ClearStone", "BirchGlow", "LilacVeil", "HoneyGlen", "OwlFold"] },
};

export function getDemoLeaderboard(location, { ruleset, date, gridSize, limit = 100 } = {}) {
  if (!LOOPBACK_HOSTS.has(location?.hostname) || new URLSearchParams(location.search).get("preview") === "off") {
    return null;
  }
  if (!Object.hasOwn(BRACKETS, ruleset)) return null;

  const bracket = BRACKETS[ruleset];
  const size = gridSize ?? bracket.gridSize;
  if (!rankedGridSizes(ruleset).includes(size)) return null;
  const variant = ruleset === HALF_LIGHT ? HALF_LIGHT_VARIANTS[size] : null;
  const par = ruleset === HALF_LIGHT ? variant?.par ?? bracket.par : [4, 8, 10, 12][size - 4];
  const runs = variant ? bracket.runs.map(([, extraTaps, time], index) =>
    [variant.players[index], extraTaps, time + 15 * (size - 4)]) : bracket.runs;
  const ordered = [...runs].sort(([name, extraTaps, time], [nextName, nextExtraTaps, nextTime]) =>
    extraTaps - nextExtraTaps || time - nextTime || name.localeCompare(nextName));
  const rowLimit = Number.isInteger(limit) ? Math.max(1, limit) : 100;
  return ordered.slice(0, rowLimit).map(([nickname, extraTaps, elapsedSeconds], index) => {
    const moves = par + extraTaps;
    const timeMs = elapsedSeconds * 1000;
    return {
      rankPosition: index + 1,
      nickname,
      ruleset,
      puzzleKey: date,
      gridSize: size,
      moves,
      par,
      elapsedSeconds,
      timeMs,
      score: computeRankedScore({ ruleset, size, par, moves, elapsedMs: timeMs }),
    };
  });
}
