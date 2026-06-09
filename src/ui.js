import { getStatsKey } from "./storage.js";
import { formatTime } from "./timer.js";

const boardElement = document.querySelector("#board");
const selectedGridSizeElement = document.querySelector("#selected-grid-size");
const selectedDifficultyElement = document.querySelector("#selected-difficulty");
const movesElement = document.querySelector("#moves-value");
const timerElement = document.querySelector("#timer-value");
const solutionMovesElement = document.querySelector("#solution-moves-value");
const bestMovesElement = document.querySelector("#best-moves-value");
const bestTimeElement = document.querySelector("#best-time-value");
const totalSolvedElement = document.querySelector("#total-solved-value");
const leaderboardContextElement = document.querySelector("#leaderboard-context");
const leaderboardListElement = document.querySelector("#leaderboard-list");
const gridSizeButtons = document.querySelectorAll("[data-grid-size]");
const difficultyButtons = document.querySelectorAll("[data-difficulty]");
const winModalElement = document.querySelector("#win-modal");
const modalGridSizeElement = document.querySelector("#modal-grid-size");
const modalDifficultyElement = document.querySelector("#modal-difficulty");
const modalMovesElement = document.querySelector("#modal-moves");
const modalTimeElement = document.querySelector("#modal-time");
const modalNewPuzzleButton = document.querySelector("#modal-new-puzzle");
const modalShareButton = document.querySelector("#modal-share");
const toastElement = document.querySelector("#toast");
const dailyOverlayElement = document.querySelector("#daily-overlay");
const lotusOrnamentElement = document.querySelector("#lotus-ornament");
const modeOption1Element = document.querySelector("#mode-option-1");
const modeOption2Element = document.querySelector("#mode-option-2");
const lotusModeHelperElement = document.querySelector("#lotus-mode-helper");
const newPuzzleButtons = document.querySelectorAll('[data-action="new-puzzle"]');
const resetButtons = document.querySelectorAll('[data-action="reset"]');
const hintButtons = document.querySelectorAll('[data-action="hint"]');
const forfeitModalElement = document.querySelector("#forfeit-modal");
const forfeitContinueButton = document.querySelector("#forfeit-continue-btn");
const forfeitConfirmButton = document.querySelector("#forfeit-confirm-btn");

// DOM rendering helpers for the current playable Darkenn shell.

let cellNodes = [];
const cellAnimations = new Map();
const STAGGER_MS = 80;
const TOGGLE_DURATION_MS = 180;

// Renders the segmented mode control beneath the lotus across three states:
//   casual           -> [Casual Mode*]  [Daily Challenge]
//   daily idle       -> [Daily Challenge*]  [Casual Mode]
//   daily running    -> [Daily Challenge* (locked)]  [Forfeit Daily]
// Option 1 is always the current mode (selected, no-op); Option 2 is the action.
export function renderModeToggle(state) {
  if (!modeOption1Element || !modeOption2Element) return;
  const isDaily = state.gameMode === 'daily';
  const isRunning = isDaily && state.dailyStatus === 'running';

  // Option 1 — always the currently selected mode.
  modeOption1Element.textContent = isDaily ? 'Daily Challenge' : 'Casual Mode';
  modeOption1Element.classList.add('is-active');
  modeOption1Element.setAttribute('aria-pressed', 'true');
  modeOption1Element.classList.toggle('daily-control-locked', isRunning);

  // Option 2 — the available action (switch mode, or forfeit while running).
  modeOption2Element.classList.remove('is-active');
  modeOption2Element.setAttribute('aria-pressed', 'false');
  modeOption2Element.classList.toggle('is-forfeit', isRunning);
  if (isRunning) {
    modeOption2Element.textContent = 'Forfeit Daily';
    modeOption2Element.setAttribute('aria-label', 'Forfeit Daily Challenge');
  } else if (isDaily) {
    modeOption2Element.textContent = 'Casual Mode';
    modeOption2Element.setAttribute('aria-label', 'Switch to Casual Mode');
  } else {
    modeOption2Element.textContent = 'Daily Challenge';
    modeOption2Element.setAttribute('aria-label', 'Switch to Daily Challenge');
  }

  // Helper line — only shown when it adds meaning.
  if (lotusModeHelperElement) {
    if (isRunning) {
      lotusModeHelperElement.textContent = 'Daily attempt in progress.';
      lotusModeHelperElement.hidden = false;
    } else if (!isDaily) {
      lotusModeHelperElement.textContent = 'Practice freely.';
      lotusModeHelperElement.hidden = false;
    } else {
      lotusModeHelperElement.hidden = true;
    }
  }

  // Lotus is purely decorative — its glow lights up to signal a committed
  // (running) Daily attempt, then settles back when idle/solved/casual.
  if (lotusOrnamentElement) {
    lotusOrnamentElement.classList.toggle('is-committed', isRunning);
  }
}

