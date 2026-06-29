import { getStatsKey } from "./storage.js";
import { formatTime, formatTimeMs } from "./timer.js";
import { PLATFORM } from "./config.js?v=crazygames-r1";

// CrazyGames local build: Daily has no sign-in or leaderboard, so the overlay's
// Start Challenge button must be reachable without an auth/profile gate.
const DAILY_LOCAL_ONLY = !PLATFORM.enableOnlineScoreSubmission;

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
const dailySubmitPanelElement = document.querySelector("#daily-submit-panel");
const dailySubmitStatusElement = document.querySelector("#daily-submit-status");
const dailySubmitMessageElement = document.querySelector("#daily-submit-message");
const dailySubmitResultElement = document.querySelector("#daily-submit-result");
const dailySubmitNicknameElement = document.querySelector("#daily-submit-nickname");
const dailySubmitMovesElement = document.querySelector("#daily-submit-moves");
const dailySubmitTimeElement = document.querySelector("#daily-submit-time");
const dailySubmitScoreElement = document.querySelector("#daily-submit-score");
const dailySubmitRetryButton = document.querySelector("#daily-submit-retry");
const toastElement = document.querySelector("#toast");
const dailyOverlayElement = document.querySelector("#daily-overlay");
const dailyOverlayAuthElement = document.querySelector("#daily-overlay-auth");
const dailyAuthOptionsElement = document.querySelector("#daily-auth-options");
const dailyProfileFormElement = document.querySelector("#daily-profile-form");
const leaderboardNameInputElement = document.querySelector("#leaderboard-name-input");
const dailyProfileErrorElement = document.querySelector("#daily-profile-error");
const lotusOrnamentElement = document.querySelector("#lotus-ornament");
const lotusModeSwitcherElement = document.querySelector("#lotus-mode-control");
const modeOption1Element = document.querySelector("#mode-option-1");
const modeOption2Element = document.querySelector("#mode-option-2");
const newPuzzleButtons = document.querySelectorAll('[data-action="new-puzzle"]');
const resetButtons = document.querySelectorAll('[data-action="reset"]');
const hintButtons = document.querySelectorAll('[data-action="hint"]');
const forfeitModalElement = document.querySelector("#forfeit-modal");
const forfeitContinueButton = document.querySelector("#forfeit-continue-btn");
const forfeitConfirmButton = document.querySelector("#forfeit-confirm-btn");
const forfeitDescriptionElement = forfeitModalElement?.querySelector(".modal-copy p:last-child");
const leaderboardNumberFormatter = new Intl.NumberFormat("en-US");

// DOM rendering helpers for the current playable Darkenn shell.

let cellNodes = [];
const cellAnimations = new Map();
const STAGGER_MS = 80;
const TOGGLE_DURATION_MS = 180;

