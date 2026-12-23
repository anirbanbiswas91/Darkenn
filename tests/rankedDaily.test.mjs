import assert from "node:assert/strict";
import test from "node:test";
import { createAuthIntent } from "../src/authIntent.js";
import { toggleStack } from "../src/foldGeometry.js";
import { applyRankedAction, createRankedRun, rankedSnapshot } from "../src/rankedDaily.js";
import { createRankedDailyGame } from "../src/rankedDailyGame.js";
import { buildRankedDailySharePayload, parseRankedDailyLink } from "../src/share.js";
import { createInitialState } from "../src/state.js";

const DARK = Array(16).fill(0);
const challenge = { id: "puzzle-reference", date: "2026-12-07", ruleset: "half-light", size: 4,
  generatorVersion: "half-light-daily-v1" };

test("when cutover removed a cached profile, Start reloads it and leaves the board covered", async () => {
  const state = { ...createInitialState(), gameMode: "daily", ruleset: "half-light",
    authStatus: "signed-in", authUserId: "user-1", profileStatus: "ready" };
  const calls = [];
  const controller = createRankedDailyGame({ state,
    async request(action) {
      calls.push(action);
      return action === "status" ? { ok: true, challenge, rankedOpen: true } : { ok: false, code: "profile_required" };
    },
    render() {}, reset() {}, clock: { start() { assert.fail("Must leave the board covered"); } },
    sound() {}, message() {}, win() {}, onResult() {},
    onProfileRequired() { state.profileStatus = "required"; },
  });
  controller.enter();
  await controller.refresh();
  await controller.start();
  assert.deepEqual(calls, ["status", "start", "status"]);
  assert.equal(state.profileStatus, "required");
  assert.deepEqual(state.board, []);
});
const initial = { id: "attempt-1", status: "running", board: toggleStack(DARK, 0, "both"),
  orientation: "none", moves: 0, nextSequence: 0, elapsedSeconds: 0 };
const clear = [
  { type: "fold", axis: "vertical" },
  { type: "fold", axis: "horizontal" },
  { type: "tap", index: 0 },
  { type: "fold", axis: "vertical" },
  { type: "fold", axis: "horizontal" },
];

test("ranked Half Light counts only taps and closes only on a flat dark board", () => {
  for (const size of [4, 5, 6, 7, 8]) {
    const dark = Array(size * size).fill(0);
    const run = rankedSnapshot({ ...challenge, size }, { ...initial, board: toggleStack(dark, 0, "both") });
    const folded = clear.slice(0, 3).reduce(applyRankedAction, run);
    assert.deepEqual(folded.board, dark);
    assert.equal(folded.orientation, "both");
    assert.equal(folded.solved, false);
    assert.equal(folded.moves, 1);
    const solved = clear.slice(3).reduce(applyRankedAction, folded);
    assert.equal(solved.solved, true);
    assert.equal(solved.moves, 1);
    assert.equal(applyRankedAction(solved, clear[2]), solved);
    const fullLight = { ...run, ruleset: "full-light" };
    assert.equal(applyRankedAction(fullLight, clear[0]), fullLight);
  }
});

test("a lost ranked receipt retries the exact same actions before flushing the queue", async () => {
  const blocked = Promise.withResolvers();
  const finished = Promise.withResolvers();
  const failure = Promise.withResolvers();
  const requests = [];
  let authoritative = rankedSnapshot(challenge, initial);
  const controller = createRankedRun({ challenge, attempt: initial,
    async send(batch) {
      requests.push(batch);
      authoritative = batch.actions.slice(Math.max(0, authoritative.nextSequence - batch.firstSequence))
        .reduce(applyRankedAction, authoritative);
      if (requests.length === 1) return failure.promise;
      return { ok: true, attempt: { ...authoritative, status: authoritative.solved ? "solved" : "running" } };
    },
    onChange() {},
    onBlocked: blocked.resolve,
    onReceipt(receipt) { if (receipt.status === "solved") finished.resolve(receipt); },
  });
  clear.forEach(controller.act);
  failure.resolve({ ok: false, code: "unavailable" });
  await blocked.promise;
  assert.equal(controller.act(clear[0]), false);
  assert.equal(controller.retry(), true);
  const result = await finished.promise;
  assert.deepEqual(requests[1], requests[0]);
  assert.equal(requests[2].firstSequence, 1);
  assert.equal(result.moves, 1);
  assert.deepEqual(result.board, DARK);
});

