import { isRankedRuleset, rankedGridSizes } from "./rankedDaily.js?v=launch-r3";
import { isValidPuzzleKey } from "./share.js?v=launch-r3";

const DEFAULT_LIMIT = 50;
const RANKED_DAILY_VIEW = "daily_launch_leaderboard";
const RANKED_DAILY_COLUMNS = "ruleset,puzzle_date,grid_size,nickname,moves,par,elapsed_ms,rank_position,score";

function readInteger(value) {
  const number = value == null ? NaN : Number(value);
  return Number.isSafeInteger(number) ? number : null;
}

function mapRankedRow(row) {
  const timeMs = readInteger(row.elapsed_ms);
  return {
    rankPosition: readInteger(row.rank_position),
    nickname: row.nickname,
    ruleset: row.ruleset,
    puzzleKey: row.puzzle_date,
    gridSize: readInteger(row.grid_size),
    moves: readInteger(row.moves),
    par: readInteger(row.par),
    timeMs,
    elapsedSeconds: timeMs === null ? null : Math.floor(timeMs / 1000),
    score: readInteger(row.score),
  };
}

export function createLeaderboardService({ getClient } = {}) {
  async function loadRankedLeaderboard({ ruleset, date, season, gridSize = 4, limit = DEFAULT_LIMIT } = {}) {
    if (!isRankedRuleset(ruleset)) {
      return { ok: false, error: "Choose a ranked puzzle style.", rows: [] };
    }
    if (season !== undefined || !isValidPuzzleKey(date)) {
      return { ok: false, error: "Choose a valid Daily leaderboard date.", rows: [] };
    }
    if (!rankedGridSizes(ruleset).includes(gridSize)) {
      return { ok: false, error: "Choose a valid ranked grid size.", rows: [] };
    }
    const client = getClient?.();
    if (!client?.from) return { ok: false, error: "Global Leaderboard is not ready yet.", rows: [] };

    const { data, error } = await client
      .from(RANKED_DAILY_VIEW)
      .select(RANKED_DAILY_COLUMNS)
      .eq("ruleset", ruleset)
      .eq("puzzle_date", date)
      .eq("grid_size", gridSize)
      .order("rank_position", { ascending: true })
      .limit(Number.isInteger(limit) ? Math.min(Math.max(limit, 1), 100) : DEFAULT_LIMIT);

    return error
      ? { ok: false, error: "Global Leaderboard could not load. Please try again.", rows: [] }
      : { ok: true, error: null, rows: Array.isArray(data) ? data.map(mapRankedRow) : [] };
  }

  return { loadRankedLeaderboard };
}
