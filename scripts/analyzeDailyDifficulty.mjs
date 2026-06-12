import { DIFFICULTY_CONFIG } from "../src/config.js";
import { generateDailyPuzzle, DAILY_GENERATOR_VERSION } from "../src/dailyPuzzleGenerator.js";

const difficulties = ["easy", "medium", "hard", "expert"];
const start = Date.UTC(2026, 0, 1);
const sampleDays = 90;

function percentile(values, ratio) {
  if (values.length === 0) return "-";
  return values[Math.floor((values.length - 1) * ratio)];
}

function average(values) {
  if (values.length === 0) return 0;
  return values.reduce((total, value) => total + value, 0) / values.length;
}

function formatNumber(value) {
  return Number.isFinite(value) ? value.toFixed(1) : "-";
}

for (const gridSize of [4, 5, 6, 7]) {
  for (const difficulty of difficulties) {
    if (gridSize === 4 && difficulty === "easy") continue;

    const minMovesValues = [];
    const attempts = [];
    let fallbackCount = 0;

    for (let day = 0; day < sampleDays; day += 1) {
      const puzzleKey = new Date(start + day * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);
      const puzzle = generateDailyPuzzle(
        puzzleKey,
        gridSize,
        difficulty,
        DIFFICULTY_CONFIG,
        DAILY_GENERATOR_VERSION,
      );

      minMovesValues.push(puzzle.minMoves);
      attempts.push(puzzle.calibrationAttempt);
      if (!puzzle.calibrationMatched) fallbackCount += 1;
    }

    minMovesValues.sort((first, second) => first - second);
    attempts.sort((first, second) => first - second);

    console.log([
      `${gridSize}x${gridSize}`,
      difficulty.padEnd(6, " "),
      `min=${minMovesValues[0]}`,
      `p25=${percentile(minMovesValues, 0.25)}`,
      `p50=${percentile(minMovesValues, 0.5)}`,
      `p75=${percentile(minMovesValues, 0.75)}`,
      `max=${minMovesValues.at(-1)}`,
      `avg=${formatNumber(average(minMovesValues))}`,
      `fallbacks=${fallbackCount}`,
      `attempt_p50=${percentile(attempts, 0.5)}`,
      `attempt_p90=${percentile(attempts, 0.9)}`,
      `attempt_max=${attempts.at(-1)}`,
    ].join(" | "));
  }
}
