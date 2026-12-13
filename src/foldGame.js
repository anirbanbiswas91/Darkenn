import { isBoardSolved } from "./board.js";
import { FOLD_EXPANSION } from "./foldExpansion.js?v=fold-r1";
import { BOARD_SIZE, getFoldLayouts, getLayout, isFoldAxisActive, toggleStack } from "./foldGeometry.js?v=fold-r1";
import { HALF_LIGHT_STAGE_ADDITIONS } from "./campaignCatalogues.js?v=launch-r3";
import { canSelectCampaignStage, getCampaignResumeIndex, loadCampaignSave } from "./casualCampaign.js?v=launch-r3";

export { BOARD_SIZE, getAffectedStacks, getFoldLayouts, getLayout, isFoldAxisActive, toggleStack } from "./foldGeometry.js?v=fold-r1";

const PROGRESS_KEY = "darkenn:fold-progress:v1";
const BEST_TIMES_KEY = "darkenn:fold-best-times:v1";
const VERTICAL = ["vertical"];
const HORIZONTAL = ["horizontal"];
const BOTH = ["vertical", "horizontal"];

// IDs persist with progress. An ID always refers to the same starting board.
const CHAPTER = [
  ["fold-01", "First Fold", VERTICAL, 1, "0110/1111/0110/0000",
    "Fold the left side along the crease. Each tap now flips both layers."],
  ["fold-02", "Paper Edge", VERTICAL, 1, "1111/1001/0000/0000",
    "Bring the lights at the outer edges together with a fold."],
  ["fold-03", "Across the Crease", VERTICAL, 2, "1001/0110/0110/0000",
    "Look for two taps on the folded board."],
  ["fold-04", "Mixed Light", VERTICAL, 2, "0010/0001/0010/0000",
    "Try a tap on the flat board to prepare the lights for a fold."],
  ["fold-05", "Last Lantern", VERTICAL, 3, "1011/1110/0100/0000",
    "Combine flat and folded taps to put out the last light."],
  ["fold-06", "Top Fold", HORIZONTAL, 1, "0100/1110/1110/0100",
    "Fold the top half down to bring a different set of lights together."],
  ["fold-07", "Over the Hinge", HORIZONTAL, 2, "0100/0011/0011/0100",
    "Look for a pair of taps after folding the top down."],
  ["fold-08", "Layer Shift", HORIZONTAL, 3, "0011/1100/1101/0000",
    "Try both the flat board and the top fold."],
  ["fold-09", "Cross Crease", BOTH, 2, "0010/0001/1000/0100",
    "Try both creases. Unfold to switch from one crease to the other."],
  ["fold-10", "Turning Point", BOTH, 3, "1110/1001/0000/1000",
    "Use both folds and see what changes when you turn the crease."],
  ["fold-11", "Three Planes", BOTH, 3, "1011/1010/1001/0000",
    "Try a tap on the flat board and on each of the two folds."],
  ["fold-12", "Nightfall", BOTH, 4, "1111/1101/0100/0000",
    "Bring flat and folded taps together for the final puzzle."],
];

function parseBoard(rows) {
  return [...rows.replaceAll("/", "")].map(Number);
}

export const PUZZLES = [
  ...CHAPTER.map(([id, title, axes, targetTaps, rows, instruction]) => ({
    id,
    title,
    axes,
    size: BOARD_SIZE,
    allowDoubleFold: false,
    targetTaps,
    initialBoard: parseBoard(rows),
    instruction,
  })),
  ...FOLD_EXPANSION.map(({ rows, ...puzzle }) => ({
    ...puzzle,
    axes: BOTH,
    allowDoubleFold: true,
    initialBoard: parseBoard(rows),
  })),
];

export const HALF_LIGHT_CAMPAIGN = [4, 5, 6, 7, 8].flatMap((size) => [
  ...PUZZLES.filter((stage) => stage.size === size),
  ...HALF_LIGHT_STAGE_ADDITIONS.filter(([grid]) => grid === size)
    .map(([, targetTaps, bits, solution], index) => ({
      id: `fold-${size}-s${25 + index}`,
      size,
      axes: BOTH,
      allowDoubleFold: true,
      targetTaps,
      initialBoard: Array.from(bits, Number),
      solution,
    })),
]);

export function getFoldSessionPuzzle(game) {
  return (game.stages ?? PUZZLES)[game.puzzleIndex];
}

function isBestCount(moves) {
  return Number.isSafeInteger(moves) && moves > 0;
}

function normalizeProgress(progress) {
  const normalized = {};
  for (const { id } of PUZZLES) {
    const moves = progress?.[id];
    if (!isBestCount(moves)) break;
    normalized[id] = moves;
  }
  return normalized;
}

function getLocalStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function loadFoldProgress(storage = getLocalStorage()) {
  try {
    return normalizeProgress(JSON.parse(storage?.getItem(PROGRESS_KEY) ?? "null"));
  } catch {
    return {};
  }
}

export function saveFoldProgress(progress, storage = getLocalStorage()) {
  const merged = loadFoldProgress(storage);
  for (const [id, moves] of Object.entries(normalizeProgress(progress))) {
    merged[id] = Math.min(moves, merged[id] ?? moves);
  }
  try {
    storage?.setItem(PROGRESS_KEY, JSON.stringify(merged));
  } catch {
    // Keep the merged progress in memory if this browser cannot persist it.
  }
  return merged;
}

function isValidTime(seconds) {
  return Number.isSafeInteger(seconds) && seconds >= 0;
}

function normalizeBestTimes(bestTimes) {
  return Object.fromEntries(PUZZLES
    .filter(({ id }) => isValidTime(bestTimes?.[id]))
    .map(({ id }) => [id, bestTimes[id]]));
}

