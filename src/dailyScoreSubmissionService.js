const SUBMIT_DAILY_SCORE_FUNCTION = "submit-daily-score";

const DEFAULT_ERROR = "Daily score could not be submitted. Please try again.";

function toSafeErrorMessage(message) {
  if (typeof message !== "string" || message.trim().length === 0) {
    return DEFAULT_ERROR;
  }

  if (/Bearer|eyJ|access_token|refresh_token|apikey/i.test(message)) {
    return DEFAULT_ERROR;
  }

  return message;
}

function normalizeSubmissionResponse(data) {
  if (!data || data.ok !== true || data.accepted !== true || !data.result) {
    return {
      ok: false,
      status: "rejected",
      error: data?.error ?? DEFAULT_ERROR,
      code: data?.code ?? "submission_rejected",
      result: null,
    };
  }

  return {
    ok: true,
    status: data.idempotent ? "already-accepted" : "accepted",
    error: null,
    code: null,
    result: {
      nickname: data.result.nickname ?? null,
      mode: data.result.mode,
      puzzleKey: data.result.puzzle_key,
      gridSize: data.result.grid_size,
      difficulty: data.result.difficulty,
      generatorVersion: data.result.generator_version,
      moves: data.result.moves,
      minMoves: data.result.min_moves,
      timeMs: data.result.time_ms,
      score: data.result.score,
      puzzleHash: data.result.puzzle_hash,
      validationVersion: data.result.validation_version,
      createdAt: data.result.created_at,
      rankPosition: data.result.rank_position ?? null,
    },
  };
}

export function createDailyScoreSubmissionService({
  getClient,
  functionName = SUBMIT_DAILY_SCORE_FUNCTION,
} = {}) {
  async function submitDailyScore(dto) {
    const client = getClient?.();
    if (!client?.functions?.invoke) {
      return {
        ok: false,
        status: "retryable-error",
        error: "Daily score submission is not ready yet.",
        code: "client_unavailable",
        result: null,
      };
    }

    const { data, error } = await client.functions.invoke(functionName, {
      body: {
        mode: dto.mode,
        puzzle_key: dto.puzzle_key,
        generator_version: dto.generator_version,
        grid_size: dto.grid_size,
        difficulty: dto.difficulty,
        move_sequence: [...dto.move_sequence],
        time_ms: dto.time_ms,
        attempt_id: dto.attempt_id,
      },
    });

    if (error) {
      return {
        ok: false,
        status: "retryable-error",
        error: toSafeErrorMessage(error.message),
        code: "function_error",
        result: null,
      };
    }

    return normalizeSubmissionResponse(data);
  }

  return {
    submitDailyScore,
  };
}

export const __dailyScoreSubmissionServiceTest = {
  normalizeSubmissionResponse,
  toSafeErrorMessage,
};
