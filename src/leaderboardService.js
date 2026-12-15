import { isRankedRuleset } from "./rankedDaily.js?v=polish-feedback-r1";

const DEFAULT_LIMIT = 50;
const RANKED_DAILY_VIEW = "daily_launch_leaderboard";
const RANKED_DAILY_COLUMNS = "ruleset,grid_size,nickname,moves,par,elapsed_ms,rank_position,score";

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
    gridSize: readInteger(row.grid_size),
    moves: readInteger(row.moves),
    par: readInteger(row.par),
    timeMs,
    elapsedSeconds: timeMs === null ? null : Math.floor(timeMs / 1000),
    score: readInteger(row.score),
  };
}

export function createLeaderboardService({ getClient } = {}) {
  async function loadRankedLeaderboard({ ruleset, limit = DEFAULT_LIMIT } = {}) {
    if (!isRankedRuleset(ruleset)) {
      return { ok: false, error: "Choose a ranked puzzle style.", rows: [] };
    }
    const client = getClient?.();
    if (!client?.from) return { ok: false, error: "Global Leaderboard is not ready yet.", rows: [] };

    const { data, error } = await client
      .from(RANKED_DAILY_VIEW)
      .select(RANKED_DAILY_COLUMNS)
      .eq("ruleset", ruleset)
      .order("rank_position", { ascending: true })
      .limit(Number.isInteger(limit) ? Math.min(Math.max(limit, 1), 100) : DEFAULT_LIMIT);

    return error
      ? { ok: false, error: "Global Leaderboard could not load. Please try again.", rows: [] }
      : { ok: true, error: null, rows: Array.isArray(data) ? data.map(mapRankedRow) : [] };
  }

  return { loadRankedLeaderboard };
}
