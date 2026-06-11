const START_DAILY_ATTEMPT_FUNCTION = "start-daily-attempt";

const DEFAULT_ERROR = "Daily Challenge could not start. Please try again.";

function normalizeAttemptResponse(data) {
  if (!data || data.ok !== true) {
    return {
      ok: false,
      error: data?.error ?? DEFAULT_ERROR,
      code: data?.code ?? "attempt_unavailable",
    };
  }

  const official = data.official === true;
  const revealAllowed = data.reveal_allowed === true;
  const attemptId = official && typeof data.attempt_id === "string"
    ? data.attempt_id
    : null;

  if (!revealAllowed) {
    return {
      ok: false,
      error: data.error ?? DEFAULT_ERROR,
      code: data.code ?? "reveal_not_allowed",
    };
  }

  if (official && !attemptId) {
    return {
      ok: false,
      error: DEFAULT_ERROR,
      code: "missing_attempt_id",
    };
  }

  return {
    ok: true,
    attemptId,
    official,
    practiceOnly: !official || data.practice_only === true,
    status: data.attempt_status ?? null,
    previousStatus: data.previous_attempt_status ?? null,
    error: null,
  };
}

export function createDailyAttemptService({
  getClient,
  functionName = START_DAILY_ATTEMPT_FUNCTION,
} = {}) {
  async function startDailyAttempt({
    puzzleKey,
    gridSize,
    difficulty,
    generatorVersion,
  } = {}) {
    const client = getClient?.();
    if (!client?.functions?.invoke) {
      return {
        ok: false,
        error: "Daily Challenge sign-in is not ready yet.",
        code: "client_unavailable",
      };
    }

    const { data, error } = await client.functions.invoke(functionName, {
      body: {
        puzzle_key: puzzleKey,
        grid_size: gridSize,
        difficulty,
        generator_version: generatorVersion,
      },
    });

    if (error) {
      return {
        ok: false,
        error: error.message || DEFAULT_ERROR,
        code: "function_error",
      };
    }

    return normalizeAttemptResponse(data);
  }

  return {
    startDailyAttempt,
  };
}

export const __dailyAttemptServiceTest = {
  normalizeAttemptResponse,
};
