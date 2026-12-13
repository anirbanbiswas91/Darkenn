import assert from "node:assert/strict";
import test from "node:test";
import { createFoldAnimation } from "../src/foldAnimation.js";

function tile(row, column) {
  const classes = new Set(["board-cell", "is-hinted"]);
  return {
    style: { gridRowStart: String(row), gridColumnStart: String(column) },
    classList: { contains: (name) => classes.has(name), remove: (name) => classes.delete(name) },
    dataset: {},
    cloneNode: () => tile(row, column),
  };
}

function setup(tiles, reducedMotion = false) {
  const board = {
    children: [...tiles],
    append(flap) { this.children.push(flap); },
    animate() {},
    ownerDocument: {
      defaultView: { matchMedia: () => ({ matches: reducedMotion }) },
      createElement: () => ({
        children: [],
        attributes: {},
        append(...cells) { this.children.push(...cells); },
        setAttribute(name, value) { this.attributes[name] = value; },
        remove() { board.children = board.children.filter((node) => node !== this); },
        animate(keyframes, timing) {
          const { promise, resolve, reject } = Promise.withResolvers();
          this.motion = { keyframes, timing, finished: promise, finish: resolve, cancel: reject };
          return this.motion;
        },
      }),
    },
  };
  return { board, motion: createFoldAnimation(board) };
}

test("the moving flap follows the selected axis and leaves the odd center line fixed", async () => {
  const tiles = [tile(1, 2), tile(1, 3), tile(4, 2), tile(4, 3)];
  const { board, motion } = setup(tiles);
  const snapshot = motion.capture(5, "vertical");
  assert.deepEqual(snapshot.moving, [tiles[0], tiles[2]]);
  assert.equal(snapshot.flap.inert, true);
  assert.equal(snapshot.flap.attributes["aria-hidden"], "true");
  assert.ok(snapshot.flap.children.every((cell) => !cell.classList.contains("is-hinted")));

  const finished = motion.play(snapshot, "vertical", true);
  assert.equal(board.children.at(-1), snapshot.flap);
  assert.equal(snapshot.flap.motion.timing.duration, 200);
  assert.match(snapshot.flap.motion.keyframes.at(-1).transform, /rotateY\(180deg\)/);
  snapshot.flap.motion.finish();
  await finished;
  assert.deepEqual(board.children, tiles);
});

for (const [side, axis, rotation] of [
  ["right", "vertical", "rotateY(-180deg)"],
  ["bottom", "horizontal", "rotateX(180deg)"],
]) {
  test(`the ${side} flap folds and unfolds without moving fixed tracks at every size`, async () => {
    for (let size = 4; size <= 8; size++) {
      const tiles = Array.from({ length: size ** 2 }, (_, i) =>
        tile(Math.floor(i / size) + 1, i % size + 1));
      const { board, motion } = setup(tiles);
      const moving = tiles.filter((_, i) =>
        (side === "right" ? i % size : Math.floor(i / size)) >= Math.ceil(size / 2));
      for (const folding of [true, false]) {
        const snapshot = motion.capture(size, axis, side);
        assert.deepEqual(snapshot.moving, moving);
        const finished = motion.play(snapshot, axis, folding);
        const { keyframes, timing, finish } = snapshot.flap.motion;
        assert.equal(timing.duration, 200);
        assert.ok(keyframes.at(folding ? -1 : 0).transform.endsWith(rotation));
        assert.ok(keyframes.at(folding ? 0 : -1).transform.endsWith("(0deg)"));
        const hidden = () => tiles.filter((cell) => "foldFlapHidden" in cell.dataset);
        assert.deepEqual(hidden(), folding ? [] : moving);
        finish();
        await finished;
        assert.deepEqual(board.children, tiles);
        assert.deepEqual(hidden(), []);
      }
    }
  });
}

test("the second reverse fold captures only cells on the remaining half", () => {
  const tiles = [tile(1, 1), tile(1, 2), tile(2, 1), tile(2, 2), tile(3, 1), tile(3, 2), tile(4, 1), tile(4, 2)];
  const { motion } = setup(tiles);
  assert.deepEqual(motion.capture(4, "horizontal", "bottom").moving, tiles.slice(4));
  assert.equal(motion.capture(4, "vertical", "right"), null);
});

test("reversing an unfold restores the real tiles and preserves the latest flap", async () => {
  const tiles = [tile(2, 4), tile(3, 4), tile(4, 4)];
  const { board, motion } = setup(tiles);
  const opening = motion.capture(5, "horizontal");
  const interrupted = motion.play(opening, "horizontal", false);
  assert.equal(tiles[0].dataset.foldFlapHidden, "");
  assert.equal(tiles[1].dataset.foldFlapHidden, undefined);
  assert.match(opening.flap.motion.keyframes[0].transform, /rotateX\(-180deg\)/);

  motion.cancel();
  assert.equal(tiles[0].dataset.foldFlapHidden, undefined);
  const closing = motion.capture(5, "horizontal");
  const finished = motion.play(closing, "horizontal", true);
  await interrupted;
  assert.equal(board.children.at(-1), closing.flap);
  closing.flap.motion.finish();
  await finished;
  assert.deepEqual(board.children, tiles);
});

test("reduced motion skips the flap and leaves the real tiles visible", () => {
  const tiles = [tile(1, 1)];
  const { board, motion } = setup(tiles, true);
  assert.equal(motion.play(motion.capture(4, "vertical"), "vertical", false), null);
  assert.deepEqual(board.children, tiles);
  assert.equal(tiles[0].dataset.foldFlapHidden, undefined);
});
