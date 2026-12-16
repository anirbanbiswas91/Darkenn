import assert from "node:assert/strict";
import test from "node:test";
import { isBoardSolved, toggleCellAndNeighbours } from "../src/board.js";
import { solveBoard } from "../src/solver.js";
import {
  BOARD_SIZE,
  PUZZLES,
  applyFoldOrientation,
  applyFoldTap,
  createFoldSession,
  getAffectedStacks,
  getLayout,
  getSelectableFoldPuzzleCount,
  getUnlockedFoldPuzzleCount,
  isLocalFoldPreview,
  loadFoldBestTimes,
  loadFoldProgress,
  recordFoldBestTime,
  resetFoldPuzzle,
  saveFoldBestTimes,
  saveFoldProgress,
  selectFoldPuzzle,
  toggleStack,
  toggleFoldAxis,
} from "../src/foldGame.js";
import { getHint, getSessionHint } from "../src/foldHints.js";
import { getFoldSwipeAxis, wireFoldGestures } from "../src/foldInput.js";

test("flat swipes work in four directions and a single-crease puzzle requires unfolding first", () => {
  assert.equal(getFoldSwipeAxis("none", 80, 5), "vertical");
  assert.equal(getFoldSwipeAxis("none", -80, 5), "vertical");
  assert.equal(getFoldSwipeAxis("none", 5, 80), "horizontal");
  assert.equal(getFoldSwipeAxis("none", 5, -80), "horizontal");
  assert.equal(getFoldSwipeAxis("none", 12, 12), null);
  assert.equal(getFoldSwipeAxis("none", -31, 0), null);
  assert.equal(getFoldSwipeAxis("none", 0, -32), "horizontal");
  assert.equal(getFoldSwipeAxis("none", -80, 80), null);
  assert.equal(getFoldSwipeAxis("vertical", -80, 5), "vertical");
  assert.equal(getFoldSwipeAxis("vertical", 5, -80), null);
  assert.equal(getFoldSwipeAxis("horizontal", 5, -80), "horizontal");
  assert.equal(getFoldSwipeAxis("vertical", 5, 80), null);
  assert.equal(getFoldSwipeAxis("vertical", 5, 80, true), "horizontal");
  assert.equal(getFoldSwipeAxis("horizontal", 80, 5, true), "vertical");
  assert.equal(getFoldSwipeAxis("both", -80, 5, true), "vertical");
  assert.equal(getFoldSwipeAxis("both", 5, -80, true), "horizontal");
  assert.equal(getFoldSwipeAxis("both", 80, 5, true), null);
  const sides = { vertical: "right", horizontal: "bottom" };
  assert.equal(getFoldSwipeAxis("both", -80, 5, true, sides), null);
  assert.equal(getFoldSwipeAxis("both", 5, -80, true, sides), null);
  assert.equal(getFoldSwipeAxis("both", 80, 5, true, sides), "vertical");
  assert.equal(getFoldSwipeAxis("both", 5, 80, true, sides), "horizontal");
  assert.equal(getFoldSwipeAxis("horizontal", -80, 5, false, sides), null);
});

