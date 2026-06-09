import { APP_NAME, DIFFICULTY_CONFIG, GRID_SIZE_OPTIONS, GAME_MODES, getPuzzleKeyUTC } from "./config.js?v=daily-r1";
import {
  isBoardSolved,
  toggleCellAndNeighbours,
} from "./board.js";
import { generateSolvablePuzzle } from "./puzzleGenerator.js";
import { solveBoard } from "./solver.js";
import { createInitialState } from "./state.js";
import {
  loadLocalStats,
  saveLocalStats,
  updateStatsAfterSolve,
} from "./storage.js";
import { createTimer } from "./timer.js";
import {
  bindModalHandlers,
  hideWinModal,
  renderBoard,
  renderModeToggle,
  renderStats,
  setStatusText,
  showToast,
  showWinModal,
} from "./ui.js?v=daily-r1";
// import { ensurePlayer, submitScore } from "./scoreSubmission.js"; // leaderboard disabled for launch
import { playInkTransition, resetInkTransition } from "./inkTransition.js?v=r3";
import { createOnboarding } from "./onboarding.js?v=r14";
import { createRitualMenu } from "./ritualMenu.js?v=r1";
import { playSound, isSoundEnabled, toggleSound, initSounds } from "./sound.js";

const state = createInitialState();
const gameTimer = createTimer();
const onboarding = createOnboarding({ onExit: exitOnboarding });
const ritualMenu = createRitualMenu({
  isLocked: isRitualMenuLocked,
  onReplayFirstLight: replayFirstLight,
  onBlocked: () => showToast("Finish or forfeit the Daily Challenge first."),
});

const elements = {
  gridSizeButtons: document.querySelectorAll("[data-grid-size]"),
  difficultyButtons: document.querySelectorAll("[data-difficulty]"),
  actionButtons: document.querySelectorAll("[data-action]"),
};

function renderGame(animCtx = null) {
  document.title = APP_NAME;
  const onboardingActive = onboarding.isActive();
  const board = document.querySelector("#board");
  const dailyOverlay = document.querySelector("#daily-overlay");
  const modeToggle = document.querySelector("#mode-toggle-btn");

  if (onboardingActive) {
    // First Light owns the board frame until it exits. Avoid building the live
    // puzzle or showing Daily controls during the first visit.
    if (board) board.hidden = true;
    if (dailyOverlay) dailyOverlay.hidden = true;
  } else {
    if (board) board.hidden = false;
    renderBoard(state, { onCellClick: handleCellClick }, animCtx);
  }
  if (modeToggle) modeToggle.hidden = onboardingActive;
  renderStats(state);
  renderModeToggle(state);
  ritualMenu.sync();
}

function startNewPuzzle() {
  resetInkTransition();
  hideWinModal();
  const puzzle = generateSolvablePuzzle(state.gridSize, state.difficulty, DIFFICULTY_CONFIG);

  state.board = puzzle.board;
  state.initialBoard = [...state.board];
  state.generatedMoveCount = puzzle.appliedMoves.length;
  resetLifecycle();
  updateSolutionInfo();
  state.initialSolutionMoveCount = state.solutionMoveCount;
}

function resetCurrentPuzzle() {
  resetInkTransition();
  hideWinModal();
  state.board = [...state.initialBoard];
  resetLifecycle();
  updateSolutionInfo();
  state.initialSolutionMoveCount = state.solutionMoveCount;
}

function resetLifecycle() {
  gameTimer.reset();
  state.moves = 0;
  state.started = false;
  state.solved = false;
  state.hintIndex = null;
  state.usedHint = false;
  state.timerSeconds = gameTimer.getSeconds();
}

function handleCellClick(index) {
  if (state.solved) return;
  if (state.gameMode === 'daily' && !state.challengeStarted) return;

  state.hintIndex = null;

  if (!state.started && state.gameMode === 'casual') {
    state.started = true;
    startTimer();
  }

  const prevBoard = [...state.board];
  state.board = toggleCellAndNeighbours(state.board, index, state.gridSize);
  const changedIndices = prevBoard.reduce((acc, v, i) => {
    if (v !== state.board[i]) acc.push(i);
    return acc;
  }, []);

  playSound("tile"); // subtle tap on every valid player move

  state.moves += 1;
  state.solved = isBoardSolved(state.board);

  if (state.solved) {
    gameTimer.stop();
    state.timerSeconds = gameTimer.getSeconds();
    updateLocalStatsAfterSolve();
    // handleScoreSubmission(); // leaderboard disabled for launch
  }

  updateSolutionInfo();
  renderGame({ clickedIndex: index, changedIndices });

  if (state.solved) {
    playSound("solved"); // dark-wave calm on solve
    playInkTransition(() => showWinModal(state));
  }
}