// During a running Daily attempt: New Puzzle becomes "Forfeit Daily" and Reset
// shows an elegant disabled state. Restores normal labels/styles otherwise.
export function renderDailyActionStates(state) {
  const isRunning = state.gameMode === 'daily' && state.dailyStatus === 'running';

  newPuzzleButtons.forEach((btn) => {
    const label = btn.querySelector('.action-label');
    btn.classList.toggle('daily-forfeit-action', isRunning);
    if (label) label.textContent = isRunning ? 'Forfeit Daily' : 'New Puzzle';
    if (isRunning) {
      btn.setAttribute('aria-label', 'Forfeit Daily Challenge');
    } else {
      btn.removeAttribute('aria-label');
    }
  });

  resetButtons.forEach((btn) => {
    btn.classList.toggle('daily-control-locked', isRunning);
    if (isRunning) {
      btn.setAttribute('aria-disabled', 'true');
      btn.setAttribute('title', 'Reset is disabled during Daily Challenge');
      btn.setAttribute('aria-label', 'Reset is disabled during Daily Challenge');
    } else {
      btn.removeAttribute('aria-disabled');
      btn.removeAttribute('title');
      btn.removeAttribute('aria-label');
    }
  });

  // Hints are never available in Daily — disable the button throughout the mode.
  const isDaily = state.gameMode === 'daily';
  hintButtons.forEach((btn) => {
    btn.classList.toggle('daily-control-locked', isDaily);
    if (isDaily) {
      btn.setAttribute('aria-disabled', 'true');
      btn.setAttribute('title', 'Hints are disabled in Daily Challenge');
      btn.setAttribute('aria-label', 'Hints are disabled in Daily Challenge');
    } else {
      btn.removeAttribute('aria-disabled');
      btn.removeAttribute('title');
      btn.removeAttribute('aria-label');
    }
  });
}

// Daily has a minimum eligible setup (4x4 Medium). Disable the configs that fall
// below it — 3x3 always, and Easy while on 4x4 — the same way Reset is locked.
export function renderDailySetupLocks(state) {
  const isDaily = state.gameMode === 'daily';

  gridSizeButtons.forEach((btn) => {
    const lock = isDaily && Number(btn.dataset.gridSize) === 3;
    btn.classList.toggle('daily-control-locked', lock);
    if (lock) {
      btn.setAttribute('aria-disabled', 'true');
      btn.setAttribute('title', 'Daily Challenge starts at 4×4 Medium');
    } else {
      btn.removeAttribute('aria-disabled');
      btn.removeAttribute('title');
    }
  });

  difficultyButtons.forEach((btn) => {
    const lock = isDaily && state.gridSize === 4 && btn.dataset.difficulty === 'easy';
    btn.classList.toggle('daily-control-locked', lock);
    if (lock) {
      btn.setAttribute('aria-disabled', 'true');
      btn.setAttribute('title', 'Daily Challenge starts at 4×4 Medium');
    } else {
      btn.removeAttribute('aria-disabled');
      btn.removeAttribute('title');
    }
  });
}

