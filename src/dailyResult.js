// Daily Challenge completion payload + local result persistence (Sprint 4).
// Pure payload assembly plus optional localStorage; no gameplay or DOM logic.
// Self-contained — generatorVersion is injected so this module stays config-free.

const DAILY_RESULT_PREFIX = "darkenn:daily:v1";

// Assembles the full completion payload from current state. Pure: no side effects.
// This is the structure a future server/leaderboard will consume for validation.
export function buildDailyCompletion(state, generatorVersion) {
  return {
    mode: "daily",
    generatorVersion,
    puzzleKey: state.puzzleKey,
    gridSize: state.gridSize,
    difficulty: state.difficulty,
    moves: state.moves,
    timeMs: Math.round(state.timerMs),
    usedHint: state.usedHint,
    usedSolver: state.usedSolver,
    moveSequence: [...state.moveSequence],
    completedAt: state.runEndedAt ?? Date.now(),
  };
}

function dailyResultKey(puzzleKey, gridSize, difficulty) {
  return `${DAILY_RESULT_PREFIX}:${puzzleKey}:${gridSize}:${difficulty}`;
}

function getLocalStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

// Returns the stored daily record for a setup, or null on miss/failure.
export function loadDailyResult(puzzleKey, gridSize, difficulty) {
  const storage = getLocalStorage();

  if (!storage) return null;

  try {
    const raw = storage.getItem(dailyResultKey(puzzleKey, gridSize, difficulty));
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

// Persists a completion. Multiple attempts are allowed (roadmap Option B); only
// clean runs update the stored "best", ranked by fewest moves then fastest time.
// Returns the updated record so callers avoid a second read. Never throws.
export function saveDailyResult(completion) {
  const storage = getLocalStorage();

  if (!storage) return null;

  const key = dailyResultKey(completion.puzzleKey, completion.gridSize, completion.difficulty);

  try {
    const record = loadDailyResult(
      completion.puzzleKey,
      completion.gridSize,
      completion.difficulty,
    ) ?? {
      completed: false,
      bestMoves: null,
      bestTimeMs: null,
      completedAt: null,
      attempts: 0,
    };

    record.completed = true;
    record.attempts = (record.attempts ?? 0) + 1;

    const isClean = !completion.usedHint && !completion.usedSolver;
    if (isClean && isBetterRun(completion, record)) {
      record.bestMoves = completion.moves;
      record.bestTimeMs = completion.timeMs;
      record.completedAt = completion.completedAt;
    }

    storage.setItem(key, JSON.stringify(record));
    return record;
  } catch {
    // Persistence is optional; storage failures should never interrupt a game.
    return null;
  }
}

function isBetterRun(completion, record) {
  if (record.bestMoves === null || record.bestMoves === undefined) return true;
  if (completion.moves !== record.bestMoves) return completion.moves < record.bestMoves;
  return completion.timeMs < record.bestTimeMs;
}
