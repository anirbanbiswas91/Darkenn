import { getPuzzleKeyUTC } from "./config.js?v=win-bloom-r1";
import { canFoldSide } from "./foldView.js?v=win-bloom-r1";
import { getAffectedStacks, HALF_LIGHT_CAMPAIGN } from "./foldGame.js?v=win-bloom-r1";
import { FULL_LIGHT_CAMPAIGN } from "./fullLightCampaign.js?v=win-bloom-r1";
import {
  applyRankedAction, createRankedRun, HALF_LIGHT, rankedGridSizes, rankedSnapshot,
} from "./rankedDaily.js?v=win-bloom-r1";

const STATUS_ERROR = "Ranked Daily is unavailable.";
const BACKGROUND_POLL_COOLDOWN_MS = 60_000;
const foldViewKey = (size) => `darkenn:daily-fold-sides:${size}:v1`;

// Restoring a view never restores a puzzle or an attempt. Only the server
// decides which axes are folded and which lights are visible on resume.
function restoreFoldSides({ date, size }) {
  try {
    const saved = JSON.parse(globalThis.sessionStorage?.getItem(foldViewKey(size)) ?? "null");
    if (saved?.date === date && saved?.size === size) {
      return {
        vertical: saved.vertical === "right" ? "right" : "left",
        horizontal: saved.horizontal === "bottom" ? "bottom" : "top",
      };
    }
  } catch { /* The default sides are equivalent when storage is blocked. */ }
  return {};
}