// Renders the slider mode control beneath the lotus across three states:
//   casual        -> (Casual Mode) | Daily Challenge  [pill on left]
//   daily idle    -> Casual Mode | (Daily Challenge)  [pill on right]
//   daily running -> Forfeit Daily | (Daily Challenge) [pill on right; left slot is forfeit action]
// The pill slides left↔right; labels are fixed except left slot becomes "Forfeit Daily" when running.
export function renderModeToggle(state) {
  if (!modeOption1Element || !modeOption2Element) return;
  const isDaily = state.gameMode === 'daily';
  const isRunning = isDaily && state.dailyStatus === 'running';

  // Slide the pill: left for casual, right for daily (any daily status).
  if (lotusModeSwitcherElement) {
    lotusModeSwitcherElement.dataset.selected = isDaily ? 'right' : 'left';
  }

  // Option 1 (left slot): "Casual Mode" normally; "Forfeit Daily" when a run is active.
  if (isRunning) {
    modeOption1Element.textContent = 'Forfeit Daily';
    modeOption1Element.classList.add('is-forfeit');
    modeOption1Element.setAttribute('aria-label', 'Forfeit Daily Challenge');
    modeOption1Element.setAttribute('aria-pressed', 'false');
  } else {
    modeOption1Element.textContent = 'Casual Mode';
    modeOption1Element.classList.remove('is-forfeit');
    modeOption1Element.removeAttribute('aria-label');
    modeOption1Element.setAttribute('aria-pressed', String(!isDaily));
  }

  // Option 2 (right slot): always "Daily Challenge".
  modeOption2Element.textContent = 'Daily Challenge';
  modeOption2Element.classList.remove('is-forfeit');
  modeOption2Element.setAttribute('aria-pressed', String(isDaily));
  modeOption2Element.removeAttribute('aria-label');

  // Lotus: dark shadow on committed run, normal otherwise.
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

// Shows the "completed today" summary on the Daily overlay when this exact setup
// has a stored result, and relabels Start Challenge → Play Again.
export function renderDailyResult(state) {
  const resultEl = document.querySelector("#daily-overlay-result");
  const startBtn = document.querySelector("#start-challenge-btn");
  const isDailyIdle = state.gameMode === 'daily' && state.dailyStatus === 'idle';
  const historicalLink = isDailyIdle && state.dailyLinkStatus === "historical";
  const completed = isDailyIdle && Boolean(state.dailyResult?.completed);
  const practiceOnly =
    isDailyIdle &&
    Boolean(state.dailyPracticeOnly || state.dailyResult?.officialRevealConsumed);
  const signedIn = state.authStatus === "signed-in";
  const profileReady = signedIn && state.profileStatus === "ready";
  const profilePending =
    signedIn &&
    (state.profileStatus === "loading" ||
      state.profileStatus === "required" ||
      state.profileStatus === "saving" ||
      state.profileStatus === "error");

  if (resultEl) {
    const messages = [];
    if (historicalLink) {
      messages.push("That Daily has ended. Open today's Daily for official ranking.");
    }
    if (completed && state.dailyResult.bestMoves != null) {
      messages.push(
        `Completed today. Best ${state.dailyResult.bestMoves} moves in ${formatTimeMs(state.dailyResult.bestTimeMs)}.`,
      );
    }
    if (practiceOnly && !DAILY_LOCAL_ONLY) {
      messages.push("Practice run. Today's official attempt has already been revealed.");
    }

    if (messages.length > 0) {
      resultEl.textContent = messages.join(" ");
      resultEl.hidden = false;
    } else {
      resultEl.hidden = true;
    }
  }
  if (DAILY_LOCAL_ONLY) {
    // Local build: no auth/profile surfaces in the Daily overlay (also CSS-hidden).
    if (dailyOverlayAuthElement) dailyOverlayAuthElement.hidden = true;
    if (dailyAuthOptionsElement) dailyAuthOptionsElement.hidden = true;
    if (dailyProfileFormElement) dailyProfileFormElement.hidden = true;
    if (startBtn) {
      startBtn.hidden = historicalLink;
      startBtn.disabled = Boolean(state.dailyStartPending);
      startBtn.classList.toggle("is-disabled", Boolean(state.dailyStartPending));
      startBtn.setAttribute("aria-disabled", state.dailyStartPending ? "true" : "false");
      startBtn.textContent = state.dailyStartPending
        ? "Preparing..."
        : (completed ? "Play Again" : "Start Challenge");
    }
    return;
  }
  if (dailyOverlayAuthElement) {
    const authMessage = signedIn
      ? {
        loading: "Loading your leaderboard profile.",
        required: "Choose a leaderboard name before revealing the Daily board.",
        saving: "Saving your leaderboard name.",
        error: "",
      }[state.profileStatus]
      : {
        loading: "Checking your account before Daily play.",
        "signed-out": "Sign in for official ranking. Darkenn displays only your chosen leaderboard name.",
        error: state.authError ?? "Sign-in did not finish. Your Daily board is still hidden.",
        unavailable: "Account sign-in is not configured yet. Casual play remains available.",
      }[state.authStatus];
    dailyOverlayAuthElement.textContent = authMessage ?? "";
    dailyOverlayAuthElement.hidden = historicalLink || !authMessage || !isDailyIdle;
  }
  if (dailyAuthOptionsElement) {
    dailyAuthOptionsElement.hidden =
      !isDailyIdle ||
      historicalLink ||
      signedIn ||
      state.authStatus === "loading" ||
      state.authStatus === "unavailable";
  }
  if (dailyProfileFormElement) {
    dailyProfileFormElement.hidden = historicalLink || !isDailyIdle || !profilePending;
  }
  if (leaderboardNameInputElement && profilePending && document.activeElement !== leaderboardNameInputElement) {
    leaderboardNameInputElement.value = state.profileNickname ?? "";
  }
  if (dailyProfileErrorElement) {
    dailyProfileErrorElement.textContent = state.profileError ?? "";
    dailyProfileErrorElement.hidden = !state.profileError || state.profileStatus !== "error";
  }
  if (startBtn) {
    startBtn.hidden = historicalLink || !profileReady;
    if (profileReady) {
      let startLabel = "Start Challenge";
      if (state.dailyStartPending) {
        startLabel = "Preparing...";
      } else if (practiceOnly) {
        startLabel = "Start Practice";
      } else if (completed) {
        startLabel = "Play Again";
      }
      startBtn.textContent = startLabel;
      startBtn.disabled = Boolean(state.dailyStartPending);
      startBtn.classList.toggle("is-disabled", Boolean(state.dailyStartPending));
      startBtn.setAttribute("aria-disabled", state.dailyStartPending ? "true" : "false");
    } else {
      startBtn.disabled = false;
      startBtn.classList.add("is-disabled");
      startBtn.setAttribute("aria-disabled", "true");
    }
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

  const timeDisplay = state.gameMode === 'daily'
    ? formatTimeMs(state.timerMs)
    : formatTime(state.timerSeconds);

  if (state.usedHint) {
    const label = document.createElement("span");
    label.className = "hint-used-label";
    label.textContent = "hint used";
    modalTimeElement.replaceChildren(label, timeDisplay);
  } else {
    modalTimeElement.textContent = timeDisplay;
  }

  renderDailySubmissionPanel(state);

  winModalElement.classList.add("is-visible");
  winModalElement.setAttribute("aria-hidden", "false");
}

export function renderDailySubmissionPanel(state) {
  if (!dailySubmitPanelElement) return;

  const isDailySolve = state.gameMode === "daily" && state.dailyStatus === "solved";
  const status = state.dailySubmissionStatus ?? "idle";
  const showPanel =
    isDailySolve &&
    !["idle", "skipped"].includes(status);

  dailySubmitPanelElement.hidden = !showPanel;
  if (!showPanel) return;

  dailySubmitPanelElement.dataset.status = status;
  dailySubmitStatusElement.textContent = getDailySubmissionTitle(status);
  const message = getDailySubmissionMessage(status, state.dailySubmissionError);
  dailySubmitMessageElement.textContent = message;
  dailySubmitMessageElement.hidden = message.length === 0;

  const result = state.dailySubmissionResult;
  const hasResult = Boolean(result);
  dailySubmitResultElement.hidden = !hasResult;
  if (hasResult) {
    dailySubmitNicknameElement.textContent = result.nickname ?? "-";
    dailySubmitMovesElement.textContent = String(result.moves ?? "-");
    dailySubmitTimeElement.textContent = Number.isInteger(result.timeMs)
      ? formatTimeMs(result.timeMs)
      : "-";
    dailySubmitScoreElement.textContent = result.score == null
      ? "-"
      : String(result.score);
  }

  dailySubmitRetryButton.hidden = status !== "retryable-error";
}

export function hideWinModal() {
  winModalElement.classList.remove("is-visible");
  winModalElement.setAttribute("aria-hidden", "true");
}

export function bindModalHandlers(handlers) {
  modalNewPuzzleButton.addEventListener("click", handlers.onNewPuzzle);
  if (handlers.onShare) modalShareButton.addEventListener("click", handlers.onShare);
  if (handlers.onRetryDailySubmit) {
    dailySubmitRetryButton?.addEventListener("click", handlers.onRetryDailySubmit);
  }
}

function getDailySubmissionTitle(status) {
  if (status === "ready") return "Daily leaderboard ready";
  if (status === "submitting") return "Submitting official result";
  if (status === "accepted") return "Official result accepted";
  if (status === "already-accepted") return "Official result already accepted";
  if (status === "retryable-error") return "Submission paused";
  if (status === "rejected") return "Submission not accepted";
  return "Daily leaderboard";
}

function getDailySubmissionMessage(status, error) {
  if (status === "ready") return "Darkenn is preparing your official result.";
  if (status === "submitting") return "Validating your solve securely.";
  if (status === "accepted") return "";
  if (status === "already-accepted") return "This result was already recorded safely.";
  if (status === "retryable-error") return error ?? "Network issue. Your result is preserved here for retry.";
  if (status === "rejected") return error ?? "The validator rejected this submission.";
  return "";
}

// ----- Daily forfeit confirmation modal -----

export function showForfeitModal(state) {
  if (!forfeitModalElement) return;
  if (forfeitDescriptionElement) {
    forfeitDescriptionElement.textContent = state.dailyPracticeOnly
      ? "Forfeiting ends this practice run."
      : "Forfeiting ends today's leaderboard-eligible run.";
  }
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


// MVP leaderboard entry point. TODO: Reintroduce grid/difficulty filters after
// the leaderboard has enough entries to make filtering useful.
function renderLeaderboard() {
  if (leaderboardContextElement) {
    leaderboardContextElement.textContent = "Hall of Calm";
  }
}

function createLeaderboardPreviewRow(row, index) {
  const item = document.createElement("li");
  item.className = "leaderboard-row";

  const rank = document.createElement("span");
  rank.className = "lb-rank";
  rank.textContent = String(row.rankPosition ?? index + 1);

  const player = document.createElement("span");
  player.className = "lb-player";
  player.textContent = row.nickname ?? "Unknown";

  const score = document.createElement("span");
  score.className = "lb-score";
  score.textContent = Number.isInteger(row.score)
    ? leaderboardNumberFormatter.format(row.score)
    : "\u2014";

  item.append(rank, player, score);
  return item;
}

function createLeaderboardPreviewMessage(text) {
  const item = document.createElement("li");
  item.className = "leaderboard-placeholder";
  item.textContent = text;
  return item;
}

export function renderLeaderboardPreview({ status = "loaded", rows = [] } = {}) {
  if (!leaderboardListElement) return;

  leaderboardListElement.replaceChildren();

  if (status === "loading") {
    leaderboardListElement.appendChild(createLeaderboardPreviewMessage("Loading rankings."));
    return;
  }

  if (status === "error") {
    leaderboardListElement.appendChild(createLeaderboardPreviewMessage("Rankings are resting."));
    return;
  }

  if (!Array.isArray(rows) || rows.length === 0) {
    leaderboardListElement.appendChild(createLeaderboardPreviewMessage("No official scores yet."));
    return;
  }

  rows.slice(0, 5).forEach((row, index) => {
    leaderboardListElement.appendChild(createLeaderboardPreviewRow(row, index));
  });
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