export function renderBoard(state, handlers, animCtx = null) {
  const needsRebuild = state.board.length !== cellNodes.length;

  boardElement.className = "board-grid";
  boardElement.style.setProperty("--grid-size", state.gridSize);

  if (needsRebuild) {
    boardElement.replaceChildren();
    cellAnimations.clear();
    cellNodes = state.board.map((_, index) => {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.addEventListener("click", () => handlers.onCellClick(index));
      boardElement.appendChild(cell);
      return cell;
    });
  }

  state.board.forEach((cellValue, index) => {
    const cell = cellNodes[index];
    const isOn = cellValue === 1;
    const isHinted = index === state.hintIndex;
    const classes = ["board-cell", isOn ? "is-on" : "is-off"];
    if (isHinted) classes.push("is-hinted");
    cell.className = classes.join(" ");
    cell.setAttribute("aria-label", `Cell ${index + 1}, ${isOn ? "on" : "off"}`);
    cell.setAttribute("aria-pressed", String(isOn));
  });

  if (!animCtx) {
    cellAnimations.forEach(anim => anim.cancel());
    cellAnimations.clear();
  }

  if (animCtx) {
    const { clickedIndex, changedIndices } = animCtx;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    changedIndices.forEach(cellIndex => {
      const cellEl = cellNodes[cellIndex];
      if (!cellEl) return;

      if (cellAnimations.has(cellIndex)) {
        cellAnimations.get(cellIndex).cancel();
        cellAnimations.delete(cellIndex);
      }

      if (reduced) return;

      const turningOn = state.board[cellIndex] === 1;
      const dist = Math.abs(Math.floor(cellIndex / state.gridSize) - Math.floor(clickedIndex / state.gridSize))
                 + Math.abs((cellIndex % state.gridSize) - (clickedIndex % state.gridSize));
      const delay = dist * STAGGER_MS;

      const keyframes = turningOn
        ? [{ transform: "scale(1)" }, { transform: "scale(1.06)", offset: 0.45 }, { transform: "scale(1)" }]
        : [{ transform: "scale(1)" }, { transform: "scale(0.98)", offset: 0.45 }, { transform: "scale(1)" }];

      const anim = cellEl.animate(keyframes, {
        duration: TOGGLE_DURATION_MS,
        delay,
        easing: "ease-out",
        fill: "none",
      });
      cellAnimations.set(cellIndex, anim);
      anim.onfinish = () => cellAnimations.delete(cellIndex);
      anim.oncancel = () => cellAnimations.delete(cellIndex);
    });
  }

  // Show the daily overlay (hiding the board) only while a Daily attempt is idle —
  // i.e. not yet started. Once running/solved the board stays revealed.
  if (dailyOverlayElement) {
    const showOverlay = state.gameMode === 'daily' && state.dailyStatus === 'idle';
    boardElement.hidden = showOverlay;
    dailyOverlayElement.hidden = !showOverlay;
  }
}

export function renderStats(state) {
  selectedGridSizeElement.textContent = formatGridSize(state.gridSize);
  selectedDifficultyElement.textContent = formatDifficultyName(state.difficulty);
  movesElement.textContent = String(state.moves);
  if (state.usedHint) {
    const label = document.createElement("span");
    label.className = "hint-used-label";
    label.textContent = "hint used";
    timerElement.replaceChildren(label, formatTime(state.timerSeconds));
  } else {
    timerElement.textContent = formatTime(state.timerSeconds);
  }
  solutionMovesElement.textContent = formatSolutionMoveCount(state.solutionMoveCount);
  renderLocalStats(state);
  renderLeaderboard(state);
  updateSelectorStates(state);
}

// Brief status messages for edge cases — currently no-op since the timer card was removed.
export function setStatusText(_text) {}

export function showWinModal(state) {
  modalGridSizeElement.textContent = formatGridSize(state.gridSize);
  modalDifficultyElement.textContent = formatDifficultyName(state.difficulty);
  modalMovesElement.textContent = String(state.moves);
  if (state.usedHint) {
    const label = document.createElement("span");
    label.className = "hint-used-label";
    label.textContent = "hint used";
    modalTimeElement.replaceChildren(label, formatTime(state.timerSeconds));
  } else {
    modalTimeElement.textContent = formatTime(state.timerSeconds);
  }

  winModalElement.classList.add("is-visible");
  winModalElement.setAttribute("aria-hidden", "false");
}

export function hideWinModal() {
  winModalElement.classList.remove("is-visible");
  winModalElement.setAttribute("aria-hidden", "true");
}

export function bindModalHandlers(handlers) {
  modalNewPuzzleButton.addEventListener("click", handlers.onNewPuzzle);
  if (handlers.onShare) modalShareButton.addEventListener("click", handlers.onShare);
}

// ----- Daily forfeit confirmation modal -----