test("a late reconnect cannot reopen or complete a confirmed Daily win twice", async () => {
  for (const status of ["running", "solved"]) {
    const state = { ...createInitialState(), gameMode: "daily", ruleset: "half-light",
      authStatus: "signed-in", authUserId: "user-1", profileStatus: "ready" };
    const attempt = { ...initial, board: toggleStack(DARK, 0, "none") };
    const solved = { ...attempt, board: DARK, status: "solved", moves: 1, nextSequence: 1, elapsedMs: 1234 };
    const receipt = Promise.withResolvers();
    const resume = Promise.withResolvers();
    const events = [];
    const controller = createRankedDailyGame({
      state, render() {}, reset() {}, sound() {}, message: assert.fail,
      clock: { start() {}, stop(seconds) { events.push(seconds); } },
      onResult() { events.push("result"); },
      win() { events.push("win"); },
      async request(action) {
        if (action === "status") return { ok: true, challenge, rankedOpen: true };
        if (action === "start") return { ok: true, challenge, attempt };
        if (action === "append") return receipt.promise;
        assert.equal(action, "resume");
        return resume.promise;
      },
    });
    controller.enter();
    await controller.refresh();
    await controller.start();
    controller.act({ type: "tap", index: 0 });
    const recovery = controller.reconnect(true);
    receipt.resolve({ ok: true, challenge, attempt: solved });
    await new Promise((resolve) => setImmediate(resolve));
    resume.resolve({ ok: true, challenge, attempt: status === "running" ? attempt : solved });
    await recovery;
    assert.equal(state.dailyStatus, "solved");
    assert.equal(state.rankedDaily.result.elapsedMs, 1234);
    assert.deepEqual(events, [1.234, "result", "win"]);
    controller.close();
  }
});

test("the ranked lobby resumes a server attempt without revealing it on entry", async () => {
  const state = { ...createInitialState(), gameMode: "daily", ruleset: "half-light",
    authStatus: "signed-in", authUserId: "user-1", profileStatus: "ready" };
  const calls = [];
  const times = [];
  const controller = createRankedDailyGame({ state,
    async request(action) {
      calls.push(action);
      if (action === "status") return { ok: true, challenge, rankedOpen: true, attemptStatus: "running" };
      return { ok: true, challenge, attempt: { ...initial, elapsedMs: 24_000 } };
    },
    render() {}, reset() {}, clock: { start: (seconds) => times.push(seconds), stop() {} },
    sound() {}, message() {}, win() {}, onResult() {},
  });
  controller.enter();
  await controller.refresh();
  assert.deepEqual(calls, ["status"]);
  assert.deepEqual(state.board, []);
  assert.equal(state.dailyStatus, "idle");
  await controller.start();
  assert.deepEqual(calls, ["status", "resume"]);
  assert.equal(state.dailyFoldGame.orientation, "none");
  assert.deepEqual(times, [24]);
});

test("a refreshed running lobby can forfeit its recorded attempt without opening the board", async () => {
  const state = { ...createInitialState(), gameMode: "daily", ruleset: "half-light", authUserId: "user-1" };
  const calls = [];
  const controller = createRankedDailyGame({ state,
    async request(action, _identity, payload) {
      calls.push([action, payload?.attemptId]);
      if (action === "status") return { ok: true, challenge, attemptStatus: "running" };
      const status = action === "forfeit" ? "forfeited" : "running";
      return { ok: true, challenge, attempt: { ...initial, status } };
    },
    render() {}, reset() {}, clock: { start() { assert.fail("forfeit must not start the board"); } },
    sound() {}, message() {}, win() {}, onResult() {},
  });
  controller.enter();
  await controller.refresh();
  assert.equal(await controller.forfeit(), true);
  assert.deepEqual(calls, [["status", undefined], ["resume", undefined], ["forfeit", initial.id]]);
  assert.deepEqual(state.board, []);
});

test("ranked share and sign-in links carry style, date, and size without puzzle data", () => {
  const larger = { ...challenge, size: 8 };
  const payload = buildRankedDailySharePayload({ origin: "https://darkenn.com", pathname: "/", challenge: larger,
    result: { moves: 3, elapsedMs: 14_000, par: 3, score: 3750, board: DARK, id: "secret-attempt" } });
  const params = new URL(payload.url).searchParams;
  assert.deepEqual(parseRankedDailyLink(params),
    { ruleset: challenge.ruleset, date: challenge.date, gridSize: 8 });
  assert.deepEqual([...params.keys()], ["mode", "ruleset", "date", "size"]);
  assert.doesNotMatch(payload.clipboardText, /secret-attempt/);
  assert.deepEqual(createAuthIntent({ mode: "daily", ...challenge, gridSize: 8, board: DARK }),
    { mode: "daily", ruleset: "half-light", date: challenge.date, gridSize: 8, returnPath: "/" });
});