export function createRankedDailyGame({
  state, request, render, reset, clock, sound, message, win, onResult, onProfileRequired,
  onLobbyChange, now = () => performance.now(), schedule = setTimeout, unschedule = clearTimeout,
}) {
  let run = null;
  let snapshot = null;
  let foldSides = {};
  let animation = null;
  let statusRequest = 0;
  let reconnecting = false;
  let rollover = null;
  let lastServerCheckAt = 0;

  function identity(lobby, date = lobby.challenge?.date ?? lobby.serverDate ?? lobby.date) {
    const ruleset = state.ruleset;
    return { ruleset, date: date ?? undefined, gridSize: lobby.gridSize };
  }

  function stopRollover() {
    if (rollover !== null) unschedule(rollover);
    rollover = null;
  }

  function close() {
    stopRollover();
    statusRequest += 1;
    run?.close();
    run = null;
    snapshot = null;
    animation = null;
    reconnecting = false;
    state.dailyFoldGame = null;
    state.dailyInputPaused = false;
    state.rankedDaily = null;
  }

  function enter(date = null, gridSize = 4) {
    close();
    reset();
    state.board = [];
    state.dailyStatus = "idle";
    state.dailyLinkStatus = null;
    state.dailyPracticeOnly = false;
    state.dailyAttemptCommitted = false;
    state.leaderboardEligible = false;
    state.puzzleKey = date;
    state.rankedDaily = {
      date,
      serverDate: null,
      gridSize: rankedGridSizes(state.ruleset).includes(gridSize) ? gridSize : 4,
      availableSizes: null,
      attemptStatus: null,
      status: "loading",
      challenge: null,
      deadline: null,
      error: "",
    };
  }

  async function refresh() {
    const lobby = state.rankedDaily;
    if (!lobby || state.dailyStatus !== "idle" || state.dailyStartPending) return;
    stopRollover();
    const revision = ++statusRequest;
    lobby.status = "loading";
    render();
    const selected = identity(lobby, lobby.date);
    const reply = await request("status", selected);
    if (lobby !== state.rankedDaily || revision !== statusRequest || state.dailyStatus !== "idle") return;
    const challenge = reply.challenge ?? null;
    lobby.challenge = challenge;
    lobby.serverDate = challenge?.date ?? reply.date ?? null;
    lobby.attemptStatus = reply.attemptSize == null || reply.attemptSize === selected.gridSize
      ? reply.attemptStatus ?? null
      : null;
    lobby.rankedOpen = reply.rankedOpen === true;
    lobby.availableSizes = Array.isArray(reply.availableSizes) ? reply.availableSizes : null;
    const remaining = Date.parse(challenge?.closesAt ?? reply.closesAt) - Date.parse(reply.serverNow);
    state.dailyLinkStatus = challenge?.closed || reply.closed || remaining <= 0 ? "historical" : null;
    state.puzzleKey = lobby.serverDate ?? lobby.date;

    lobby.status = reply.ok && reply.challenge ? "ready" : "unavailable";
    lobby.errorCode = reply.ok ? null : (reply.code ?? null);
    if (!reply.ok || !reply.challenge) {
      lobby.error = reply.code === "challenge_unavailable"
        ? `The ${lobby.gridSize}×${lobby.gridSize} Daily is unavailable for this date.`
        : reply.error || STATUS_ERROR;
    } else {
      lobby.error = "";
      state.gridSize = challenge.size;
    }
    const statusDate = lobby.serverDate ?? lobby.date ?? "today";
    state.dailySizeStatuses ??= {};
    if (lobby.attemptStatus) {
      state.dailySizeStatuses[`${statusDate}:${selected.ruleset}:${selected.gridSize}`] = lobby.attemptStatus;
    }
    lobby.deadline = Number.isFinite(remaining) && remaining > 0 ? now() + remaining : null;
    lobby.closesAtEpochMs = Number.isFinite(remaining) && remaining > 0 ? Date.now() + remaining : null;
    lastServerCheckAt = Date.now();
    if (lobby.deadline !== null) rollover = schedule(() => { void wake(); }, remaining);
    render();
    onLobbyChange?.();
  }

  function wake({ checkServer = false } = {}) {
    const lobby = state.rankedDaily;
    if (!lobby || state.dailyStatus !== "idle" || state.dailyStartPending || lobby.status === "loading") return;
    if (lobby.closesAtEpochMs !== null && Date.now() >= lobby.closesAtEpochMs) return refresh();
    if (checkServer && !state.dailyLinkStatus && Date.now() - lastServerCheckAt >= BACKGROUND_POLL_COOLDOWN_MS) {
      return refresh();
    }
    if (lobby.deadline !== null && now() < lobby.deadline) {
      stopRollover();
      rollover = schedule(() => { void wake(); }, Math.ceil(lobby.deadline - now()));
      return;
    }
    if (lobby.deadline !== null || (lobby.status === "unavailable" && !lobby.date)) return refresh();
  }

  function selectGridSize(gridSize) {
    const lobby = state.rankedDaily;
    if (!lobby || state.dailyStatus !== "idle" || state.dailyStartPending
      || gridSize === lobby.gridSize || !rankedGridSizes(state.ruleset).includes(gridSize)
      || (lobby.availableSizes && !lobby.availableSizes.includes(gridSize))) return;
    lobby.gridSize = gridSize;
    lobby.challenge = null;
    lobby.attemptStatus = null;
    onLobbyChange?.();
    return refresh();
  }

  function paint(next, action) {
    const previous = snapshot;
    snapshot = next;
    state.board = next.board;
    state.moves = next.moves;
    state.solved = next.solved;
    const folding = next.ruleset === HALF_LIGHT;
    state.dailyFoldGame = folding ? { ...next, foldSides } : null;
    if (!action) {
      render();
      return;
    }
    if (action.type === "fold") {
      if (!state.dailyPracticeOnly) {
        try {
          globalThis.sessionStorage?.setItem(foldViewKey(next.size), JSON.stringify({
            date: state.puzzleKey, size: next.size, ...foldSides,
          }));
        } catch { /* The current view remains available in memory. */ }
      }
      animation = render({ foldAxis: action.axis });
    } else {
      const changedIndices = folding
        ? getAffectedStacks(action.index, next.orientation, next.size)
        : next.board.flatMap((value, index) => value === previous.board[index] ? [] : [index]);
      animation = null;
      sound("tile");
      render({ clickedIndex: action.index, changedIndices });
    }
  }

  function finish(lobby, result = null) {
    if (lobby !== state.rankedDaily || state.dailyStatus !== "running") return;
    lobby.result = result;
    lobby.attemptStatus = result ? "solved" : lobby.attemptStatus;
    state.dailyStatus = "solved";
    state.dailyInputPaused = false;
    clock.stop(result?.elapsedMs == null ? undefined : result.elapsedMs / 1000);
    sound("solved");
    render();
    if (result) onResult();
    Promise.resolve(animation).then(() => {
      if (state.rankedDaily === lobby && state.dailyStatus === "solved") win();
    });
  }

  function begin(lobby, challenge, attempt, practice) {
    stopRollover();
    const initial = rankedSnapshot(challenge, attempt);
    if (practice || initial.ruleset !== HALF_LIGHT || initial.orientation === "none") foldSides = {};
    else if (snapshot?.id !== attempt.id) foldSides = restoreFoldSides(challenge);
    lobby.challenge = challenge;
    if (!practice) lobby.serverDate = challenge.date;
    lobby.result = null;
    if (typeof challenge.closed === "boolean") state.dailyLinkStatus = challenge.closed ? "historical" : null;
    state.puzzleKey = challenge.date;
    state.gridSize = challenge.size;
    state.dailyStatus = "running";
    state.dailyPracticeOnly = practice;
    state.dailyInputPaused = false;
    state.dailyAttemptCommitted = !practice;
    state.dailyAttemptId = practice ? null : attempt.id;

    if (!practice) {
      const pinned = identity(lobby);
      run = createRankedRun({
        challenge, attempt,
        send: (payload) => request("append", pinned, payload),
        onChange: paint,
        onBlocked: (reply) => {
          if (reply.code === "sequence_conflict" || reply.code === "attempt_closed" || reply.code === "invalid_actions") {
            message("This attempt changed in another tab. Reconnecting to the recorded board.");
            void reconnect(true);
            return;
          }
          if (reply.code === "attempt_expired") {
            leaveRun();
            message(reply.error || "This ranked attempt has ended.");
            return;
          }
          state.dailyInputPaused = true;
          render();
          message(reply.error || "Connection lost. Your ranked clock is still running.");
        },
        onReceipt: (receipt) => {
          if (receipt.status === "solved") finish(lobby, receipt);
          else if (receipt.status !== "running") leaveRun();
          else if (state.dailyInputPaused) {
            state.dailyInputPaused = false;
            render();
          }
        },
      });
    }

    clock.start((attempt.elapsedMs ?? 0) / 1000);
    paint(initial);
  }

  async function start() {
    const lobby = state.rankedDaily;
    if (!lobby || lobby.status !== "ready" || !lobby.rankedOpen || state.dailyStatus !== "idle" || state.dailyStartPending) return;
    if (state.authStatus !== "signed-in" || state.profileStatus !== "ready") return;
    if (state.dailyLinkStatus === "historical" || (lobby.attemptStatus && lobby.attemptStatus !== "running")) return;
    statusRequest += 1;
    state.dailyStartPending = true;
    render();
    const owner = state.authUserId;
    const action = lobby.attemptStatus === "running" ? "resume" : "start";
    const selected = identity(lobby);
    const expected = action === "start" ? {
      puzzleId: lobby.challenge.id, generatorVersion: lobby.challenge.generatorVersion,
    } : undefined;
    const reply = await request(action, selected, expected);
    if (lobby !== state.rankedDaily) return;
    state.dailyStartPending = false;
    if (owner !== state.authUserId || state.authStatus !== "signed-in") {
      return refresh();
    }
    if (reply.ok && reply.attempt?.status === "running" && reply.challenge?.date === selected.date
      && selected.gridSize === reply.challenge.size
      && (action === "resume" || (expected.puzzleId === reply.challenge.id
        && expected.generatorVersion === reply.challenge.generatorVersion))) {
      lobby.attemptStatus = "running";
      begin(lobby, reply.challenge, reply.attempt, false);
      onLobbyChange?.();
      return;
    }
    message(reply.error || "That attempt is no longer available.");
    if (reply.code === "profile_required") await onProfileRequired?.();
    return refresh();
  }

  async function practice() {
    const lobby = state.rankedDaily;
    if (!lobby || state.dailyStatus !== "idle" || state.dailyStartPending || lobby.attemptStatus === "running"
      || (lobby.status === "unavailable" && lobby.date)
      || (lobby.availableSizes && !lobby.availableSizes.includes(lobby.gridSize))) return;
    statusRequest += 1;
    state.dailyStartPending = true;
    render();
    const selected = identity(lobby);
    const reply = await request("practice", selected);
    if (lobby !== state.rankedDaily) return;
    state.dailyStartPending = false;
    let challenge = reply.challenge;
    let board = reply.practice?.board;
    if (reply.ok) {
      if (challenge?.size !== selected.gridSize || !Array.isArray(board) || board.length !== selected.gridSize ** 2) {
        message("Practice is unavailable for this grid.");
        return refresh();
      }
    } else if (lobby.date || reply.code === "challenge_unavailable" || reply.code === "wrong_daily_date") {
      message(reply.error || "Practice is unavailable for this challenge.");
      return refresh();
    } else {
      // Campaign boards are reserved against the private ranked pool.
      const campaign = selected.ruleset === HALF_LIGHT ? HALF_LIGHT_CAMPAIGN : FULL_LIGHT_CAMPAIGN;
      const puzzles = campaign.filter(({ size }) => size === selected.gridSize);
      const puzzle = puzzles[Math.floor(Math.random() * puzzles.length)];
      board = [...puzzle.initialBoard];
      challenge = { date: lobby.serverDate ?? getPuzzleKeyUTC(), ruleset: selected.ruleset,
        size: selected.gridSize, par: null };
    }
    begin(lobby, challenge, { status: "running", board, orientation: "none", moves: 0, nextSequence: 0 }, true);
  }

  function leaveRun() {
    const { date, gridSize } = state.rankedDaily ?? {};
    enter(date, gridSize);
    void refresh();
  }

  async function forfeit() {
    const lobby = state.rankedDaily;
    if (!lobby || state.dailyPracticeOnly) return true;
    if (state.dailyStartPending) return false;
    state.dailyStartPending = true;
    render();
    const pinned = identity(lobby);
    const owner = state.authUserId;
    let attemptId = state.dailyAttemptId;
    let reply;
    if (!attemptId) {
      reply = await request("resume", pinned);
      if (lobby !== state.rankedDaily) return false;
      if (owner !== state.authUserId) {
        state.dailyStartPending = false;
        void refresh();
        return false;
      }
      if (reply.ok && (reply.challenge?.size !== pinned.gridSize || reply.challenge.date !== pinned.date)) {
        reply = { ok: false };
      }
      if (reply.ok && reply.attempt?.status === "running") attemptId = reply.attempt.id;
    }
    if (attemptId) {
      reply = await request("forfeit", pinned, { attemptId });
      if (reply.code === "attempt_closed") reply = await request("resume", pinned, { attemptId });
    }
    if (lobby !== state.rankedDaily) return false;
    state.dailyStartPending = false;
    if (reply.ok && ["forfeited", "expired"].includes(reply.attempt?.status)) {
      run?.close();
      return true;
    }
    if (reply.ok && reply.attempt?.status === "solved") {
      run?.close();
      message("Your ranked result was already recorded.");
      return true;
    } else if (!reply.ok) {
      message(reply.error || "The server could not confirm the forfeit. You can retry.");
    }
    render();
    return false;
  }

  async function reconnect(reconcile = false) {
    if (!run || !state.rankedDaily || state.dailyStatus !== "running" || state.dailyPracticeOnly
      || reconnecting || state.dailyStartPending) return;
    if (!reconcile && run.retry()) return;
    const lobby = state.rankedDaily;
    state.dailyInputPaused = true;
    reconnecting = true;
    render();
    const reply = await request("resume", identity(lobby), { attemptId: state.dailyAttemptId });
    if (lobby !== state.rankedDaily) return;
    reconnecting = false;
    if (state.dailyStatus !== "running") return;
    if (reply.ok && reply.attempt?.status === "running") {
      run.close();
      begin(lobby, reply.challenge, reply.attempt, false);
    } else if (reply.ok && reply.attempt?.status === "solved") {
      run.close();
      paint(rankedSnapshot(reply.challenge, reply.attempt));
      finish(lobby, reply.attempt);
    } else if (reply.ok) {
      leaveRun();
    } else {
      message(reply.error || "Could not reconnect. Please try again.");
      render();
    }
  }

  function act(action, side) {
    if (state.dailyStatus !== "running" || state.dailyInputPaused || state.dailyStartPending || !snapshot) return;
    // Keep side choices out of the canonical ranked action and its retry queue.
    if (action.type === "fold" && side) {
      const game = state.dailyFoldGame;
      if (!game || !canFoldSide(game, game, action.axis, side)) return;
      foldSides = { ...foldSides, [action.axis]: side };
    }
    if (run) {
      run.act(action);
      return;
    }
    const next = applyRankedAction(snapshot, action);
    if (next === snapshot) return;
    paint(next, action);
    if (next.solved) finish(state.rankedDaily);
  }

  return { enter, close, refresh, wake, selectGridSize, start, practice, leaveRun, forfeit, reconnect, act };
}