export function showForfeitModal() {
  if (!forfeitModalElement) return;
  forfeitModalElement.classList.add("is-visible");
  forfeitModalElement.setAttribute("aria-hidden", "false");
  // Default focus to the safe, non-destructive choice.
  forfeitContinueButton?.focus();
}

export function hideForfeitModal() {
  if (!forfeitModalElement) return;
  forfeitModalElement.classList.remove("is-visible");
  forfeitModalElement.setAttribute("aria-hidden", "true");
}

// onContinue = cancel (keep state unchanged); onConfirm = commit the forfeit.
export function bindForfeitHandlers({ onContinue, onConfirm }) {
  forfeitContinueButton?.addEventListener("click", onContinue);
  forfeitConfirmButton?.addEventListener("click", onConfirm);
  // Backdrop click is treated as "Continue" (the safe default).
  forfeitModalElement?.addEventListener("click", (event) => {
    if (event.target === forfeitModalElement) onContinue();
  });
  // Escape also cancels, but only while the dialog is open.
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && forfeitModalElement?.classList.contains("is-visible")) {
      onContinue();
    }
  });
}

let toastTimer = null;
export function showToast(message, duration = 2200) {
  toastElement.textContent = message;
  toastElement.classList.add("is-visible");
  toastElement.setAttribute("aria-hidden", "false");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastElement.classList.remove("is-visible");
    toastElement.setAttribute("aria-hidden", "true");
  }, duration);
}

function formatGridSize(size) {
  return `${size}\u00d7${size}`;
}

function formatDifficultyName(difficulty) {
  return difficulty.charAt(0).toUpperCase() + difficulty.slice(1);
}

function formatSolutionMoveCount(solutionMoveCount) {
  return solutionMoveCount === null ? "\u2014" : String(solutionMoveCount);
}

function renderLocalStats(state) {
  const statsKey = getStatsKey(state.gridSize, state.difficulty);
  const bestMoves = state.bestMoves[statsKey];
  const bestTime = state.bestTimes[statsKey];

  bestMovesElement.textContent = bestMoves === undefined ? "\u2014" : String(bestMoves);
  bestTimeElement.textContent = bestTime === undefined ? "\u2014" : formatTime(bestTime);
  totalSolvedElement.textContent = String(state.totalSolved);
}


// Skeleton leaderboard — coming soon state.
// Day 5 will replace with real Supabase data:
//   SELECT nickname, country_code, moves, time_secs FROM scores
//   WHERE grid_size = ? AND difficulty = ?
//   ORDER BY moves ASC, time_secs ASC LIMIT 5
function renderLeaderboard(state) {
  const sizeLabel = `${state.gridSize}×${state.gridSize}`;
  const diffLabel = formatDifficultyName(state.difficulty).toUpperCase();
  leaderboardContextElement.textContent = `${sizeLabel} · ${diffLabel}`;

  // 5 skeleton rows — no fake names, clearly preview-only
  leaderboardListElement.replaceChildren();
  for (let rank = 1; rank <= 3; rank++) {
    const li = document.createElement("li");
    li.className = "leaderboard-row leaderboard-row--skeleton";
    li.setAttribute("aria-hidden", "true");
    const rankEl = document.createElement("span");
    rankEl.className = "lb-rank";
    rankEl.textContent = String(rank);
    const playerEl = document.createElement("span");
    playerEl.className = "lb-player";
    const skelBar = document.createElement("span");
    skelBar.className = "lb-skeleton-bar";
    playerEl.appendChild(skelBar);
    const movesEl = document.createElement("span");
    movesEl.className = "lb-moves";
    movesEl.textContent = "—";
    const timeEl = document.createElement("span");
    timeEl.className = "lb-time";
    timeEl.textContent = "—";
    li.append(rankEl, playerEl, movesEl, timeEl);
    leaderboardListElement.appendChild(li);
  }
}

function updateSelectorStates(state) {
  gridSizeButtons.forEach((button) => {
    const buttonSize = Number(button.dataset.gridSize);
    button.classList.toggle("is-active", buttonSize === state.gridSize);
  });

  difficultyButtons.forEach((button) => {
    button.classList.toggle("is-active", button.dataset.difficulty === state.difficulty);
  });
}