test("both ranked Daily boards stay covered until sign-in and profile setup", async () => {
  for (const ruleset of ["full-light", "half-light"]) {
    const state = { ...createInitialState(), gameMode: "daily", ruleset, authStatus: "signed-out" };
    const calls = [];
    const controller = createRankedDailyGame({ state,
      async request(action) {
        calls.push(action);
        return { ok: true, challenge: { ...challenge, ruleset } };
      },
      render() {}, reset() {}, clock: { start() { assert.fail("The board must stay covered"); }, stop() {} },
      sound() {}, message() {}, win() {}, onResult() {},
    });
    controller.enter();
    await controller.refresh();
    assert.equal(state.rankedDaily.status, "ready");
    await controller.start();
    state.authStatus = "signed-in";
    state.authUserId = "user-1";
    state.profileStatus = "required";
    await controller.start();
    assert.deepEqual(calls, ["status"]);
    assert.deepEqual(state.board, []);
    assert.equal(state.dailyStatus, "idle");
    assert.equal(state.dailyAttemptCommitted, false);
    assert.equal(state.dailyAttemptId, null);
  }
});

function makeRankedLobby(request, options = {}) {
  const state = { ...createInitialState(), gameMode: "daily", ruleset: "half-light",
    authStatus: "signed-in", authUserId: "user-1", profileStatus: "ready" };
  const controller = createRankedDailyGame({ state, request, ...options,
    render() {}, reset() {}, clock: { start() {}, stop() {} },
    sound() {}, message() {}, win() {}, onResult() {} });
  return { state, controller };
}

test("switching the lobby grid ignores stale status and keeps the board covered until Start", async () => {
  const requestFour = Promise.withResolvers();
  const calls = [];
  const larger = { ...challenge, size: 8, par: 7 };
  const { state, controller } = makeRankedLobby(async (action, identity) => {
    calls.push([action, identity]);
    if (action === "status" && identity.gridSize === 4) return requestFour.promise;
    if (action === "status") return { ok: true, challenge: larger, rankedOpen: true, availableSizes: [4, 5, 6, 7, 8] };
    return { ok: true, challenge: larger, attempt: { ...initial, board: Array(64).fill(1) } };
  });
  controller.enter();
  const initialStatus = controller.refresh();
  await controller.selectGridSize(8);
  requestFour.resolve({ ok: true, challenge });
  await initialStatus;
  assert.equal(state.rankedDaily.challenge.size, 8);
  assert.deepEqual(state.board, []);
  await controller.start();
  assert.deepEqual(calls, [
    ["status", { ruleset: "half-light", date: undefined, gridSize: 4 }],
    ["status", { ruleset: "half-light", date: undefined, gridSize: 8 }],
    ["start", { ruleset: "half-light", date: challenge.date, gridSize: 8 }],
  ]);
  assert.equal(state.rankedDaily.gridSize, 8);
  assert.equal(state.board.length, 64);
  await controller.selectGridSize(4);
  assert.equal(state.rankedDaily.gridSize, 8);
  controller.close();
});

test("Half Light starts, resumes, and forfeits each grid independently", async () => {
  const attempts = new Map();
  const { state, controller } = makeRankedLobby(async (action, { gridSize }, payload) => {
    const selected = { ...challenge, id: `puzzle-${gridSize}`, size: gridSize };
    const attempt = attempts.get(gridSize);
    if (action === "status") {
      return { ok: true, challenge: selected, rankedOpen: true, attemptStatus: attempt?.status ?? null,
        attemptSize: attempt ? gridSize : null, availableSizes: [4, 5, 6, 7, 8] };
    }
    if (action === "start") {
      assert.equal(attempt, undefined);
      assert.equal(payload.puzzleId, selected.id);
      const started = { ...initial, id: `run-${gridSize}`, board: Array(gridSize ** 2).fill(1) };
      attempts.set(gridSize, started);
      return { ok: true, challenge: selected, attempt: started };
    }
    if (action === "forfeit") {
      assert.equal(payload.attemptId, attempt.id);
      attempt.status = "forfeited";
    } else {
      assert.equal(action, "resume");
    }
    return { ok: true, challenge: selected, attempt };
  });
  controller.enter(null, 6);
  await controller.refresh();
  await controller.start();
  assert.equal(state.dailyAttemptId, "run-6");

  // Reload the 6×6 lobby, then pick and start 7×7 with the same account.
  controller.enter(null, 6);
  await controller.refresh();
  assert.equal(state.rankedDaily.attemptStatus, "running");
  await controller.selectGridSize(7);
  assert.equal(state.rankedDaily.gridSize, 7);
  assert.equal(state.rankedDaily.attemptStatus, null);
  assert.deepEqual(state.board, []);
  await controller.start();
  assert.equal(state.dailyAttemptId, "run-7");

  controller.enter(null, 7);
  await controller.refresh();
  assert.equal(state.rankedDaily.attemptStatus, "running");
  await controller.selectGridSize(6);
  assert.equal(state.rankedDaily.attemptStatus, "running");
  await controller.start();
  assert.equal(state.dailyAttemptId, "run-6");
  assert.equal(state.board.length, 36);
  assert.equal(await controller.forfeit(), true);

  controller.enter(null, 6);
  await controller.refresh();
  assert.equal(state.rankedDaily.attemptStatus, "forfeited");
  await controller.start();
  assert.deepEqual(state.board, []);
  await controller.selectGridSize(7);
  await controller.start();
  assert.equal(state.dailyAttemptId, "run-7");
  assert.equal(state.board.length, 49);
  controller.close();
});