test("four flap pairs can fold and unfold in either order without tapping a cell", () => {
  const board = new EventTarget();
  const sides = {};
  const events = [];
  wireFoldGestures({
    board,
    getOrientation: () => {
      if (sides.vertical && sides.horizontal) return "both";
      return Object.keys(sides)[0] ?? "none";
    },
    getFoldSides: () => sides,
    canStackFolds: () => true,
    onFold(axis, side) {
      events.push([axis, side]);
      if (sides[axis]) delete sides[axis];
      else sides[axis] = side;
    },
  });
  const swipe = (flap, unfold = false) => {
    const [dx, dy] = { left: [75, 6], right: [-75, 6], top: [6, 75], bottom: [6, -75] }[flap];
    const sign = unfold ? -1 : 1;
    const pointer = { pointerId: 7, pointerType: "touch", isPrimary: true, button: 0 };
    board.dispatchEvent(Object.assign(new Event("pointerdown"), pointer, { clientX: 120, clientY: 120 }));
    board.dispatchEvent(Object.assign(new Event("pointerup"), pointer, {
      clientX: 120 + sign * dx, clientY: 120 + sign * dy,
    }));
    const click = Object.assign(new Event("click", { cancelable: true }), { detail: 1 });
    assert.equal(board.dispatchEvent(click), false);
  };
  for (const vertical of ["left", "right"]) {
    for (const horizontal of ["top", "bottom"]) {
      const orders = [[vertical, horizontal], [horizontal, vertical]];
      for (const closing of orders) {
        for (const opening of orders) {
          events.length = 0;
          for (const side of closing) swipe(side);
          assert.deepEqual(sides, { vertical, horizontal });
          // Repeating either direction is a no-op, including its generated click.
          for (const side of closing) swipe(side);
          assert.equal(events.length, 2);
          for (const side of opening) swipe(side, true);
          assert.deepEqual(sides, {});
          assert.deepEqual(events, [...closing, ...opening].map((side) =>
            [side === vertical ? "vertical" : "horizontal", side]));
        }
      }
    }
  }
});

test("touch gestures keep a primary swipe, ignore exact diagonals, and suppress swipe clicks", () => {
  const board = new EventTarget();
  const axes = [];
  let taps = 0;
  wireFoldGestures({
    board,
    getOrientation: () => "none",
    canStackFolds: () => false,
    onFold: (axis) => axes.push(axis),
  });
  board.addEventListener("click", () => { taps += 1; });

  const dispatch = (type, properties) => board.dispatchEvent(Object.assign(
    new Event(type, { cancelable: true }), properties,
  ));
  const primary = { pointerId: 1, pointerType: "touch", isPrimary: true, button: 0 };
  const start = () => dispatch("pointerdown", { ...primary, clientX: 40, clientY: 40 });
  const release = (clientX, clientY) => dispatch("pointerup", { ...primary, clientX, clientY });
  const click = () => dispatch("click", { detail: 1 });

  start();
  dispatch("pointerdown", { ...primary, pointerId: 2, isPrimary: false });
  dispatch("pointercancel", { pointerId: 2 });
  release(112, 46);
  assert.deepEqual(axes, ["vertical"]);
  assert.equal(click(), false);
  assert.equal(taps, 0);

  start();
  release(112, 112);
  assert.deepEqual(axes, ["vertical"]);
  assert.equal(click(), false);
  assert.equal(taps, 0);

  start();
  release(43, 42);
  assert.equal(click(), true);
  assert.equal(taps, 1);

  start();
  dispatch("pointercancel", { pointerId: 1 });
  release(0, 39);
  assert.deepEqual(axes, ["vertical"]);

  start();
  release(40, 0);
  assert.deepEqual(axes, ["vertical", "horizontal"]);
  assert.equal(dispatch("click", { detail: 0 }), true, "keyboard activation stays available");
  assert.equal(click(), false);
});

test("near-diagonal swipes reject cleanly, proportional distance scales, and off-board mouse releases finish", () => {
  assert.equal(getFoldSwipeAxis("none", 40, 38), null);
  assert.equal(getFoldSwipeAxis("none", 36, 0, false, {}, 40), null);
  assert.equal(getFoldSwipeAxis("none", 42, 0, false, {}, 40), "vertical");

  const win = new EventTarget();
  const board = Object.assign(new EventTarget(), {
    ownerDocument: { defaultView: win },
    getBoundingClientRect: () => ({ width: 500 }),
  });
  const events = [];
  wireFoldGestures({
    board,
    getOrientation: () => "none",
    canStackFolds: () => false,
    onFold: (axis, side) => events.push([axis, side]),
  });

  const mouse = { pointerId: 9, pointerType: "mouse", isPrimary: true, button: 0 };
  board.dispatchEvent(Object.assign(new Event("pointerdown"), mouse, { clientX: 50, clientY: 50 }));
  board.dispatchEvent(Object.assign(new Event("pointerleave"), mouse));
  win.dispatchEvent(Object.assign(new Event("pointerup"), mouse, { clientX: 110, clientY: 52 }));
  assert.deepEqual(events, [["vertical", "left"]]);
});