function updateSolutionInfo() {
  if (isBoardSolved(state.board)) {
    state.solutionMoves = [];
    state.solutionMoveCount = 0;
    return;
  }

  const result = solveBoard(state.board, state.gridSize);

  state.solutionMoves = result?.moveIndexes ?? [];
  state.solutionMoveCount = result?.moveCount ?? null;
}

async function handleScoreSubmission() {
  // Leaderboard opt-in modal comes in Day 3. For now this fires silently to verify DB connectivity.
  // Remove the early return once the nickname modal is in place.
  if (state.usedHint || state.usedSolver) return;

  try {
    // Day 3 replaces "Dev" with the nickname the player enters in the modal.
    const playerId = await ensurePlayer({ nickname: 'Dev' });
    const result = await submitScore({
      playerId,
      nickname: 'Dev',
      gridSize: state.gridSize,
      difficulty: state.difficulty,
      moves: state.moves,
      minMoves: state.initialSolutionMoveCount ?? state.moves,
      timeSecs: state.timerSeconds || 1,
      usedHint: state.usedHint,
      usedSolver: false,
    });
    console.log('[Darkenn] Score submitted:', result.score, result.row);
  } catch (err) {
    console.warn('[Darkenn] Score submission failed (non-fatal):', err.message);
  }
}

function updateLocalStatsAfterSolve() {
  const updatedStats = updateStatsAfterSolve(
    {
      bestMoves: state.bestMoves,
      bestTimes: state.bestTimes,
      totalSolved: state.totalSolved,
    },
    {
      gridSize: state.gridSize,
      difficulty: state.difficulty,
      moves: state.moves,
      timeSeconds: state.timerSeconds,
      usedHint: state.usedHint,
    },
  );

  applyLocalStats(updatedStats);
  saveLocalStats(updatedStats);
}

function applyLocalStats(stats) {
  state.bestMoves = { ...stats.bestMoves };
  state.bestTimes = { ...stats.bestTimes };
  state.totalSolved = stats.totalSolved;
}

function startTimer() {
  gameTimer.start(() => {
    state.timerSeconds = gameTimer.getSeconds();
    renderStats(state);
  });
}

function setGridSize(size) {
  if (!GRID_SIZE_OPTIONS.includes(size)) return;

  state.gridSize = size;
  if (state.gameMode === 'daily') state.challengeStarted = false;
  startNewPuzzle();
  renderGame();
}

function setDifficulty(difficulty) {
  if (!Object.hasOwn(DIFFICULTY_CONFIG, difficulty)) return;

  state.difficulty = difficulty;
  if (state.gameMode === 'daily') state.challengeStarted = false;
  startNewPuzzle();
  renderGame();
}

function handleAction(action) {
  if (onboarding.isActive()) return; // no-op Hint/New Puzzle/Reset during tutorial
  if (action === "new-puzzle") {
    playSound("start");
    if (state.gameMode === 'daily') state.challengeStarted = false;
    startNewPuzzle();
    renderGame();
    return;
  }

  if (action === "reset") {
    resetCurrentPuzzle();
    renderGame();
    return;
  }

  if (action === "hint") {
    showHint();
  }
}

function showHint() {
  if (state.gameMode === 'daily') {
    showToast("Hints are disabled in Daily Challenge");
    return;
  }

  if (state.solved) {
    setStatusText("Already solved");
    return;
  }

  if (state.solutionMoves.length === 0) {
    setStatusText("No hint available");
    return;
  }

  state.hintIndex = state.solutionMoves[0];
  state.usedHint = true;
  // Freeze timer on first hint — hint runs don't count toward personal bests.
  gameTimer.stop();
  state.timerSeconds = gameTimer.getSeconds();
  renderGame();
}

function wireGridSizeButtons() {
  elements.gridSizeButtons.forEach((button) => {
    button.addEventListener("click", () => setGridSize(Number(button.dataset.gridSize)));
  });
}

function wireDifficultyButtons() {
  elements.difficultyButtons.forEach((button) => {
    button.addEventListener("click", () => setDifficulty(button.dataset.difficulty));
  });
}

function wireActionButtons() {
  elements.actionButtons.forEach((button) => {
    button.addEventListener("click", () => handleAction(button.dataset.action));
  });
}