export function loadFoldBestTimes(storage = getLocalStorage()) {
  try {
    return normalizeBestTimes(JSON.parse(storage?.getItem(BEST_TIMES_KEY) ?? "null"));
  } catch {
    return {};
  }
}

export function saveFoldBestTimes(bestTimes, storage = getLocalStorage()) {
  const merged = loadFoldBestTimes(storage);
  for (const [id, seconds] of Object.entries(normalizeBestTimes(bestTimes))) {
    merged[id] = Math.min(seconds, merged[id] ?? seconds);
  }
  try {
    storage?.setItem(BEST_TIMES_KEY, JSON.stringify(merged));
  } catch {
    // Keep the merged best times in memory when persistence is unavailable.
  }
  return merged;
}

export function getUnlockedFoldPuzzleCount(progress) {
  const firstUnfinished = PUZZLES.findIndex(({ id }) => !isBestCount(progress?.[id]));
  return firstUnfinished === -1 ? PUZZLES.length : firstUnfinished + 1;
}

export function isLocalFoldPreview({ hostname, search }) {
  if (!["127.0.0.1", "localhost", "[::1]"].includes(hostname)) return false;
  return new URLSearchParams(search).get("preview") !== "off";
}

export function getSelectableFoldPuzzleCount(game) {
  return game.previewAll ? PUZZLES.length : getUnlockedFoldPuzzleCount(game.progress);
}

function startPuzzle(progress, bestTimes, puzzleIndex, previewAll, stages = PUZZLES) {
  const puzzle = stages[puzzleIndex];
  return {
    puzzleIndex,
    size: puzzle.size,
    board: [...puzzle.initialBoard],
    orientation: "none",
    moves: 0,
    solved: false,
    hint: null,
    usedHint: false,
    elapsedMs: 0,
    tapParity: [],
    stages,
    progress,
    bestTimes,
    previewAll,
  };
}

export function createFoldSession(progress = {}, { previewAll = false, bestTimes = {} } = {}) {
  const normalized = normalizeProgress(progress);
  return startPuzzle(normalized, normalizeBestTimes(bestTimes), getUnlockedFoldPuzzleCount(normalized) - 1, previewAll);
}

export function loadFoldSession({ previewAll = false } = {}) {
  return createFoldSession(loadFoldProgress(), { previewAll, bestTimes: loadFoldBestTimes() });
}

export function loadFoldCampaign({ previewAll = false, stageId, storage } = {}) {
  const stages = HALF_LIGHT_CAMPAIGN;
  const save = loadCampaignSave("half-light", stages, storage);
  const requested = stages.findIndex(({ id }) => id === stageId);
  const index = canSelectCampaignStage(stages, save.progress, requested, previewAll)
    ? requested : getCampaignResumeIndex(stages, save, previewAll);
  return startPuzzle(save.progress, save.bestTimes, index, previewAll, stages);
}

export function selectFoldPuzzle(game, index) {
  const playable = game.stages === HALF_LIGHT_CAMPAIGN
    ? canSelectCampaignStage(game.stages, game.progress, index, game.previewAll)
    : Number.isInteger(index) && index >= 0 && index < getSelectableFoldPuzzleCount(game);
  return playable ? startPuzzle(game.progress, game.bestTimes, index, game.previewAll, game.stages) : game;
}

export function resetFoldPuzzle(game) {
  return startPuzzle(game.progress, game.bestTimes, game.puzzleIndex, game.previewAll, game.stages);
}

export function recordFoldBestTime(game, seconds) {
  if (!game.solved || game.usedHint || game.previewAll || !isValidTime(seconds)) return game;

  const { id } = getFoldSessionPuzzle(game);
  if (game.bestTimes[id] !== undefined && game.bestTimes[id] <= seconds) return game;
  return { ...game, bestTimes: { ...game.bestTimes, [id]: seconds } };
}

function finishIfDark(game) {
  if (game.orientation !== "none" || !isBoardSolved(game.board)) return game;
  if (game.previewAll) return { ...game, solved: true };

  const { id } = getFoldSessionPuzzle(game);
  const best = game.progress[id];
  const progress = best !== undefined && best <= game.moves
    ? game.progress
    : { ...game.progress, [id]: game.moves };
  return { ...game, solved: true, progress };
}

export function applyFoldTap(game, index) {
  const { stacks } = getLayout(game.orientation, game.size);
  if (game.solved || !Number.isInteger(index) || index < 0 || index >= stacks.length) return game;

  const key = `${game.orientation}:${index}`;
  const tapParity = game.tapParity.includes(key)
    ? game.tapParity.filter((tap) => tap !== key)
    : [...game.tapParity, key];
  return finishIfDark({
    ...game,
    board: toggleStack(game.board, index, game.orientation),
    moves: game.moves + 1,
    hint: null,
    tapParity,
  });
}

export function applyFoldOrientation(game, orientation) {
  if (game.solved || orientation === game.orientation) return game;
  const { axes, allowDoubleFold } = getFoldSessionPuzzle(game);
  if (!getFoldLayouts(axes, allowDoubleFold).includes(orientation)) return game;
  const changedAxes = axes.filter((axis) =>
    isFoldAxisActive(game.orientation, axis) !== isFoldAxisActive(orientation, axis));
  if (changedAxes.length !== 1) return game;

  return finishIfDark({ ...game, orientation, hint: null });
}

export function toggleFoldAxis(game, axis) {
  const { axes } = getFoldSessionPuzzle(game);
  if (!axes.includes(axis)) return game;

  const nextAxes = axes.filter((candidate) => {
    const active = isFoldAxisActive(game.orientation, candidate);
    return candidate === axis ? !active : active;
  });
  return applyFoldOrientation(game, nextAxes.length === 2 ? "both" : nextAxes[0] ?? "none");
}
