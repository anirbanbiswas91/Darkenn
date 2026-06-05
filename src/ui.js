import { countLightsOn } from "./board.js";
import { getStatsKey } from "./storage.js";
import { formatTime } from "./timer.js";

const boardElement = document.querySelector("#board");
const selectedGridSizeElement = document.querySelector("#selected-grid-size");
const selectedDifficultyElement = document.querySelector("#selected-difficulty");
const movesElement = document.querySelector("#moves-value");
const timerElement = document.querySelector("#timer-value");
const lightsOnElement = document.querySelector("#lights-on-value");
const solutionMovesElement = document.querySelector("#solution-moves-value");
const bestMovesElement = document.querySelector("#best-moves-value");
const bestTimeElement = document.querySelector("#best-time-value");
const totalSolvedElement = document.querySelector("#total-solved-value");
const timerCenterElement   = document.querySelector("#timer-center-value");
const timerArcElement      = document.querySelector("#timer-arc");
const bestCardMovesElement = document.querySelector("#best-card-moves");
const bestCardTimeElement  = document.querySelector("#best-card-time");
const bestCardNoteElement  = document.querySelector("#best-card-note");
const gridSizeButtons = document.querySelectorAll("[data-grid-size]");
const difficultyButtons = document.querySelectorAll("[data-difficulty]");
const winModalElement = document.querySelector("#win-modal");
const modalGridSizeElement = document.querySelector("#modal-grid-size");
const modalDifficultyElement = document.querySelector("#modal-difficulty");
const modalMovesElement = document.querySelector("#modal-moves");
const modalMinimumMovesElement = document.querySelector("#modal-minimum-moves");
const modalTimeElement = document.querySelector("#modal-time");
const modalRunTypeElement = document.querySelector("#modal-run-type");
const modalCloseButton = document.querySelector("#modal-close");
const modalNewPuzzleButton = document.querySelector("#modal-new-puzzle");

// DOM rendering helpers for the current playable Darkenn shell.

export function renderBoard(state, handlers) {
  boardElement.innerHTML = "";
  boardElement.className = "board-grid";
  boardElement.style.setProperty("--grid-size", state.gridSize);

  state.board.forEach((cellValue, index) => {
    const cell = document.createElement("button");
    const stateClass = cellValue === 1 ? "is-on" : "is-off";
    const hintClass = index === state.hintIndex ? "is-hinted" : "";

    cell.className = `board-cell ${stateClass} ${hintClass}`.trim();
    cell.type = "button";
    cell.setAttribute("aria-label", `Cell ${index + 1}, ${cellValue === 1 ? "on" : "off"}`);
    cell.setAttribute("aria-pressed", String(cellValue === 1));
    cell.addEventListener("click", () => handlers.onCellClick(index));

    boardElement.appendChild(cell);
  });
}

export function renderStats(state) {
  selectedGridSizeElement.textContent = formatGridSize(state.gridSize);
  selectedDifficultyElement.textContent = formatDifficultyName(state.difficulty);
  movesElement.textContent = String(state.moves);
  timerElement.textContent = formatTime(state.timerSeconds);
  lightsOnElement.textContent = String(countLightsOn(state.board));
  solutionMovesElement.textContent = formatSolutionMoveCount(state.solutionMoveCount);
  renderLocalStats(state);
  renderTimerCard(state);
  renderBestCard(state);
  updateSelectorStates(state);
}

// Brief status messages (edge cases like "No hint available") shown in the timer center.
export function setStatusText(text) {
  timerCenterElement.textContent = text;
  timerCenterElement.className = "timer-center is-note";
}

export function showWinModal(state) {
  modalGridSizeElement.textContent = formatGridSize(state.gridSize);
  modalDifficultyElement.textContent = formatDifficultyName(state.difficulty);
  modalMovesElement.textContent = String(state.moves);
  modalMinimumMovesElement.textContent = formatSolutionMoveCount(state.initialSolutionMoveCount);
  modalTimeElement.textContent = formatTime(state.timerSeconds);
  modalRunTypeElement.textContent = state.usedHint ? "Hint Used" : "Clean";

  winModalElement.classList.add("is-visible");
  winModalElement.setAttribute("aria-hidden", "false");
}

export function hideWinModal() {
  winModalElement.classList.remove("is-visible");
  winModalElement.setAttribute("aria-hidden", "true");
}

export function bindModalHandlers(handlers) {
  modalCloseButton.addEventListener("click", handlers.onClose);
  modalNewPuzzleButton.addEventListener("click", handlers.onNewPuzzle);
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

const TIMER_CIRCUMFERENCE = 239; // 2 * π * r=38, rounded
const TIMER_MAX_SECONDS   = 300; // full arc = 5 minutes

function renderTimerCard(state) {
  // SVG elements require setAttribute for class changes — className= is a no-op on SVGElement.
  if (state.usedHint) {
    timerCenterElement.textContent = "Hint";
    timerCenterElement.className = "timer-center is-assisted";
    timerArcElement.setAttribute("class", "timer-ring__arc is-assisted");
    return;
  }

  const fill   = Math.min(state.timerSeconds / TIMER_MAX_SECONDS, 1) * TIMER_CIRCUMFERENCE;
  const offset = TIMER_CIRCUMFERENCE - fill;

  timerArcElement.style.strokeDashoffset = String(offset);
  timerArcElement.setAttribute("class", state.solved ? "timer-ring__arc is-solved" : "timer-ring__arc");

  timerCenterElement.textContent = formatTime(state.timerSeconds);
  timerCenterElement.className   = state.solved ? "timer-center is-solved" : "timer-center";
}

function renderBestCard(state) {
  const statsKey = getStatsKey(state.gridSize, state.difficulty);
  const bestMoves = state.bestMoves[statsKey];
  const bestTime  = state.bestTimes[statsKey];
  const hasBest   = bestMoves !== undefined;

  bestCardMovesElement.textContent = hasBest ? String(bestMoves) : "—";
  bestCardTimeElement.textContent  = hasBest ? formatTime(bestTime) : "—";
  bestCardNoteElement.textContent  = hasBest ? "Personal best" : "Clean runs only";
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