const mixedLight = () => PUZZLES.find(({ id }) => id === "fold-04");
const crossCrease = () => PUZZLES.find(({ id }) => id === "fold-09");

function followHints(game) {
  for (let step = 0; step < 256 && !game.solved; step += 1) {
    const hint = getSessionHint(game);
    assert.ok(hint);
    const next = hint.action === "tap" ? applyFoldTap(game, hint.index) : toggleFoldAxis(game, hint.axis);
    assert.notEqual(next, game, "each hint advances a legal step");
    game = next;
  }
  assert.ok(game.solved);
  return game;
}

function completedPrefix(count) {
  return Object.fromEntries(PUZZLES.slice(0, count).map(({ id, targetTaps }) => [id, targetTaps]));
}

test("the open sheet uses the original Darkenn tap rule", () => {
  assert.equal(BOARD_SIZE, 4);
  assert.deepEqual(getLayout("none"), {
    rows: 4,
    columns: 4,
    stacks: Array.from({ length: 16 }, (_, index) => [index]),
  });
  const opening = PUZZLES[0].initialBoard;
  for (let index = 0; index < opening.length; index += 1) {
    assert.deepEqual(toggleStack(opening, index, "none"), toggleCellAndNeighbours(opening, index, 4));
  }
});

test("folds mirror the flap onto the stationary half and preserve visible neighbors", () => {
  assert.deepEqual(getLayout("vertical"), {
    rows: 4,
    columns: 2,
    stacks: [[2, 1], [3, 0], [6, 5], [7, 4], [10, 9], [11, 8], [14, 13], [15, 12]],
  });
  assert.deepEqual(getLayout("horizontal"), {
    rows: 2,
    columns: 4,
    stacks: [[8, 4], [9, 5], [10, 6], [11, 7], [12, 0], [13, 1], [14, 2], [15, 3]],
  });
  assert.deepEqual(getAffectedStacks(2, "vertical"), [2, 0, 4, 3]);
  assert.deepEqual(getAffectedStacks(1, "horizontal"), [1, 5, 0, 2]);
  assert.deepEqual(getAffectedStacks(1, "vertical"), [1, 3, 0]);
});

test("the first fold clears eight lights in a single press without mutating the input", () => {
  const { initialBoard } = PUZZLES[0];
  const original = [...initialBoard];
  assert.equal(solveBoard(original, BOARD_SIZE), null);
  const result = toggleStack(initialBoard, 2, "vertical");
  assert.ok(isBoardSolved(result));
  assert.deepEqual(initialBoard, original);
  assert.deepEqual(toggleStack(result, 2, "vertical"), original);
});

test("all 120 puzzles unlock in order and hints meet their targets", () => {
  assert.equal(PUZZLES.length, 120);
  let game = createFoldSession();
  for (const [index, { id, title, size, targetTaps }] of PUZZLES.entries()) {
    assert.equal(id, `fold-${String(index + 1).padStart(2, "0")}`);
    assert.equal(game.puzzleIndex, index);
    assert.equal(game.moves, 0);
    assert.equal(game.solved, false);
    assert.equal(getUnlockedFoldPuzzleCount(game.progress), index + 1);
    assert.equal(selectFoldPuzzle(game, index + 1), game, "the next puzzle starts locked");
    game = followHints(game);
    assert.equal(game.orientation, "none");
    assert.ok(isBoardSolved(game.board), title);
    if (size === 4) assert.equal(game.moves, targetTaps, title);
    else assert.ok(game.moves <= targetTaps, title);
    assert.equal(game.progress[id], game.moves, title);
    if (index < PUZZLES.length - 1) {
      game = selectFoldPuzzle(game, index + 1);
    }
  }
  assert.equal(getUnlockedFoldPuzzleCount(game.progress), 120);
  assert.equal(createFoldSession(game.progress).puzzleIndex, 119);
});

