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
const modeToggleBtnElement = document.querySelector("#mode-toggle-btn");
const modeToggleLabelElement = document.querySelector("#mode-toggle-label");
const boardCaptionElement = document.querySelector("#board-caption");

// DOM rendering helpers for the current playable Darkenn shell.

let cellNodes = [];
const cellAnimations = new Map();
const STAGGER_MS = 80;
const TOGGLE_DURATION_MS = 180;

export function renderModeToggle(state) {
  if (!modeToggleBtnElement || !modeToggleLabelElement) return;
  const isDaily = state.gameMode === 'daily';
  modeToggleBtnElement.classList.toggle('is-daily', isDaily);
  modeToggleLabelElement.textContent = isDaily ? 'Daily Challenge' : 'Casual';
  modeToggleBtnElement.setAttribute('aria-label',
    isDaily
      ? 'Daily Challenge mode — click to switch to Casual'
      : 'Casual mode — click to switch to Daily Challenge'
  );
  if (boardCaptionElement) {
    boardCaptionElement.textContent = isDaily
      ? 'Same puzzle. Same day. One clean run.'
      : 'With each move, bring calm to the dark.';
  }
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

  // Show daily overlay (hiding the board) when challenge has not been started yet.
  if (dailyOverlayElement) {
    const showOverlay = state.gameMode === 'daily' && !state.challengeStarted;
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
