const DAILY_DIFFICULTIES = new Set(["easy", "medium", "hard", "expert"]);
const PUZZLE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isValidMoveIndex(index, gridSize) {
  return (
    Number.isInteger(index) &&
    Number.isInteger(gridSize) &&
    gridSize > 0 &&
    index >= 0 &&
    index < gridSize * gridSize
  );
}

export function appendDailyMove(moveSequence, index, gridSize) {
  if (!Array.isArray(moveSequence) || !isValidMoveIndex(index, gridSize)) {
    return null;
  }

  return [...moveSequence, index];
}

// Builds the local completion record. It intentionally contains local gating
// fields that are useful to the client but will not cross the network boundary.
export function buildDailyCompletion(state, generatorVersion) {
  return {
    mode: "daily",
    status: state.dailyStatus,
    generatorVersion,
    puzzleKey: state.puzzleKey,
    gridSize: state.gridSize,
    difficulty: state.difficulty,
    moves: state.moves,
    timeMs: Math.round(state.timerMs),
    moveSequence: [...state.moveSequence],
    usedHint: Boolean(state.usedHint),
    usedSolver: Boolean(state.usedSolver),
    practiceOnly: Boolean(state.dailyPracticeOnly),
    leaderboardEligible: Boolean(state.leaderboardEligible),
    runStartedAt: state.runStartedAt,
    runEndedAt: state.runEndedAt,
    completedAt: state.runEndedAt,
  };
}

export function validateDailyCompletion(completion) {
  const errors = [];

  if (!completion || typeof completion !== "object" || Array.isArray(completion)) {
    return { valid: false, errors: ["completion must be an object"] };
  }

  if (completion.mode !== "daily") errors.push("mode must be daily");
  if (completion.status !== "solved") errors.push("status must be solved");
  if (!PUZZLE_KEY_PATTERN.test(completion.puzzleKey)) {
    errors.push("puzzleKey must be YYYY-MM-DD");
  }
  if (
    typeof completion.generatorVersion !== "string" ||
    completion.generatorVersion.length === 0
  ) {
    errors.push("generatorVersion is required");
  }
  if (
    !Number.isInteger(completion.gridSize) ||
    completion.gridSize < 4 ||
    completion.gridSize > 7
  ) {
    errors.push("gridSize must be an integer from 4 to 7");
  }
  if (!DAILY_DIFFICULTIES.has(completion.difficulty)) {
    errors.push("difficulty is invalid");
  }
  if (!Array.isArray(completion.moveSequence)) {
    errors.push("moveSequence must be an array");
  } else {
    completion.moveSequence.forEach((index) => {
      if (!isValidMoveIndex(index, completion.gridSize)) {
        errors.push("moveSequence contains an invalid index");
      }
    });
  }
  if (
    !Number.isInteger(completion.moves) ||
    completion.moves < 0 ||
    completion.moves !== completion.moveSequence?.length
  ) {
    errors.push("moves must equal moveSequence length");
  }
  if (!Number.isInteger(completion.timeMs) || completion.timeMs < 0) {
    errors.push("timeMs must be a non-negative integer");
  }
  if (
    !Number.isInteger(completion.runStartedAt) ||
    !Number.isInteger(completion.runEndedAt) ||
    completion.runEndedAt < completion.runStartedAt
  ) {
    errors.push("run audit timestamps are invalid");
  }
  if (completion.completedAt !== completion.runEndedAt) {
    errors.push("completedAt must equal runEndedAt");
  }
  if (
    completion.leaderboardEligible &&
    (completion.practiceOnly || completion.usedHint || completion.usedSolver)
  ) {
    errors.push("assisted or practice runs cannot be leaderboard eligible");
  }

  return {
    valid: errors.length === 0,
    errors: [...new Set(errors)],
  };
}

// Returns the exact untrusted DTO that a future Edge Function may validate.
// Client score, rank, solved state, minimum moves, and eligibility are excluded.
export function createDailySubmissionCandidate(completion, attemptId) {
  const validation = validateDailyCompletion(completion);
  const errors = [...validation.errors];

  if (!completion?.leaderboardEligible || completion?.practiceOnly) {
    errors.push("run is not an official submission candidate");
  }
  if (typeof attemptId !== "string" || attemptId.trim().length === 0) {
    errors.push("server-issued attemptId is required");
  }

  if (errors.length > 0) {
    return {
      ready: false,
      errors: [...new Set(errors)],
      dto: null,
    };
  }

  return {
    ready: true,
    errors: [],
    dto: {
      mode: "daily",
      puzzle_key: completion.puzzleKey,
      generator_version: completion.generatorVersion,
      grid_size: completion.gridSize,
      difficulty: completion.difficulty,
      move_sequence: [...completion.moveSequence],
      time_ms: completion.timeMs,
      attempt_id: attemptId.trim(),
    },
  };
}