test("double folds expose every cell exactly once, with fixed odd center lines", () => {
  for (const size of [4, 5, 6, 7, 8]) {
    const half = Math.floor(size / 2);
    const { rows, columns, stacks } = getLayout("both", size);
    assert.equal(rows, Math.ceil(size / 2));
    assert.equal(columns, rows);
    assert.equal(stacks.flat().length, size * size);
    assert.equal(new Set(stacks.flat()).size, size * size);
    assert.equal(stacks.filter((layers) => layers.length === 4).length, half ** 2);
    assert.equal(stacks.filter((layers) => layers.length === 2).length, size % 2 ? 2 * half : 0);
    assert.equal(stacks.filter((layers) => layers.length === 1).length, size % 2);
  }
  assert.deepEqual(getLayout("both", 5).stacks[0], [12]);
  assert.deepEqual(getLayout("both", 5).stacks[1], [13, 11]);
  assert.deepEqual(getLayout("both", 5).stacks[4], [18, 16, 8, 6]);
  assert.equal(toggleStack(new Array(64).fill(0), 5, "both").filter(Boolean).length, 20);
});

test("opening chapter stages and puzzle 13 allow both creases and removing either fold first", () => {
  for (const puzzle of PUZZLES.slice(0, 12)) {
    assert.deepEqual(puzzle.axes, ["vertical", "horizontal"], puzzle.id);
    assert.equal(puzzle.allowDoubleFold, true, puzzle.id);
  }
  const originalProgress = completedPrefix(12);
  const stageOne = selectFoldPuzzle(createFoldSession(originalProgress), 0);
  const stageTwelve = selectFoldPuzzle(createFoldSession(originalProgress), 11);
  for (const stage of [stageOne, stageTwelve]) {
    const vertical = toggleFoldAxis(stage, "vertical");
    assert.equal(vertical.orientation, "vertical");
    const stacked = toggleFoldAxis(vertical, "horizontal");
    assert.equal(stacked.orientation, "both");
  }

  const game = createFoldSession(originalProgress);
  assert.equal(game.puzzleIndex, 12);
  assert.equal(PUZZLES[game.puzzleIndex].id, "fold-13");
  for (const [first, second] of [["vertical", "horizontal"], ["horizontal", "vertical"]]) {
    const both = toggleFoldAxis(toggleFoldAxis(game, first), second);
    assert.equal(both.orientation, "both");
    assert.equal(both.moves, 0);
    assert.deepEqual(both.board, game.board);
    const single = toggleFoldAxis(both, first);
    assert.equal(single.orientation, second);
    assert.equal(toggleFoldAxis(single, second).orientation, "none");
  }
});

test("a dark double-folded board completes only after both sides are unfolded", () => {
  const initial = createFoldSession(completedPrefix(12));
  const steps = PUZZLES[initial.puzzleIndex].solution.toSorted(([a], [b]) => Number(a === "both") - Number(b === "both"));
  let game = initial;
  for (const [layout, index] of steps) {
    for (const axis of ["vertical", "horizontal"]) {
      const active = game.orientation === axis || game.orientation === "both";
      const needed = layout === axis || layout === "both";
      if (active !== needed) game = toggleFoldAxis(game, axis);
    }
    game = applyFoldTap(game, index);
  }
  assert.equal(game.orientation, "both");
  assert.equal(game.solved, false);
  assert.ok(isBoardSolved(game.board));
  for (const [first, second] of [["vertical", "horizontal"], ["horizontal", "vertical"]]) {
    const single = toggleFoldAxis(game, first);
    assert.equal(single.solved, false);
    const cleared = toggleFoldAxis(single, second);
    assert.equal(cleared.solved, true);
    assert.equal(cleared.moves, 4);
    assert.equal(cleared.progress["fold-13"], 4);
  }
});

