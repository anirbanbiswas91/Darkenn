import { DIFFICULTY_CONFIG, GRID_SIZE_OPTIONS, GENERATOR_VERSION } from "./config.js";
import { formatTimeMs } from "./timer.js";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function getDifficultyLabel(difficulty) {
  return `${difficulty.slice(0, 1).toUpperCase()}${difficulty.slice(1)}`;
}

function createUrl(origin, pathname) {
  return new URL(pathname, origin);
}

function isValidDailyBracket(gridSize, difficulty) {
  return gridSize >= 5 || (gridSize === 4 && difficulty !== "easy");
}

export function isValidPuzzleKey(value) {
  if (!DATE_PATTERN.test(String(value))) return false;
  const [year, month, day] = String(value).split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function buildCasualSharePayload({
  origin,
  pathname,
  gridSize,
  difficulty,
}) {
  const url = createUrl(origin, pathname);
  url.searchParams.set("grid", String(gridSize));
  url.searchParams.set("difficulty", difficulty);

  return {
    title: "Darkenn",
    text: `Can you solve a ${gridSize}×${gridSize} ${difficulty} Darkenn puzzle? Turn every light off.`,
    url: url.toString(),
    clipboardText: url.toString(),
  };
}

export function buildDailySharePayload({
  origin,
  pathname,
  puzzleKey,
  gridSize,
  difficulty,
  moves,
  timeMs,
}) {
  const url = createUrl(origin, pathname);
  url.searchParams.set("mode", "daily");
  url.searchParams.set("date", puzzleKey);
  url.searchParams.set("grid", String(gridSize));
  url.searchParams.set("difficulty", difficulty);

  const gridLabel = `${gridSize}×${gridSize}`;
  const difficultyLabel = getDifficultyLabel(difficulty);
  const text = [
    `Darkenn Daily ${puzzleKey}`,
    `${gridLabel} ${difficultyLabel}`,
    `${moves} moves · ${formatTimeMs(timeMs)}`,
    "Can you darken the same puzzle?",
  ].join("\n");

  return {
    title: "Darkenn Daily",
    text,
    url: url.toString(),
    clipboardText: `${text}\n${url.toString()}`,
  };
}

export function resolveDailyGeneratorVersion({
  puzzleKey: _puzzleKey,
  gridSize: _gridSize,
  difficulty: _difficulty,
} = {}) {
  return GENERATOR_VERSION;
}

export function parseDailyDeepLink(search, {
  todayKey,
  generatorVersion = GENERATOR_VERSION,
} = {}) {
  const params = new URLSearchParams(search);
  if (params.get("mode") !== "daily") return { ok: false, reason: "not-daily" };

  const puzzleKey = params.get("date");
  const gridSize = Number(params.get("grid"));
  const difficulty = params.get("difficulty");
  const version = params.get("generator");

  if (!isValidPuzzleKey(puzzleKey)) return { ok: false, reason: "invalid-date" };
  if (!GRID_SIZE_OPTIONS.includes(gridSize)) return { ok: false, reason: "invalid-grid" };
  if (!difficulty || !Object.hasOwn(DIFFICULTY_CONFIG, difficulty)) {
    return { ok: false, reason: "invalid-difficulty" };
  }
  if (!isValidDailyBracket(gridSize, difficulty)) {
    return { ok: false, reason: "invalid-daily-bracket" };
  }
  if (todayKey && puzzleKey > todayKey) {
    return { ok: false, reason: "future-date" };
  }

  const resolvedGeneratorVersion = resolveDailyGeneratorVersion({
    puzzleKey,
    gridSize,
    difficulty,
  });
  if (version !== null && version !== resolvedGeneratorVersion) {
    return { ok: false, reason: "unsupported-version" };
  }
  if (resolvedGeneratorVersion !== generatorVersion) {
    return { ok: false, reason: "unsupported-version" };
  }

  return {
    ok: true,
    value: {
      mode: "daily",
      puzzleKey,
      gridSize,
      difficulty,
      generatorVersion: resolvedGeneratorVersion,
      historical: Boolean(todayKey && puzzleKey < todayKey),
    },
  };
}

export function parseCasualSetupParams(search) {
  const params = new URLSearchParams(search);
  const gridSize = Number(params.get("grid"));
  const difficulty = params.get("difficulty");
  return {
    hasParams: params.has("grid") || params.has("difficulty"),
    gridSize: GRID_SIZE_OPTIONS.includes(gridSize) ? gridSize : null,
    difficulty: difficulty && Object.hasOwn(DIFFICULTY_CONFIG, difficulty)
      ? difficulty
      : null,
  };
}

export const __shareTest = {
  isValidPuzzleKey,
  parseDailyDeepLink,
  parseCasualSetupParams,
  resolveDailyGeneratorVersion,
};