function wireModalButtons() {
  bindModalHandlers({
    onClose: () => {
      hideWinModal();
    },
    onNewPuzzle: () => {
      hideWinModal();
      playSound("start");
      if (state.gameMode === 'daily') state.challengeStarted = false;
      startNewPuzzle();
      renderGame();
    },
    onShare: async () => {
      const shareUrl = new URL(window.location.origin + window.location.pathname);
      shareUrl.searchParams.set("grid", state.gridSize);
      shareUrl.searchParams.set("difficulty", state.difficulty);
      const url = shareUrl.toString();
      const text = `Can you solve a ${state.gridSize}×${state.gridSize} ${state.difficulty} Darkenn puzzle? Turn every light off.`;
      if (navigator.share) {
        try {
          await navigator.share({ title: "Darkenn", text, url });
          return;                                       // native sheet shown — done
        } catch (err) {
          if (err && err.name === "AbortError") return; // user cancelled — no-op
          // any other failure falls through to clipboard
        }
      }
      try {
        await navigator.clipboard.writeText(url);
        showToast("Copied to clipboard");
      } catch {
        /* clipboard blocked (rare) — silently ignore */
      }
    },
  });
}

function applyUrlParams() {
  const params = new URLSearchParams(window.location.search);
  const gridParam = Number(params.get("grid"));
  const diffParam = params.get("difficulty");
  if (GRID_SIZE_OPTIONS.includes(gridParam)) state.gridSize = gridParam;
  if (diffParam && Object.hasOwn(DIFFICULTY_CONFIG, diffParam)) state.difficulty = diffParam;
  // Clean the address bar so params don't linger during play
  if (params.has("grid") || params.has("difficulty")) {
    history.replaceState(null, "", window.location.pathname);
  }
}

function syncPanelHeights() {
  const left = document.querySelector(".control-panel");
  const right = document.querySelector(".info-panel");
  if (!left || !right) return;

  // reset before measuring natural heights
  left.style.minHeight = "";
  right.style.minHeight = "";

  const lr = left.getBoundingClientRect();
  const rr = right.getBoundingClientRect();

  // only equalize when the panels sit side by side (skip the stacked mobile layout)
  const sameRow = Math.abs(lr.top - rr.top) < 6 && Math.round(lr.left) !== Math.round(rr.left);
  if (!sameRow) return;

  const target = Math.max(lr.height, rr.height);
  left.style.minHeight = `${target}px`;
  right.style.minHeight = `${target}px`;
}

function wirePanelHeightSync() {
  syncPanelHeights();
  window.addEventListener("load", syncPanelHeights);
  window.addEventListener("resize", syncPanelHeights);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(syncPanelHeights);
  }
}

function isRitualMenuLocked() {
  return state.gameMode === "daily" && state.dailyStatus === "running";
}

function replayFirstLight() {
  hideWinModal();
  resetInkTransition();
  resetLifecycle();
  onboarding.replay();
  renderGame();
}

function exitOnboarding() {
  playSound("start"); // cave-wind breath as the player enters the game
  const root = document.querySelector("#onboarding-root");
  if (root) root.remove();
  const board = document.querySelector("#board");
  if (board) board.hidden = false;
  // Hand off to a fresh puzzle using the currently selected grid size/difficulty;
  // normal timer behaviour resumes (timer starts on the first real cell click).
  startNewPuzzle();
  renderGame();
}

function wireModeToggle() {
  const btn = document.querySelector('#mode-toggle-btn');
  if (!btn) return;
  btn.addEventListener('click', () => {
    state.gameMode = state.gameMode === 'daily' ? 'casual' : 'daily';
    state.challengeStarted = false;
    if (state.gameMode === 'daily') {
      state.puzzleKey = getPuzzleKeyUTC();
    }
    startNewPuzzle();
    renderGame();
  });
}

function wireStartChallenge() {
  const btn = document.querySelector('#start-challenge-btn');
  if (!btn) return;
  btn.addEventListener('click', () => {
    state.challengeStarted = true;
    state.challengeStartedAt = Date.now();
    state.started = true;
    startTimer();
    renderGame();
  });
}

function wireSoundToggle() {
  const btn = document.querySelector("#sound-toggle");
  if (!btn) return;
  _updateSoundToggleUI(btn);
  btn.addEventListener("click", () => {
    toggleSound();
    _updateSoundToggleUI(btn);
  });
}

function _updateSoundToggleUI(btn) {
  const on = isSoundEnabled();
  btn.setAttribute("aria-label", on ? "Mute sound" : "Unmute sound");
  btn.classList.toggle("is-muted", !on);
}

function init() {
  const showOnboarding = onboarding.shouldShow();

  applyLocalStats(loadLocalStats());
  applyUrlParams();
  startNewPuzzle();
  wireGridSizeButtons();
  wireDifficultyButtons();
  wireActionButtons();
  wireModalButtons();
  wireModeToggle();
  wireStartChallenge();
  wireSoundToggle();
  if (showOnboarding) onboarding.start();
  renderGame();
  wirePanelHeightSync();

  // Preload all audio elements after the first user gesture so the first
  // sound plays instantly without a perceptible delay.
  document.addEventListener("click", initSounds, { once: true });

}

init();
