const DAILY_LEADERBOARD_VIEW = "daily_leaderboard";
const ALLOWED_DIFFICULTIES = new Set(["easy", "medium", "hard", "expert"]);
const PUZZLE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_LIMIT = 50;

const PUBLIC_LEADERBOARD_COLUMNS = [
  "rank_position",
  "nickname",
  "moves",
  "time_ms",
  "score",
  "created_at",
  "mode",
  "puzzle_key",
  "grid_size",
  "difficulty",
  "generator_version",
].join(",");

function normalizeFilters(filters = {}) {
  const puzzleKey = String(filters.puzzleKey ?? "").trim();
  const gridSize = Number(filters.gridSize);
  const difficulty = String(filters.difficulty ?? "").trim();
  const generatorVersion = String(filters.generatorVersion ?? "").trim();
  const limit = Number.isInteger(filters.limit)
    ? Math.min(Math.max(filters.limit, 1), 100)
    : DEFAULT_LIMIT;

  if (!PUZZLE_KEY_PATTERN.test(puzzleKey)) {
    return { ok: false, error: "Choose a valid Daily date." };
  }
  if (!Number.isInteger(gridSize) || gridSize < 4 || gridSize > 7) {
    return { ok: false, error: "Daily rankings start at 4x4 Medium." };
  }
  if (!ALLOWED_DIFFICULTIES.has(difficulty)) {
    return { ok: false, error: "Choose a valid Daily difficulty." };
  }
  if (gridSize === 4 && difficulty === "easy") {
    return { ok: false, error: "Daily rankings start at 4x4 Medium." };
  }
  if (generatorVersion.length === 0) {
    return { ok: false, error: "Daily rankings are not configured yet." };
  }

  return {
    ok: true,
    filters: {
      puzzleKey,
      gridSize,
      difficulty,
      generatorVersion,
      limit,
    },
  };
}

function mapLeaderboardRow(row) {
  return {
    rankPosition: row.rank_position,
    nickname: row.nickname,
    moves: row.moves,
    timeMs: row.time_ms,
    score: row.score,
    createdAt: row.created_at,
    mode: row.mode,
    puzzleKey: row.puzzle_key,
    gridSize: row.grid_size,
    difficulty: row.difficulty,
    generatorVersion: row.generator_version,
  };
}

function compareGlobalRows(first, second) {
  return (
    Number(second.score ?? 0) - Number(first.score ?? 0) ||
    Number(first.moves ?? Number.MAX_SAFE_INTEGER) - Number(second.moves ?? Number.MAX_SAFE_INTEGER) ||
    Number(first.time_ms ?? Number.MAX_SAFE_INTEGER) - Number(second.time_ms ?? Number.MAX_SAFE_INTEGER) ||
    String(first.created_at ?? "").localeCompare(String(second.created_at ?? ""))
  );
}

export function createLeaderboardService({
  getClient,
  viewName = DAILY_LEADERBOARD_VIEW,
} = {}) {
  async function loadGlobalLeaderboard(options = {}) {
    const limit = Number.isInteger(options.limit)
      ? Math.min(Math.max(options.limit, 1), 100)
      : DEFAULT_LIMIT;
    const client = getClient?.();
    if (!client?.from) {
      return {
        ok: false,
        error: "Global Leaderboard is not ready yet.",
        rows: [],
      };
    }

    // MVP intentionally shows one global table. TODO: Reintroduce grid/difficulty
    // filters after the leaderboard has enough entries to make filtering useful.
    const { data, error } = await client
      .from(viewName)
      .select(PUBLIC_LEADERBOARD_COLUMNS)
      .eq("mode", "daily")
      .order("score", { ascending: false })
      .order("moves", { ascending: true })
      .order("time_ms", { ascending: true })
      .order("created_at", { ascending: true })
      .limit(limit);

    if (error) {
      return {
        ok: false,
        error: "Global Leaderboard could not load. Please try again.",
        rows: [],
      };
    }

    const rows = Array.isArray(data)
      ? [...data]
        .sort(compareGlobalRows)
        .map((row, index) => ({
          ...mapLeaderboardRow(row),
          rankPosition: index + 1,
        }))
      : [];

    return {
      ok: true,
      error: null,
      rows,
    };
  }

  async function loadDailyLeaderboard(filters) {
    const normalized = normalizeFilters(filters);
    if (!normalized.ok) {
      return {
        ok: false,
        error: normalized.error,
        rows: [],
      };
    }

    const client = getClient?.();
    if (!client?.from) {
      return {
        ok: false,
        error: "Global Leaderboard is not ready yet.",
        rows: [],
      };
    }

    const { puzzleKey, gridSize, difficulty, generatorVersion, limit } =
      normalized.filters;

    const { data, error } = await client
      .from(viewName)
      .select(PUBLIC_LEADERBOARD_COLUMNS)
      .eq("mode", "daily")
      .eq("puzzle_key", puzzleKey)
      .eq("grid_size", gridSize)
      .eq("difficulty", difficulty)
      .eq("generator_version", generatorVersion)
      .order("score", { ascending: false })
      .order("moves", { ascending: true })
      .order("time_ms", { ascending: true })
      .order("created_at", { ascending: true })
      .limit(limit);

    if (error) {
      return {
        ok: false,
        error: "Global Leaderboard could not load. Please try again.",
        rows: [],
      };
    }

    return {
      ok: true,
      error: null,
      rows: Array.isArray(data) ? data.map(mapLeaderboardRow) : [],
    };
  }

  return {
    loadGlobalLeaderboard,
    loadDailyLeaderboard,
  };
}

export const __leaderboardServiceTest = {
  normalizeFilters,
  compareGlobalRows,
  PUBLIC_LEADERBOARD_COLUMNS,
};