test("larger-board hints recover after flat, single-fold and double-fold taps", () => {
  for (const index of [24, 48, 72, 96, 119]) {
    let game = createFoldSession(completedPrefix(index));
    game = applyFoldTap(game, game.size * game.size - 1);
    game = toggleFoldAxis(game, "horizontal");
    game = applyFoldTap(game, 3);
    game = toggleFoldAxis(game, "vertical");
    game = applyFoldTap(game, 1);
    assert.equal(game.tapParity.length, 3);
    const solved = followHints(game);
    assert.ok(solved.moves - game.moves <= PUZZLES[index].targetTaps + 3);
  }
});

test("Mixed Light cannot be cleared using only flat or only vertically folded taps", () => {
  const { initialBoard } = mixedLight();
  assert.equal(solveBoard(initialBoard, BOARD_SIZE), null);
  assert.ok(getLayout("vertical").stacks.some(([base, flap]) => initialBoard[base] !== initialBoard[flap]));
});

test("Cross Crease's two-tap target requires both crease directions", () => {
  const { initialBoard } = crossCrease();
  for (const axis of ["vertical", "horizontal"]) {
    const taps = ["none", axis].flatMap(fold => getLayout(fold).stacks.map((_, index) => [fold, index]));
    for (const [firstFold, firstIndex] of taps) {
      const intermediate = toggleStack(initialBoard, firstIndex, firstFold);
      assert.equal(isBoardSolved(intermediate), false);
      for (const [secondFold, secondIndex] of taps) {
        assert.equal(isBoardSolved(toggleStack(intermediate, secondIndex, secondFold)), false);
      }
    }
  }
});

test("hints lead through the first fold, tap, and final unfold", () => {
  const { initialBoard, axes } = PUZZLES[0];
  assert.deepEqual(getHint(initialBoard, "none", axes), { action: "fold", axis: "vertical" });
  assert.deepEqual(getHint(initialBoard, "vertical", axes), { action: "tap", index: 2 });

  const darkBoard = toggleStack(initialBoard, 2, "vertical");
  assert.deepEqual(getHint(darkBoard, "vertical", axes), { action: "unfold" });
  assert.equal(getHint(darkBoard, "none", axes), null);
});

test("hints prefer an optimal tap in the current layout", () => {
  const { initialBoard, axes } = mixedLight();
  assert.deepEqual(getHint(initialBoard, "none", axes), { action: "tap", index: 5 });
  assert.deepEqual(getHint(initialBoard, "vertical", axes), { action: "tap", index: 2 });
});

test("hints switch crease directions and meet the Cross Crease tap target", () => {
  const { initialBoard, axes, targetTaps } = crossCrease();
  let board = initialBoard;
  let fold = "none";
  let taps = 0;
  const usedAxes = new Set();

  for (let step = 0; step < 6; step += 1) {
    const hint = getHint(board, fold, axes);
    assert.ok(hint);
    if (hint.action === "fold") {
      assert.equal(fold, "none");
      fold = hint.axis;
    } else if (hint.action === "unfold") {
      assert.notEqual(fold, "none");
      fold = "none";
    } else {
      usedAxes.add(fold);
      board = toggleStack(board, hint.index, fold);
      taps += 1;
    }
  }

  assert.deepEqual(usedAxes, new Set(axes));
  assert.equal(taps, targetTaps);
  assert.equal(fold, "none");
  assert.ok(isBoardSolved(board));
});

test("hints recover from an off-route tap without changing the board", () => {
  const { initialBoard, axes } = PUZZLES[0];
  const offRoute = Object.freeze(toggleStack(initialBoard, 0, "none"));
  assert.deepEqual(getHint(offRoute, "vertical", axes), { action: "tap", index: 2 });

  const intermediate = toggleStack(offRoute, 2, "vertical");
  assert.deepEqual(getHint(intermediate, "vertical", axes), { action: "unfold" });
  assert.deepEqual(getHint(intermediate, "none", axes), { action: "tap", index: 0 });
  assert.ok(isBoardSolved(toggleStack(intermediate, 0, "none")));
});

