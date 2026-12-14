import test from "node:test";
import { FOLD_EXPANSION } from "../src/foldExpansion.js";
import { PUZZLES } from "../src/foldGame.js";
import { verifyFoldExpansion } from "../scripts/authorFoldExpansion.mjs";

test("all 108 expanded boards meet their chapter targets and difficulty checks", () => {
  verifyFoldExpansion(FOLD_EXPANSION, PUZZLES.slice(0, 12));
});