test("a status for another grid cannot change the selected Half Light lobby", async () => {
  const calls = [];
  const { state, controller } = makeRankedLobby(async (action, { gridSize }) => {
    calls.push([action, gridSize]);
    assert.equal(action, "status");
    return { ok: true, challenge: { ...challenge, size: gridSize }, rankedOpen: true,
      attemptStatus: "running", attemptSize: 6, availableSizes: [4, 5, 6, 7, 8] };
  });
  controller.enter();
  await controller.refresh();
  assert.deepEqual(calls, [["status", 4]]);
  assert.equal(state.rankedDaily.gridSize, 4);
  assert.equal(state.rankedDaily.attemptStatus, null);
  assert.deepEqual(state.board, []);
  controller.close();
});

test("a lobby cannot forfeit an attempt returned for another grid", async () => {
  const calls = [];
  const { state, controller } = makeRankedLobby(async (action, { gridSize }) => {
    calls.push([action, gridSize]);
    if (action === "status") return { ok: true, challenge: { ...challenge, size: gridSize },
      attemptStatus: "running", attemptSize: gridSize };
    return { ok: true, challenge, attempt: action === "resume" ? initial : { ...initial, status: "forfeited" } };
  });
  controller.enter(null, 6);
  await controller.refresh();
  assert.equal(await controller.forfeit(), false);
  assert.deepEqual(calls, [["status", 6], ["resume", 6]]);
  assert.deepEqual(state.board, []);
  controller.close();
});

test("a running attempt still permits unranked practice in another scheduled grid", async () => {
  const calls = [];
  const { state, controller } = makeRankedLobby(async (action, identity) => {
    calls.push([action, identity.gridSize]);
    const selected = { ...challenge, size: identity.gridSize };
    if (action === "status") {
      return { ok: true, challenge: selected, attemptStatus: identity.gridSize === 4 ? "running" : null,
        attemptSize: identity.gridSize === 4 ? 4 : null, availableSizes: [4, 5] };
    }
    return { ok: true, challenge: selected, practice: { board: Array(25).fill(1) } };
  });
  controller.enter();
  await controller.refresh();
  await controller.practice();
  await controller.selectGridSize(5);
  await controller.practice();
  assert.deepEqual(calls, [["status", 4], ["status", 5], ["practice", 5]]);
  assert.equal(state.dailyPracticeOnly, true);
  assert.equal(state.board.length, 25);
  controller.close();
});

test("a missing scheduled size keeps the board covered without blocking other sizes", async () => {
  const calls = [];
  const date = challenge.date;
  const { state, controller } = makeRankedLobby(async (action, identity) => {
    calls.push([action, identity.gridSize, identity.date]);
    if (identity.gridSize === 8) return { ok: false, code: "challenge_unavailable", date,
      availableSizes: [4, 5], closesAt: "2026-12-08T00:00:00Z", serverNow: "2026-12-09T00:00:00Z" };
    return { ok: true, challenge: { ...challenge, size: identity.gridSize }, availableSizes: [4, 5] };
  });
  controller.enter(date, 8);
  await controller.refresh();
  assert.match(state.rankedDaily.error, /8×8/);
  assert.equal(state.dailyLinkStatus, "historical");
  await controller.start();
  await controller.practice();
  assert.deepEqual(calls, [["status", 8, date]]);
  assert.deepEqual(state.board, []);
  await controller.selectGridSize(5);
  assert.equal(state.rankedDaily.status, "ready");
  assert.deepEqual(calls.at(-1), ["status", 5, date]);
  controller.close();
});