test("orientation and tap actions clear hints and finish a folded solve only on unfold", () => {
  const start = { ...createFoldSession(), hint: { action: "fold", axis: "vertical" } };
  assert.equal(applyFoldOrientation(start, "both"), start);
  assert.equal(applyFoldOrientation(start, "diagonal"), start);
  assert.equal(applyFoldTap(start, -1), start);
  assert.equal(applyFoldTap(start, 1.5), start);

  const horizontal = applyFoldOrientation(start, "horizontal");
  assert.equal(horizontal.orientation, "horizontal");
  assert.equal(horizontal.hint, null);

  const folded = applyFoldOrientation(start, "vertical");
  assert.equal(folded.orientation, "vertical");
  assert.equal(folded.moves, 0);
  assert.equal(folded.hint, null);
  assert.equal(folded.board, start.board);
  assert.equal(applyFoldOrientation(folded, "horizontal"), folded);
  assert.equal(applyFoldOrientation(folded, "both").orientation, "both");
  assert.equal(applyFoldTap(folded, 8), folded);

  const dark = applyFoldTap({ ...folded, hint: { action: "tap", index: 2 } }, 2);
  assert.equal(dark.hint, null);
  assert.equal(dark.solved, false);
  assert.equal(dark.moves, 1);
  assert.deepEqual(dark.progress, {});
  const solved = applyFoldOrientation(dark, "none");
  assert.equal(solved.solved, true);
  assert.deepEqual(solved.progress, { "fold-01": 1 });
  assert.equal(applyFoldTap(solved, 0), solved);
  assert.equal(applyFoldOrientation(solved, "vertical"), solved);
  assert.deepEqual(start.board, PUZZLES[0].initialBoard);
});

test("replay and reset keep progress and resume at the first unfinished puzzle", () => {
  const solved = followHints(createFoldSession());
  assert.equal(createFoldSession(solved.progress).puzzleIndex, 1);
  const replay = selectFoldPuzzle(createFoldSession(solved.progress), 0);
  const slowerReplay = followHints(applyFoldTap(replay, 0));
  assert.ok(slowerReplay.moves > replay.progress["fold-01"]);
  assert.deepEqual(slowerReplay.progress, replay.progress);
  const reset = resetFoldPuzzle(slowerReplay);
  assert.equal(reset.puzzleIndex, 0);
  assert.equal(reset.moves, 0);
  assert.equal(reset.solved, false);
  assert.equal(reset.orientation, "none");
  assert.deepEqual(reset.board, PUZZLES[0].initialBoard);
  assert.deepEqual(reset.progress, replay.progress);
});

test("the campaign preview is available by default on loopback only", () => {
  for (const host of ["127.0.0.1", "localhost", "[::1]"]) {
    assert.equal(isLocalFoldPreview(new URL(`http://${host}/?mode=fold&preview=all`)), true);
  }
  assert.equal(isLocalFoldPreview(new URL("https://darkenn.com/?mode=fold&preview=all")), false);
  assert.equal(isLocalFoldPreview(new URL("http://127.0.0.1/?mode=fold")), true);
  assert.equal(isLocalFoldPreview(new URL("http://localhost/?preview=off")), false);
});

test("the local preview can play the final 8×8 puzzle without recording a chapter clear", () => {
  const saved = { "fold-01": 1 };
  const normal = createFoldSession(saved);
  const preview = createFoldSession(saved, { previewAll: true });
  assert.equal(getSelectableFoldPuzzleCount(normal), 2);
  assert.equal(getSelectableFoldPuzzleCount(preview), 120);
  assert.equal(selectFoldPuzzle(normal, 119), normal);
  assert.equal(selectFoldPuzzle(preview, 120), preview);

  const finalPuzzle = resetFoldPuzzle(selectFoldPuzzle(preview, 119));
  assert.equal(finalPuzzle.size, 8);
  assert.equal(finalPuzzle.previewAll, true);
  const solved = followHints(finalPuzzle);
  assert.equal(solved.solved, true);
  assert.deepEqual(solved.progress, saved);
  assert.equal(getSelectableFoldPuzzleCount(solved), 120);
});

