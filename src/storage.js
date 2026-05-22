export const STORAGE_KEYS = {
  bestMoves: "darkenn_best_moves",
  bestTimes: "darkenn_best_times",
  totalSolved: "darkenn_total_solved",
};

// Owns personal-only Darkenn persistence. No gameplay or DOM logic belongs here.

export function loadLocalStats() {
  const storage = getLocalStorage();

  if (!storage) return createDefaultStats();

  try {
    const bestMoves = readJsonValue(storage, STORAGE_KEYS.bestMoves, {});
    const bestTimes = readJsonValue(storage, STORAGE_KEYS.bestTimes, {});
    const totalSolved = readJsonValue(storage, STORAGE_KEYS.totalSolved, 0);

    return normalizeStats({ bestMoves, bestTimes, totalSolved });
  } catch {
    return createDefaultStats();
  }
}

export function saveLocalStats(stats) {
  const storage = getLocalStorage();

  if (!storage) return;

  try {
    const normalizedStats = normalizeStats(stats);

    storage.setItem(STORAGE_KEYS.bestMoves, JSON.stringify(normalizedStats.bestMoves));
    storage.setItem(STORAGE_KEYS.bestTimes, JSON.stringify(normalizedStats.bestTimes));
    storage.setItem(STORAGE_KEYS.totalSolved, JSON.stringify(normalizedStats.totalSolved));
  } catch {
    // Persistence is optional; storage failures should never interrupt a game.
  }
}

export function getStatsKey(gridSize, difficulty) {
  return `${gridSize}-${difficulty}`;
}

export function updateStatsAfterSolve(stats, result) {
  const currentStats = normalizeStats(stats);
  const nextStats = {
    bestMoves: { ...currentStats.bestMoves },
    bestTimes: { ...currentStats.bestTimes },
    totalSolved: currentStats.totalSolved + 1,
  };

  if (result.usedHint) return nextStats;

  const statsKey = getStatsKey(result.gridSize, result.difficulty);
  const moves = toNonNegativeInteger(result.moves);
  const timeSeconds = toNonNegativeInteger(result.timeSeconds);
  const currentBestMoves = nextStats.bestMoves[statsKey];
  const currentBestTime = nextStats.bestTimes[statsKey];

  if (moves !== null && (currentBestMoves === undefined || moves < currentBestMoves)) {
    nextStats.bestMoves[statsKey] = moves;
  }

  if (timeSeconds !== null && (currentBestTime === undefined || timeSeconds < currentBestTime)) {
    nextStats.bestTimes[statsKey] = timeSeconds;
  }

  return nextStats;
}

export function resetLocalStats() {
  const storage = getLocalStorage();

  if (!storage) return createDefaultStats();

  try {
    Object.values(STORAGE_KEYS).forEach((key) => storage.removeItem(key));
  } catch {
    // Ignore storage failures and return a clean in-memory fallback.
  }

  return createDefaultStats();
}

function createDefaultStats() {
  return {
    bestMoves: {},
    bestTimes: {},
    totalSolved: 0,
  };
}

function getLocalStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function readJsonValue(storage, key, fallbackValue) {
  const storedValue = storage.getItem(key);

  if (storedValue === null) return fallbackValue;

  return JSON.parse(storedValue);
}

function normalizeStats(stats) {
  return {
    bestMoves: normalizeNumberMap(stats?.bestMoves),
    bestTimes: normalizeNumberMap(stats?.bestTimes),
    totalSolved: toNonNegativeInteger(stats?.totalSolved) ?? 0,
  };
}

function normalizeNumberMap(value) {
  if (!isPlainObject(value)) return {};

  return Object.fromEntries(
    Object.entries(value)
      .map(([key, mapValue]) => [key, toNonNegativeInteger(mapValue)])
      .filter(([, mapValue]) => mapValue !== null),
  );
}

function toNonNegativeInteger(value) {
  const numberValue = Number(value);

  if (!Number.isFinite(numberValue) || numberValue < 0) return null;

  return Math.floor(numberValue);
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