test("an explicit future date never becomes local practice", async () => {
  const calls = [];
  const { state, controller } = makeRankedLobby(async (action, identity) => {
    calls.push([action, identity.date]);
    return { ok: false, code: "wrong_daily_date" };
  });
  controller.enter("2096-08-03", 8);
  await controller.refresh();
  await controller.practice();
  await controller.start();
  assert.deepEqual(calls, [["status", "2096-08-03"]]);
  assert.equal(state.rankedDaily.status, "unavailable");
  assert.deepEqual(state.board, []);
  controller.close();
});

test("an 8×8 local practice board uses the chosen size without starting ranked play", async () => {
  const calls = [];
  const { state, controller } = makeRankedLobby(async (action, identity) => {
    calls.push([action, identity.gridSize]);
    return { ok: false, code: "unavailable" };
  });
  controller.enter();
  await controller.selectGridSize(8);
  await controller.practice();
  assert.deepEqual(calls, [["status", 8], ["practice", 8]]);
  assert.equal(state.dailyFoldGame.size, 8);
  assert.equal(state.board.length, 64);
  assert.equal(state.dailyPracticeOnly, true);
  assert.equal(state.dailyAttemptCommitted, false);
  controller.close();
});

test("offline Full Light Practice respects every ranked grid size", async () => {
  for (const size of [4, 5, 6, 7]) {
    const calls = [];
    const { state, controller } = makeRankedLobby(async (action, identity) => {
      calls.push([action, identity.gridSize]);
      return { ok: false, code: "unavailable" };
    });
    state.ruleset = "full-light";
    controller.enter();
    await controller.selectGridSize(size);
    if (size === 4) await controller.refresh();
    await controller.start();
    assert.deepEqual(state.board, []);
    await controller.practice();
    assert.deepEqual(calls, [["status", size], ["practice", size]]);
    assert.equal(state.gridSize, size);
    assert.equal(state.board.length, size * size);
    assert.equal(state.dailyPracticeOnly, true);
    assert.equal(state.dailyAttemptCommitted, false);
    controller.close();
  }
});

test("a Practice reply for the wrong grid leaves the selected board covered", async () => {
  const requested = { ...challenge, ruleset: "full-light", size: 6 };
  const { state, controller } = makeRankedLobby(async (action) => action === "status"
    ? { ok: true, challenge: requested, availableSizes: [4, 5, 6, 7] }
    : { ok: true, challenge: { ...requested, size: 3 }, practice: { board: Array(9).fill(1) } });
  state.ruleset = "full-light";
  controller.enter(null, 6);
  await controller.refresh();
  await controller.practice();
  assert.equal(state.rankedDaily.gridSize, 6);
  assert.equal(state.dailyStatus, "idle");
  assert.deepEqual(state.board, []);
  controller.close();
});

test("an idle lobby wakes on server midnight without relying on the device's wall clock", async () => {
  let time = 0;
  const deadlines = [];
  const requests = [];
  const options = {
    now: () => time,
    schedule: (_callback, delay) => { deadlines.push(delay); return 1; },
    unschedule() {},
  };
  const { state, controller } = makeRankedLobby(async (action, identity) => {
    requests.push([action, identity.date]);
    const afterMidnight = time >= 1000;
    const date = identity.date ?? (afterMidnight ? "2026-12-08" : "2026-12-07");
    const isNewDay = date === "2026-12-08";
    return { ok: true, challenge: { ...challenge, date,
      closesAt: isNewDay ? "2026-12-09T00:00:00Z" : "2026-12-08T00:00:00Z",
      closed: afterMidnight && !isNewDay },
    serverNow: afterMidnight ? "2026-12-08T00:00:00Z" : "2026-12-07T23:59:59Z" };
  }, options);
  controller.enter();
  await controller.refresh();
  assert.equal(deadlines[0], 1000);
  time = 1000;
  await controller.wake();
  assert.equal(state.rankedDaily.serverDate, "2026-12-08");
  assert.deepEqual(requests, [["status", undefined], ["status", undefined]]);
  assert.deepEqual(state.board, []);
  controller.enter("2026-12-07");
  await controller.refresh();
  assert.equal(state.rankedDaily.serverDate, "2026-12-07");
  assert.equal(state.dailyLinkStatus, "historical");
  controller.close();
});
