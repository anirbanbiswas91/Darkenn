import { isBoardSolved, toggleCellAndNeighbours } from "./board.js?v=polish-feedback-r1";
import { getLayout, isFoldAxisActive, toggleStack } from "./foldGeometry.js?v=polish-feedback-r1";

export const FULL_LIGHT = "full-light";
export const HALF_LIGHT = "half-light";
export const FULL_LIGHT_DAILY_SIZES = Object.freeze([4, 5, 6, 7]);
export const HALF_LIGHT_DAILY_SIZES = Object.freeze([4, 5, 6, 7, 8]);
export const FOLD_AXES = ["vertical", "horizontal"];
export const MAX_RANKED_ACTIONS = 4096;

export function isRankedRuleset(value) {
  return value === FULL_LIGHT || value === HALF_LIGHT;
}

export function rankedGridSizes(ruleset) {
  return ruleset === HALF_LIGHT ? HALF_LIGHT_DAILY_SIZES : FULL_LIGHT_DAILY_SIZES;
}

export function rulesetLabel(value) {
  return value === HALF_LIGHT ? "Half Light" : "Full Light";
}

export function createRankedDailyService({ getClient }) {
  return async (action, identity, payload = {}) => {
    const client = getClient();
    if (!client?.functions?.invoke) return { ok: false, code: "unavailable" };
    try {
      const { data, error } = await client.functions.invoke("daily-ranked", {
        body: { action, ...identity, ...payload },
      });
      if (!error && typeof data?.ok === "boolean") return data;
      const details = await error?.context?.json?.().catch(() => null);
      if (details?.ok === false) return details;
      return { ok: false, code: "unavailable" };
    } catch {
      return { ok: false, code: "unavailable" };
    }
  };
}

export function applyRankedAction(run, action) {
  if (run.solved || run.nextSequence >= MAX_RANKED_ACTIONS) return run;
  const folding = run.ruleset === HALF_LIGHT;
  let { board, orientation, moves } = run;
  if (action.type === "tap") {
    const count = folding ? getLayout(orientation, run.size).stacks.length : board.length;
    if (!Number.isInteger(action.index) || action.index < 0 || action.index >= count) return run;
    board = folding
      ? toggleStack(board, action.index, orientation)
      : toggleCellAndNeighbours(board, action.index, run.size);
    moves += 1;
  } else if (action.type === "fold" && folding && FOLD_AXES.includes(action.axis)) {
    const axes = FOLD_AXES.filter((axis) => isFoldAxisActive(orientation, axis) !== (axis === action.axis));
    orientation = axes.length === 2 ? "both" : axes[0] ?? "none";
  } else {
    return run;
  }
  return { ...run, board, orientation, moves, nextSequence: run.nextSequence + 1,
    solved: orientation === "none" && isBoardSolved(board) };
}

export function rankedSnapshot(challenge, attempt) {
  return { ...attempt, size: challenge.size, ruleset: challenge.ruleset, targetMoves: challenge.par,
    axes: FOLD_AXES, allowDoubleFold: true, solved: attempt.status === "solved" };
}

// A failed batch retains its sequence and payload until the server acknowledges it.
export function createRankedRun({ challenge, attempt, send, onChange, onBlocked, onReceipt }) {
  let confirmed = rankedSnapshot(challenge, attempt);
  let shown = confirmed;
  let queued = [];
  let batch = null;
  let sending = false;
  let blocked = false;
  let closed = false;

  async function flush() {
    if (sending || blocked || closed || (!batch && queued.length === 0)) return;
    batch ??= { firstSequence: confirmed.nextSequence, actions: queued.splice(0, 32) };
    sending = true;
    const reply = await send({ attemptId: attempt.id, ...batch }).catch(() => ({ ok: false, code: "unavailable" }));
    sending = false;
    if (closed) return;
    if (!reply.ok || !reply.attempt) {
      blocked = true;
      onBlocked(reply);
      return;
    }
    confirmed = rankedSnapshot(challenge, reply.attempt);
    if (confirmed.nextSequence > batch.firstSequence + batch.actions.length) queued = [];
    batch = null;
    if (confirmed.status !== "running") {
      queued = [];
      closed = true;
    }
    const projected = queued.reduce(applyRankedAction, confirmed);
    if (projected.nextSequence !== shown.nextSequence || projected.orientation !== shown.orientation
      || projected.moves !== shown.moves || projected.board.some((value, index) => value !== shown.board[index])) {
      shown = projected;
      onChange(shown);
    } else {
      shown = projected;
    }
    onReceipt(reply.attempt);
    void flush();
  }

  return {
    act(action) {
      if (blocked || closed) return false;
      const next = applyRankedAction(shown, action);
      if (next === shown) return false;
      shown = next;
      queued.push(action);
      onChange(shown, action);
      void flush();
      return true;
    },
    retry() {
      if (!batch && queued.length === 0) return false;
      blocked = false;
      void flush();
      return true;
    },
    close() {
      closed = true;
    },
  };
}
