import assert from "node:assert/strict";
import test from "node:test";
import { toggleStack } from "../src/foldGeometry.js";
import { foldSide, getFoldView } from "../src/foldView.js";
import { applyRankedAction, rankedSnapshot } from "../src/rankedDaily.js";
import { createRankedDailyGame } from "../src/rankedDailyGame.js";
import { createInitialState } from "../src/state.js";

const challenge = {
  id: "fixture", date: "2026-12-13", ruleset: "half-light", size: 5, generatorVersion: "test",
};
const vertical = Object.freeze({ type: "fold", axis: "vertical" });
const horizontal = Object.freeze({ type: "fold", axis: "horizontal" });
const reverse = { vertical: "right", horizontal: "bottom" };
const dark = Array(25).fill(0);
const board = toggleStack(dark, 8, "both");
const flush = () => new Promise((resolve) => setImmediate(resolve));

function useStorage(t, storage) {
  const original = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: storage });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "sessionStorage", original);
    else delete globalThis.sessionStorage;
  });
}

// The mock server has no concept of flap sides. It replays exactly the actions
// sent over the wire and can supply that same snapshot to another controller.
function server() {
  const actions = [];
  let attempt;
  async function request(action, identity, payload) {
    if (action === "status") return { ok: true, challenge, rankedOpen: true, attemptStatus: attempt?.status };
    if (action === "practice") return { ok: true, challenge, practice: { board } };
    if (action === "start") {
      attempt = rankedSnapshot(challenge, {
        id: "attempt", status: "running", orientation: "none", board, moves: 0, nextSequence: 0,
      });
    }
    if (action === "append") {
      actions.push(...payload.actions);
      attempt = payload.actions.reduce(applyRankedAction, attempt);
      if (attempt.solved) attempt.status = "solved";
    }
    return { ok: true, challenge, attempt };
  }
  return { request, actions };
}

async function open(service, practice = false) {
  const state = { ...createInitialState(), gameMode: "daily", ruleset: challenge.ruleset,
    authStatus: "signed-in", authUserId: "player", profileStatus: "ready" };
  const game = createRankedDailyGame({
    state, request: service.request, render() {}, reset() {}, clock: { start() {}, stop() {} },
    sound() {}, message: assert.fail, win() {}, onResult() {},
  });
  game.enter(challenge.date, challenge.size);
  await game.refresh();
  assert.equal(state.dailyFoldGame, null);
  if (practice) await game.practice();
  else await game.start();
  assert.equal(state.dailyStatus, "running");
  return { game, state };
}

test("ranked reverse folds survive reload while the server receives only axis and engine coordinates", async (t) => {
  const stored = new Map();
  useStorage(t, { getItem: (key) => stored.get(key), setItem: (key, value) => stored.set(key, value) });
  const service = server();
  const first = await open(service);
  first.game.act(vertical, "right");
  first.game.act(vertical, "left"); // Cannot unfold using the opposite flap.
  first.game.act(horizontal, "bottom");
  await flush();
  assert.deepEqual(service.actions, [vertical, horizontal]);
  assert.equal(first.state.moves, 0);
  assert.equal(stored.size, 1);
  assert.deepEqual(JSON.parse([...stored.values()][0]), { date: challenge.date, size: 5, ...reverse });
  first.game.close();

  const { game, state } = await open(service);
  const { orientation, size, foldSides } = state.dailyFoldGame;
  assert.equal(orientation, "both");
  assert.deepEqual(foldSides, reverse);
  const view = getFoldView(orientation, size, foldSides);
  game.act({ type: "tap", index: view.toEngine(0) });
  assert.deepEqual(state.board, dark);
  assert.equal(state.dailyStatus, "running");
  game.act(vertical, "right");
  assert.equal(state.dailyFoldGame.orientation, "horizontal");
  assert.equal(foldSide(state.dailyFoldGame, "horizontal"), "bottom");
  game.act(horizontal, "bottom");
  await flush();
  assert.equal(state.dailyStatus, "solved");
  assert.equal(state.moves, 1);
  assert.deepEqual(service.actions, [vertical, horizontal, { type: "tap", index: 8 }, vertical, horizontal]);
  game.close();
});

test("blocked session storage keeps live choices and resumes the same board with default sides", async (t) => {
  const blocked = () => { throw new Error("Storage blocked"); };
  useStorage(t, { getItem: blocked, setItem: blocked });
  const service = server();
  const first = await open(service);
  first.game.act(horizontal, "bottom");
  first.game.act(vertical, "right");
  await flush();
  assert.deepEqual(first.state.dailyFoldGame.foldSides, reverse);
  first.game.close();
  const { state, game } = await open(service);
  assert.deepEqual(state.board, board);
  assert.equal(state.dailyFoldGame.orientation, "both");
  assert.equal(foldSide(state.dailyFoldGame, "vertical"), "left");
  assert.equal(foldSide(state.dailyFoldGame, "horizontal"), "top");
  game.act(vertical, "left");
  game.act(horizontal, "top");
  await flush();
  assert.equal(state.dailyFoldGame.orientation, "none");
  assert.equal(state.moves, 0);
  game.close();
});

test("Daily Practice allows all side pairs without touching ranked attempts or view preferences", async (t) => {
  const writes = [];
  useStorage(t, { setItem: (...args) => writes.push(args) });
  const service = server();
  for (const side of ["left", "right"]) {
    for (const edge of ["top", "bottom"]) {
      const { state, game } = await open(service, true);
      game.act(horizontal, edge);
      game.act(vertical, side);
      assert.deepEqual(state.dailyFoldGame.foldSides, { horizontal: edge, vertical: side });
      game.act({ type: "tap", index: 8 });
      game.act(horizontal, edge);
      assert.equal(state.dailyFoldGame.orientation, "vertical");
      game.act(vertical, side);
      assert.equal(state.dailyStatus, "solved");
      assert.equal(state.moves, 1);
      game.close();
    }
  }
  assert.deepEqual(writes, []);
  assert.deepEqual(service.actions, []);
});