test("chapter progress validates saved IDs and merges the best tap counts", () => {
  let raw = JSON.stringify({ "fold-01": 3, "fold-02": 4, "fold-03": 0, other: 2 });
  const storage = {
    getItem(key) {
      assert.equal(key, "darkenn:fold-progress:v1");
      return raw;
    },
    setItem(key, value) {
      assert.equal(key, "darkenn:fold-progress:v1");
      raw = value;
    },
  };
  assert.deepEqual(loadFoldProgress(storage), { "fold-01": 3, "fold-02": 4 });
  const merged = saveFoldProgress({ "fold-01": 1, "fold-02": 7, "fold-03": 2 }, storage);
  assert.deepEqual(merged, { "fold-01": 1, "fold-02": 4, "fold-03": 2 });
  assert.deepEqual(loadFoldProgress(storage), merged);
  assert.equal(createFoldSession(merged).puzzleIndex, 3);
});

test("Half Light records the fastest hint-free time only after the board is flat and dark", () => {
  const start = createFoldSession();
  const folded = applyFoldOrientation(start, "vertical");
  const dark = applyFoldTap(folded, 2);
  assert.equal(recordFoldBestTime(dark, 2), dark);

  const solved = applyFoldOrientation(dark, "none");
  const timed = recordFoldBestTime(solved, 7);
  assert.deepEqual(timed.bestTimes, { "fold-01": 7 });
  assert.equal(recordFoldBestTime(timed, 10), timed);
  assert.deepEqual(recordFoldBestTime(timed, 0).bestTimes, { "fold-01": 0 });

  const hinted = { ...timed, usedHint: true, elapsedMs: 2500 };
  assert.equal(recordFoldBestTime(hinted, 2), hinted);
  const replay = resetFoldPuzzle(hinted);
  assert.equal(replay.usedHint, false);
  assert.equal(replay.elapsedMs, 0);
  assert.deepEqual(replay.bestTimes, timed.bestTimes);

  const preview = followHints(createFoldSession({}, { previewAll: true }));
  assert.equal(recordFoldBestTime(preview, 2), preview);
});

test("Half Light best times merge without replacing legacy campaign progress", () => {
  const progress = JSON.stringify({ "fold-01": 2, "fold-02": 3 });
  const records = new Map([
    ["darkenn:fold-progress:v1", progress],
    ["darkenn:fold-best-times:v1", JSON.stringify({ "fold-01": 9, "fold-02": 0, "fold-03": -1, other: 2 })],
  ]);
  const storage = {
    getItem: (key) => records.get(key),
    setItem: (key, value) => records.set(key, value),
  };
  const saved = saveFoldBestTimes({ "fold-01": 7, "fold-02": 4, "fold-03": 21 }, storage);
  assert.deepEqual(saved, { "fold-01": 7, "fold-02": 0, "fold-03": 21 });
  assert.deepEqual(loadFoldBestTimes(storage), saved);
  assert.equal(records.get("darkenn:fold-progress:v1"), progress);

  const session = createFoldSession(loadFoldProgress(storage), { bestTimes: saved });
  assert.equal(session.puzzleIndex, 2);
  assert.equal(selectFoldPuzzle(session, 0).bestTimes["fold-01"], 7);
});

test("invalid or unavailable storage leaves the Fold chapter playable", () => {
  const corruptStorage = { getItem: () => "invalid JSON" };
  assert.deepEqual(loadFoldProgress(corruptStorage), {});
  const blockedStorage = {
    getItem() { throw new Error("storage blocked"); },
    setItem() { throw new Error("storage blocked"); },
  };
  assert.deepEqual(loadFoldProgress(blockedStorage), {});
  assert.deepEqual(loadFoldProgress(null), {});
  const game = followHints(createFoldSession(loadFoldProgress(blockedStorage)));
  const progress = saveFoldProgress(game.progress, blockedStorage);
  assert.deepEqual(progress, { "fold-01": 1 });
  assert.equal(getUnlockedFoldPuzzleCount(progress), 2);
});
