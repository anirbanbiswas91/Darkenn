import { isBoardSolved } from "./board.js?v=polish-r12";
import { formatTime, formatTimeMs } from "./timer.js?v=polish-r12";
import { getFoldSessionPuzzle, isFoldAxisActive } from "./foldGame.js?v=polish-r12";
import { canFoldSide, foldSide, getFoldView } from "./foldView.js?v=polish-r12";
import { CAMPAIGN_PAGE_SIZE, canSelectCampaignStage, getCampaignSizeStatus } from "./casualCampaign.js?v=polish-r12";
import { createFoldAnimation } from "./foldAnimation.js?v=polish-r12";
import { createLiquidLight } from "./liquidLight.js?v=polish-r12";

const boardElement = document.querySelector("#board");
const foldAnimation = createFoldAnimation(boardElement);
const liquidLight = createLiquidLight(boardElement);
export const cancelLiquidLight = liquidLight.cancel;
export const getWinLeadTime = liquidLight.getWinLeadTime;
const selectedGridSizeElement = document.querySelector("#selected-grid-size");
const selectedDifficultyElement = document.querySelector("#selected-difficulty");
const movesElement = document.querySelector("#moves-value");
const movesLabelElement = document.querySelector("#stats-moves-label");
const timerElement = document.querySelector("#timer-value");
const statsHintUsedElement = document.querySelector("#stats-hint-used");
const parRowElement = document.querySelector("#stats-par-row");
const parValueElement = document.querySelector("#stats-par-value");
const personalStatRows = document.querySelectorAll("[data-personal-stat]");
const solutionMovesElement = document.querySelector("#solution-moves-value");
const bestMovesElement = document.querySelector("#best-moves-value");
const bestTimeElement = document.querySelector("#best-time-value");
const totalSolvedElement = document.querySelector("#total-solved-value");
const leaderboardCardElement = document.querySelector(".leaderboard-card");
const leaderboardListElement = document.querySelector("#leaderboard-list");
const leaderboardPreviewMetric = document.querySelector("#leaderboard-preview-metric");
const winModalElement = document.querySelector("#win-modal");
const winDialogElement = winModalElement?.querySelector(".win-modal");
const winModalCloseButton = document.querySelector("#win-modal-close");
const modalGridSizeElement = document.querySelector("#modal-grid-size");
const modalDifficultyElement = document.querySelector("#modal-difficulty");
const modalDifficultyLabel = document.querySelector("#modal-difficulty-label");
const modalMovesElement = document.querySelector("#modal-moves");
const modalMovesLabel = document.querySelector("#modal-moves-label");
const modalTimeElement = document.querySelector("#modal-time");
const modalNewPuzzleButton = document.querySelector("#modal-new-puzzle");
const modalShareButton = document.querySelector("#modal-share");
const dailySubmitPanelElement = document.querySelector("#daily-submit-panel");
const dailySubmitNicknameElement = document.querySelector("#daily-submit-nickname");
const dailySubmitScoreElement = document.querySelector("#daily-submit-score");
const dailySubmitParElement = document.querySelector("#daily-submit-par");
const dailySubmitRankElement = document.querySelector("#daily-submit-rank");
const toastElement = document.querySelector("#toast");
const toastAnnouncementElement = document.querySelector("#toast-announcement");
const dailyOverlayElement = document.querySelector("#daily-overlay");
const dailyOverlayDetailsElement = document.querySelector("#daily-overlay-details");
const dailyOverlayCopyElement = document.querySelector("#daily-overlay-copy");
const dailyOverlayAuthElement = document.querySelector("#daily-overlay-auth");
const dailyAuthOptionsElement = document.querySelector("#daily-auth-options");
const dailyProfileFormElement = document.querySelector("#daily-profile-form");
const leaderboardNameInputElement = document.querySelector("#leaderboard-name-input");
const dailyProfileErrorElement = document.querySelector("#daily-profile-error");
const playSelectorsElement = document.querySelector("#play-selectors");
const playTypeControl = document.querySelector("#play-type-control");
const puzzleStyleControl = document.querySelector("#puzzle-style-control");
const playTypeButtons = document.querySelectorAll("[data-play-mode]");
const puzzleStyleButtons = document.querySelectorAll("[data-ruleset]");
const dailyReconnectButton = document.querySelector("#daily-resume-connection");
const dailyReplayButton = document.querySelector("#daily-replay-btn");
const dailyRetryButton = document.querySelector("#daily-retry-btn");
const dailyTodayButton = document.querySelector("#daily-today-btn");
const dailySizePicker = document.querySelector("#daily-size-picker");
const dailySizeButtons = dailySizePicker?.querySelectorAll("[data-daily-size]");
const foldSetupElement = document.querySelector("#fold-setup");
const foldSizeButtons = document.querySelectorAll("[data-fold-size]");
const foldPuzzleOptionsElement = document.querySelector("#fold-puzzle-options");
const foldPuzzleRangeElement = document.querySelector("#fold-puzzle-range");
const campaignProgressElement = document.querySelector("#campaign-progress");
const campaignStageTitleElement = document.querySelector("#campaign-stage-title");
const campaignWinNote = document.querySelector("#campaign-win-note");
const foldPageBackButton = document.querySelector("#fold-page-back");
const foldPageNextButton = document.querySelector("#fold-page-next");
const foldActionsElement = document.querySelector("#fold-actions");
const foldBoardCueElement = document.querySelector("#fold-board-cue");
const foldTooltip = document.querySelector("#fold-tooltip");
const foldStatusElement = document.querySelector("#fold-status");
const foldButtons = document.querySelectorAll("[data-fold-axis]");
const newPuzzleButtons = document.querySelectorAll('[data-action="new-puzzle"]');
const resetButtons = document.querySelectorAll('[data-action="reset"]');
const hintButtons = document.querySelectorAll('[data-action="hint"]');
const forfeitModalElement = document.querySelector("#forfeit-modal");
const forfeitDialogElement = forfeitModalElement?.querySelector(".forfeit-modal");
const forfeitContinueButton = document.querySelector("#forfeit-continue-btn");
const forfeitConfirmButton = document.querySelector("#forfeit-confirm-btn");
const forfeitDescriptionElement = forfeitModalElement?.querySelector(".modal-copy p:last-child");
const MODAL_FOCUSABLE_SELECTOR = [
  "button:not([disabled]):not([hidden])",
  "a[href]",
  "input:not([disabled])",
  "[tabindex]:not([tabindex=\"-1\"])",
].join(", ");
const backgroundLandmarks = [
  document.querySelector(".page-header") ?? document.querySelector(".corner-tools"),
  document.querySelector(".app-shell"),
  document.querySelector(".footer-band"),
].filter(Boolean);

function syncBackgroundInert() {
  const modalOpen = Boolean(
    winModalElement?.classList.contains("is-visible")
    || forfeitModalElement?.classList.contains("is-visible"),
  );
  backgroundLandmarks.forEach((el) => {
    el.inert = modalOpen;
  });
}

function getDialogFocusables(dialog) {
  if (!dialog) return [];
  return [...dialog.querySelectorAll(MODAL_FOCUSABLE_SELECTOR)].filter((el) => (
    !el.closest("[hidden]")
    && (typeof getComputedStyle !== "function"
      || (getComputedStyle(el).display !== "none" && getComputedStyle(el).visibility !== "hidden"))
  ));
}

function trapDialogTab(dialog, event) {
  const focusables = getDialogFocusables(dialog);
  if (focusables.length === 0) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const currentIndex = focusables.indexOf(document.activeElement);
  event.preventDefault();
  if (event.shiftKey) {
    (currentIndex <= 0 ? last : focusables[currentIndex - 1]).focus();
  } else {
    (currentIndex === -1 || currentIndex === focusables.length - 1 ? first : focusables[currentIndex + 1]).focus();
  }
}
const leaderboardNumberFormatter = new Intl.NumberFormat("en-US");

// DOM rendering helpers for the current playable Darkenn shell.

let cellNodes = [];
let boardLayoutKey = null;
let renderedFoldBoard = null;
const foldPicker = { game: null, puzzleIndex: -1, size: 4, page: 0, firstIndex: -1, buttons: [], renderKey: "" };
let foldModalFocus = null;
let boardTabCell = null;
let lastProfileInputUser = null;
const FOLD_QUADRANTS = ["bottom right", "bottom left", "top right", "top left"];

export function renderModeToggle(state, { hidden = false } = {}) {
  const playMode = state.gameMode === "daily" ? "daily" : "casual";
  const ruleset = state.ruleset ?? (state.gameMode === "fold" ? "half-light" : "full-light");
  const pending = Boolean(state.dailyStartPending);
  if (playSelectorsElement) playSelectorsElement.hidden = hidden;
  if (leaderboardCardElement) leaderboardCardElement.hidden = hidden || playMode !== "daily";
  document.body.dataset.playView = playMode;
  if (playTypeControl) playTypeControl.dataset.selected = playMode === "daily" ? "right" : "left";
  if (puzzleStyleControl) puzzleStyleControl.dataset.selected = ruleset === "half-light" ? "right" : "left";
  playTypeButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.playMode === playMode));
    button.disabled = pending;
  });
  puzzleStyleButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.ruleset === ruleset));
    button.disabled = pending;
  });
}

function getVisibleFoldGame(state) {
  if (state.gameMode === "fold") return state.foldGame;
  return state.gameMode === "daily" && state.ruleset === "half-light"
    && ["running", "solved"].includes(state.dailyStatus)
    ? state.dailyFoldGame : null;
}

// During a running Daily attempt: New Puzzle becomes "Forfeit Daily" and Reset
// shows an elegant disabled state. Restores normal labels/styles otherwise.
export function renderDailyActionStates(state, { onboardingActive = false } = {}) {
  const isDaily = state.gameMode === "daily";
  const isRunning = isDaily && state.dailyStatus === "running";
  const isPending = isDaily && state.dailyStartPending;
  const rankedDaily = isDaily && Boolean(state.rankedDaily);
  const foldGame = state.gameMode === "fold" ? state.foldGame : null;
  const campaign = foldGame ?? (state.gameMode === "casual" ? state.casualCampaign : null);
  const solved = foldGame?.solved ?? state.solved;
  const canAdvance = campaign && solved && canSelectCampaignStage(campaign.stages, campaign.progress,
    campaign.puzzleIndex + 1, campaign.previewAll);

  if (dailyReconnectButton) {
    dailyReconnectButton.hidden = !(isRunning && state.dailyInputPaused);
    dailyReconnectButton.disabled = Boolean(isPending);
  }
  newPuzzleButtons.forEach((btn) => {
    const label = btn.querySelector('.action-label');
    const showForfeit = isRunning && !(rankedDaily && state.dailyPracticeOnly);
    const nextStage = Boolean(campaign && solved && canAdvance);
    btn.classList.toggle('daily-forfeit-action', showForfeit);
    btn.dataset.icon = showForfeit ? "forfeit" : nextStage ? "next" : "plus";
    if (label) label.textContent = campaign ? "Next Stage" : showForfeit ? "Forfeit Daily"
      : rankedDaily ? "Back to Daily" : "New Puzzle";
    btn.disabled = Boolean(onboardingActive || isPending || (campaign && !canAdvance)
      || (rankedDaily && !isRunning && state.dailyStatus !== "solved"));
    if (showForfeit) {
      btn.setAttribute('aria-label', 'Forfeit Daily Challenge');
    } else {
      btn.removeAttribute('aria-label');
    }
  });

  resetButtons.forEach((btn) => {
    const locked = !onboardingActive && (isRunning || rankedDaily);
    // Keep Daily Reset enabled natively so clicks surface the explanatory toast via aria-disabled.
    btn.disabled = Boolean(onboardingActive || isPending);
    btn.classList.toggle('daily-control-locked', locked);
    if (locked) {
      btn.setAttribute('aria-disabled', 'true');
      btn.setAttribute('title', 'Reset is disabled during Daily Challenge');
      btn.setAttribute('aria-label', 'Reset is disabled during Daily Challenge');
    } else {
      btn.removeAttribute('aria-disabled');
      btn.removeAttribute('title');
      btn.removeAttribute('aria-label');
    }
  });

  // Hints are never available in Daily — keep clickable via aria-disabled so taps explain why.
  hintButtons.forEach((btn) => {
    const locked = !onboardingActive && isDaily;
    const solvedDisable = !isDaily && Boolean((state.gameMode === "casual" && state.solved) || foldGame?.solved);
    btn.disabled = Boolean(onboardingActive || isPending || solvedDisable);
    btn.classList.toggle('daily-control-locked', locked);
    if (locked) {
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

function getRankedLobbyMessage(rankedDaily, historical) {
  if (rankedDaily.status === "loading" || rankedDaily.status === "idle") return "Loading the Daily schedule.";
  if (rankedDaily.status === "unavailable") return rankedDaily.error || "Ranked play is unavailable right now.";
  if (!rankedDaily.rankedOpen && !historical) return "Ranked Daily is closed.";
  if (historical) return "This Daily has closed. You can still play this board in practice.";
  if (rankedDaily.attemptStatus === "running") return `Resume your ${formatGridSize(rankedDaily.gridSize)} ranked attempt.`;
  if (rankedDaily.attemptStatus === "solved") return "Your ranked result has been recorded.";
  if (rankedDaily.attemptStatus === "forfeited") return "Your ranked attempt for this grid has ended.";
  if (rankedDaily.attemptStatus === "expired") return "Your ranked attempt has expired.";
  return "";
}

// Shows the "completed today" summary on the Daily overlay when this exact setup
// has a stored result, and relabels Start Challenge → Play Again.
export function renderDailyResult(state, { hidden = false } = {}) {
  const resultEl = document.querySelector("#daily-overlay-result");
  const startBtn = document.querySelector("#start-challenge-btn");
  const isDailyIdle = state.gameMode === 'daily' && state.dailyStatus === 'idle';
  const historicalLink = isDailyIdle && state.dailyLinkStatus === "historical";
  const rankedDaily = state.gameMode === "daily" ? state.rankedDaily : null;
  const currentAttemptStatus = rankedDaily?.attemptStatus ?? null;
  const rankedReady = rankedDaily?.status === "ready" && Boolean(rankedDaily.challenge);
  const canPracticeSelectedSize = !rankedDaily?.availableSizes
    || rankedDaily.availableSizes.includes(rankedDaily.gridSize);
  const practiceUnavailable = rankedDaily?.status === "unavailable" && Boolean(rankedDaily.date);
  const canRank = isDailyIdle && !historicalLink && rankedReady && rankedDaily.rankedOpen
    && (currentAttemptStatus === null || currentAttemptStatus === "running");
  const signedIn = state.authStatus === "signed-in";
  const profileReady = signedIn && state.profileStatus === "ready";
  const profileLoadError = signedIn && state.profileStatus === "error" && state.profileErrorKind === "load";
  const profilePending =
    signedIn &&
    (state.profileStatus === "loading" ||
      state.profileStatus === "required" ||
      state.profileStatus === "saving" ||
      (state.profileStatus === "error" && !profileLoadError));

  const dateKey = rankedDaily?.serverDate ?? rankedDaily?.date ?? "today";
  if (dailySizePicker) dailySizePicker.hidden = hidden || !isDailyIdle || !rankedDaily;
  dailySizeButtons?.forEach((button) => {
    const size = Number(button.dataset.dailySize);
    const selected = size === rankedDaily?.gridSize;
    const sizeStatus = state.dailySizeStatuses?.[`${dateKey}:${state.ruleset}:${size}`] ?? "";
    button.hidden = size === 8 && state.ruleset !== "half-light";
    button.classList.toggle("is-active", selected);
    button.dataset.dailyStatus = sizeStatus;
    button.setAttribute("aria-pressed", String(selected));
    button.setAttribute("aria-label", `${formatGridSize(size)}${sizeStatus ? `, ${sizeStatus}` : ""}`);
    button.disabled = Boolean(state.dailyStartPending
      || (rankedDaily?.availableSizes && !rankedDaily.availableSizes.includes(size)));
  });

  if (dailyOverlayDetailsElement) {
    const challenge = rankedDaily?.challenge;
    const style = state.ruleset === "half-light" ? "Half Light" : "Full Light";
    const date = challenge?.date ?? rankedDaily?.serverDate ?? rankedDaily?.date;
    const details = rankedDaily ? [style, date, formatGridSize(rankedDaily.gridSize)].filter(Boolean) : [];
    dailyOverlayDetailsElement.textContent = details.join(" · ");
    dailyOverlayDetailsElement.hidden = !isDailyIdle || details.length === 0;
  }
  if (dailyOverlayCopyElement) {
    dailyOverlayCopyElement.textContent = "One ranked attempt per grid each UTC day. Clock starts on reveal; Reset & Hints are disabled.";
    dailyOverlayCopyElement.hidden = !canRank;
  }

  if (resultEl && rankedDaily) {
    const message = isDailyIdle ? getRankedLobbyMessage(rankedDaily, historicalLink) : "";
    if (resultEl.textContent !== message) resultEl.textContent = message;
    resultEl.hidden = !message;
  }
  if (dailyOverlayAuthElement) {
    const authMessage = signedIn
      ? {
        loading: "Loading your leaderboard profile.",
        required: "Choose a leaderboard name before revealing the Daily board.",
        saving: "Saving your leaderboard name.",
        error: profileLoadError ? (state.profileError ?? "Darkenn could not load your leaderboard profile.") : "",
      }[state.profileStatus]
      : {
        loading: "Checking your account before Daily play.",
        "signed-out": "Sign in for official ranking. Darkenn displays only your chosen leaderboard name.",
        error: state.authError ?? "Sign-in did not finish. Your Daily board is still hidden.",
        unavailable: "Account sign-in is not configured yet. Casual play remains available.",
      }[state.authStatus];
    dailyOverlayAuthElement.textContent = authMessage ?? "";
    dailyOverlayAuthElement.hidden = !canRank || !authMessage;
  }
  if (dailyAuthOptionsElement) {
    dailyAuthOptionsElement.hidden =
      !canRank ||
      signedIn ||
      state.authStatus === "loading" ||
      state.authStatus === "unavailable";
  }
  if (dailyProfileFormElement) {
    dailyProfileFormElement.hidden = !canRank || !profilePending;
    const submitBtn = dailyProfileFormElement.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = state.profileStatus === "saving";
  }
  if (leaderboardNameInputElement) {
    leaderboardNameInputElement.disabled = state.profileStatus === "saving";
    if (!signedIn) {
      lastProfileInputUser = null;
      leaderboardNameInputElement.value = "";
    } else if (profilePending) {
      if (lastProfileInputUser !== state.authUserId) {
        lastProfileInputUser = state.authUserId;
        leaderboardNameInputElement.value = state.profileNickname ?? "";
      } else if (state.profileNickname && document.activeElement !== leaderboardNameInputElement) {
        leaderboardNameInputElement.value = state.profileNickname;
      }
    }
  }
  if (dailyProfileErrorElement) {
    const showSaveError = Boolean(state.profileError) && state.profileStatus === "error" && !profileLoadError;
    dailyProfileErrorElement.textContent = showSaveError ? state.profileError : "";
    dailyProfileErrorElement.hidden = !showSaveError;
    if (leaderboardNameInputElement) {
      leaderboardNameInputElement.setAttribute("aria-invalid", showSaveError ? "true" : "false");
      leaderboardNameInputElement.setAttribute(
        "aria-describedby",
        showSaveError ? "leaderboard-name-help daily-profile-error" : "leaderboard-name-help",
      );
    }
  }
  const pending = Boolean(state.dailyStartPending);
  if (startBtn) {
    const rankedLabel = currentAttemptStatus === "running" ? "Resume Challenge" : "Begin Challenge";
    startBtn.hidden = !canRank || !profileReady;
    startBtn.textContent = pending ? "Preparing…" : rankedLabel;
    startBtn.disabled = pending;
  }
  if (dailyReplayButton) {
    const showPracticeButton = Boolean(historicalLink || (isDailyIdle && rankedReady && !canRank && canPracticeSelectedSize));
    dailyReplayButton.hidden = !showPracticeButton;
    dailyReplayButton.textContent = "Practice Board";
    dailyReplayButton.disabled = pending || rankedDaily?.status === "loading" || currentAttemptStatus === "running"
      || !canPracticeSelectedSize || practiceUnavailable;
  }
  const permanentUnavailable = rankedDaily?.errorCode === "wrong_daily_date" || rankedDaily?.errorCode === "challenge_unavailable";
  if (dailyRetryButton) {
    dailyRetryButton.hidden = !isDailyIdle || permanentUnavailable || (rankedDaily?.status !== "unavailable" && !(canRank && profileLoadError));
    dailyRetryButton.disabled = pending;
  }
  if (dailyTodayButton) {
    dailyTodayButton.hidden = !historicalLink && !(isDailyIdle && rankedDaily?.date && rankedDaily.status === "unavailable");
    dailyTodayButton.disabled = pending;
  }
}

function renderFoldPicker(game) {
  const puzzle = game.stages[game.puzzleIndex];
  const changedCampaign = foldPicker.game?.stages !== game.stages;
  if (changedCampaign || foldPicker.puzzleIndex !== game.puzzleIndex) {
    foldPicker.size = puzzle.size;
    const status = getCampaignSizeStatus(game.stages, game.progress, puzzle.size);
    foldPicker.page = Math.floor((game.puzzleIndex - status.first) / CAMPAIGN_PAGE_SIZE);
  }
  if (changedCampaign) {
    foldPicker.firstIndex = -1;
    foldPicker.renderKey = "";
  }
  foldPicker.game = game;
  foldPicker.puzzleIndex = game.puzzleIndex;

  const status = getCampaignSizeStatus(game.stages, game.progress, foldPicker.size);
  const first = status.first + foldPicker.page * CAMPAIGN_PAGE_SIZE;
  if (foldPicker.firstIndex !== first) {
    const page = game.stages.slice(first, Math.min(first + CAMPAIGN_PAGE_SIZE, status.end));
    foldPicker.buttons = page.map((_, offset) => {
      const index = first + offset;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "option-button";
      button.dataset.foldPuzzle = String(index);
      button.textContent = String(index - status.first + 1);
      return button;
    });
    foldPuzzleOptionsElement.replaceChildren(...foldPicker.buttons);
    foldPicker.firstIndex = first;
    foldPuzzleRangeElement.textContent = `Stages ${first - status.first + 1}–${first - status.first + page.length}`;
    foldPicker.renderKey = "";
  }

  const stateKey = `${puzzle.id}:${foldPicker.firstIndex}:${foldPicker.size}:${foldPicker.page}:${game.puzzleIndex}:${game.previewAll}:${Object.keys(game.progress).length}`;
  if (foldPicker.renderKey === stateKey) return;
  foldPicker.renderKey = stateKey;

  foldPicker.buttons.forEach((button, offset) => {
    const index = first + offset;
    const level = game.stages[index];
    const current = index === game.puzzleIndex;
    const completed = Object.hasOwn(game.progress, level.id);
    button.disabled = !canSelectCampaignStage(game.stages, game.progress, index, game.previewAll);
    button.classList.toggle("is-active", current);
    button.classList.toggle("is-complete", completed);
    button.setAttribute("aria-pressed", String(current));
    const status = completed ? ", completed" : button.disabled ? ", locked" : "";
    const title = level.title ? `, ${level.title}` : "";
    button.setAttribute("aria-label", `Stage ${button.textContent}${title}${status}`);
  });
  const sizes = [...new Set(game.stages.map(({ size }) => size))];
  foldSizeButtons.forEach((button, index) => {
    const size = sizes[index];
    const sizeStatus = getCampaignSizeStatus(game.stages, game.progress, size);
    const selected = size === foldPicker.size;
    const playing = size === puzzle.size;
    const complete = sizeStatus.cleared === sizeStatus.end - sizeStatus.first;
    const locked = !sizeStatus.unlocked && !game.previewAll;
    button.dataset.foldSize = String(size);
    button.textContent = formatGridSize(size);
    button.classList.toggle("is-active", selected);
    button.classList.toggle("is-playing", playing);
    button.classList.toggle("is-complete", complete);
    button.classList.toggle("is-locked", locked);
    if (locked) {
      button.title = `Clear ${sizeStatus.remaining || 12} stages on ${formatGridSize(sizeStatus.previousSize)} to unlock`;
    } else {
      button.removeAttribute("title");
    }
    button.setAttribute("aria-label", `${formatGridSize(size)}${playing ? ", active board" : ""}${complete ? ", completed" : locked ? ", locked" : ""}`);
    button.setAttribute("aria-pressed", String(selected));
  });
  if (campaignStageTitleElement) {
    const stageNumber = game.puzzleIndex - status.first + 1;
    if (puzzle.title && foldPicker.size === puzzle.size) {
      campaignStageTitleElement.textContent = `${formatGridSize(puzzle.size)} · Stage ${stageNumber} · ${puzzle.title}`;
      campaignStageTitleElement.hidden = false;
    } else {
      campaignStageTitleElement.textContent = "";
      campaignStageTitleElement.hidden = true;
    }
  }
  const length = status.end - status.first;
  const nextSize = sizes[sizes.indexOf(foldPicker.size) + 1];
  const nextSizeStatus = nextSize ? getCampaignSizeStatus(game.stages, game.progress, nextSize) : null;
  const progressText = !(status.unlocked || game.previewAll)
    ? `${status.remaining || 12} more clears on ${formatGridSize(status.previousSize)} to unlock ${formatGridSize(foldPicker.size)}`
    : foldPicker.size !== puzzle.size
      ? `Playing ${formatGridSize(puzzle.size)} · Pick a ${formatGridSize(foldPicker.size)} stage`
      : nextSizeStatus && !nextSizeStatus.unlocked && !game.previewAll
        ? `${status.cleared} of ${length} cleared · ${nextSizeStatus.remaining} unlocks ${formatGridSize(nextSize)}`
        : `${status.cleared} of ${length} cleared`;
  if (campaignProgressElement && campaignProgressElement.textContent !== progressText) campaignProgressElement.textContent = progressText;
  foldPageBackButton.setAttribute("aria-disabled", String(foldPicker.page === 0));
  foldPageNextButton.setAttribute("aria-disabled", String(first + CAMPAIGN_PAGE_SIZE >= status.end));
}

foldSizeButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const game = foldPicker.game;
    const size = Number(button.dataset.foldSize);
    if (!game || size === foldPicker.size) return;
    foldPicker.size = size;
    const status = getCampaignSizeStatus(game.stages, game.progress, size);
    foldPicker.page = size === game.stages[game.puzzleIndex].size
      ? Math.floor((game.puzzleIndex - status.first) / CAMPAIGN_PAGE_SIZE) : 0;
    renderFoldPicker(game);
  });
});

function turnFoldPage(button, offset) {
  button?.addEventListener("click", () => {
    if (!foldPicker.game || button.getAttribute("aria-disabled") === "true") return;
    foldPicker.page += offset;
    renderFoldPicker(foldPicker.game);
  });
}

turnFoldPage(foldPageBackButton, -1);
turnFoldPage(foldPageNextButton, 1);

// One tooltip for the whole row. Its text is already available to screen readers
// through the button's name and, for unavailable actions, its description.
let foldTooltipTarget = null;
let foldTooltipTimer = 0;
let foldTooltipExitTimer = 0;

function showFoldTooltip(button, { autoHideMs = 0 } = {}) {
  if (!foldTooltip || !button) return;
  if (foldTooltipTimer) {
    clearTimeout(foldTooltipTimer);
    foldTooltipTimer = 0;
  }
  if (foldTooltipExitTimer) {
    clearTimeout(foldTooltipExitTimer);
    foldTooltipExitTimer = 0;
  }
  foldTooltipTarget = button;
  foldTooltip.textContent = button.getAttribute("aria-description") || button.getAttribute("aria-label");
  foldTooltip.dataset.side = button.dataset.foldSide;
  foldTooltip.classList.remove("is-leaving");
  foldTooltip.hidden = false;
  void foldTooltip.offsetWidth;
  foldTooltip.classList.add("is-open");
  if (autoHideMs > 0) {
    foldTooltipTimer = window.setTimeout(() => {
      if (foldTooltipTarget === button) hideFoldTooltip();
    }, autoHideMs);
  }
}

function hideFoldTooltip() {
  if (foldTooltipTimer) {
    clearTimeout(foldTooltipTimer);
    foldTooltipTimer = 0;
  }
  foldTooltipTarget = null;
  if (!foldTooltip || foldTooltip.hidden) return;
  foldTooltip.classList.remove("is-open");
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    foldTooltip.classList.remove("is-leaving");
    foldTooltip.hidden = true;
    return;
  }
  if (foldTooltipExitTimer) clearTimeout(foldTooltipExitTimer);
  foldTooltip.classList.add("is-leaving");
  foldTooltipExitTimer = window.setTimeout(() => {
    foldTooltipExitTimer = 0;
    if (foldTooltip.classList.contains("is-leaving")) {
      foldTooltip.classList.remove("is-leaving");
      foldTooltip.hidden = true;
    }
  }, 115);
}

foldButtons.forEach((button) => {
  button.addEventListener("pointerenter", (event) => {
    if (event.pointerType !== "touch") showFoldTooltip(button);
  });
  button.addEventListener("focus", () => {
    if (button.matches(":focus-visible")) showFoldTooltip(button);
  });
  button.addEventListener("click", () => {
    if (button.getAttribute("aria-disabled") === "true") {
      showFoldTooltip(button, { autoHideMs: 1800 });
    } else if (button.matches(":not(:focus-visible)")) {
      hideFoldTooltip();
    }
  });
  const dismiss = () => {
    if (foldTooltipTarget === button) hideFoldTooltip();
  };
  button.addEventListener("pointerleave", dismiss);
  button.addEventListener("blur", dismiss);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && foldTooltipTarget) hideFoldTooltip();
});

export function renderFoldControls(state, { hidden = false } = {}) {
  const foldGame = hidden ? null : getVisibleFoldGame(state);
  const campaign = state.gameMode === "fold" && Boolean(foldGame);
  const casual = !hidden && state.gameMode === "casual" ? state.casualCampaign : null;
  if (!foldSetupElement || !foldActionsElement) return;
  foldSetupElement.hidden = !(campaign || casual);
  foldActionsElement.hidden = !foldGame;
  if (campaign || casual) renderFoldPicker(campaign ? foldGame : casual);
  else {
    foldPicker.game = null;
    foldPicker.renderKey = "";
  }
  if (!foldGame) {
    if (foldBoardCueElement) foldBoardCueElement.hidden = true;
    return hideFoldTooltip();
  }

  const rules = campaign ? getFoldSessionPuzzle(foldGame) : foldGame;
  const inputPaused = state.gameMode === "daily" && (state.dailyInputPaused || state.dailyStartPending);
  const allDarkFolded = Boolean(!foldGame.solved && isBoardSolved(foldGame.board) && foldGame.orientation !== "none");
  if (foldBoardCueElement) foldBoardCueElement.hidden = !allDarkFolded;

  foldButtons.forEach((button) => {
    const { foldAxis: axis, foldSide: side } = button.dataset;
    const selected = foldSide(foldGame, axis);
    const folded = isFoldAxisActive(foldGame.orientation, axis);
    const active = folded && selected === side;
    const hint = campaign ? foldGame.hint : null;
    const hinted = selected === side && hint?.action === (active ? "unfold" : "fold")
      && (hint.axis ?? foldGame.orientation) === axis;
    const unavailable = inputPaused || !canFoldSide(foldGame, rules, axis, side);
    button.disabled = false;
    button.classList.toggle("is-disabled", unavailable);
    button.setAttribute("aria-disabled", String(unavailable));
    button.classList.toggle("is-active", active);
    button.classList.toggle("is-hinted", hinted);
    button.classList.toggle("is-unfold-ready", Boolean(allDarkFolded && active));
    const verb = active ? "Unfold" : "Fold";
    button.setAttribute("aria-label", `${verb} ${side} side`);
    button.setAttribute("aria-pressed", String(active));
    const reason = inputPaused ? "Daily paused"
      : foldGame.solved ? "Board cleared"
      : !rules.axes.includes(axis) ? "Locked on this stage"
      : folded && !active ? `Unfold ${selected} first`
      : unavailable ? "One fold at a time" : "";
    if (reason) button.setAttribute("aria-description", reason);
    else button.removeAttribute("aria-description");
    if (button === foldTooltipTarget) showFoldTooltip(button);
    if (hinted) button.setAttribute("aria-describedby", "fold-status");
    else button.removeAttribute("aria-describedby");
  });

  const message = (campaign ? getFoldHintMessage(foldGame) : "")
    || (allDarkFolded ? "All lights off. Unfold to finish." : "");
  if (foldStatusElement && foldStatusElement.textContent !== message) foldStatusElement.textContent = message;
}

function getFoldHintMessage(game) {
  const { hint, orientation, size, foldSides } = game;
  if (hint?.action === "unfold") {
    return `Unfold the ${foldSide(game, hint.axis ?? orientation)} side.`;
  }
  if (hint?.action === "fold") {
    return `Fold the ${foldSide(game, hint.axis)} side to set up the next move.`;
  }
  if (hint?.action === "tap") {
    const { columns, stacks, toVisible } = getFoldView(orientation, size, foldSides);
    const index = toVisible(hint.index);
    const row = Math.floor(index / columns) + 1;
    const column = index % columns + 1;
    const tile = stacks[index].length === 1;
    return `Tap the marked ${tile ? "tile" : "stack"} in row ${row}, column ${column}.`;
  }
  return "";
}

export function revealHint() {
  const target = document.querySelector("#board .is-hinted, #fold-actions .is-hinted");
  if (!target) return;

  const { top, bottom } = target.getBoundingClientRect();
  const footer = document.querySelector(".footer-band")?.getBoundingClientRect();
  const visibleBottom = Math.min(window.innerHeight, footer?.height ? footer.top : window.innerHeight);
  if (top >= 8 && bottom <= visibleBottom - 8) return;

  if (document.activeElement?.matches(":focus-visible")) target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
}

export function retriggerHintPulse() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.querySelectorAll("#board .is-hinted, #fold-actions .is-hinted").forEach((element) => {
    element.classList.remove("is-hinted");
    void element.offsetWidth;
    element.classList.add("is-hinted");
  });
}

function triggerKeyboardPress(cell) {
  if (!cell || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  cell.dataset.keyPressUntil = String(Date.now() + 110);
  cell.classList.add("is-key-pressing");
  window.setTimeout(() => {
    if (Number(cell.dataset.keyPressUntil || 0) <= Date.now()) {
      delete cell.dataset.keyPressUntil;
      cell.classList.remove("is-key-pressing");
    }
  }, 115);
}

function renderFoldCell(cell, index, layout, lights, foldGame, isHinted) {
  cell.dataset.slot = String(index);
  const row = Math.floor(index / layout.columns) + 1;
  const column = index % layout.columns + 1;
  const states = lights.map((light) => light ? "on" : "off");
  const layerNames = lights.length === 4 ? FOLD_QUADRANTS : ["back", "front"];
  const description = lights.length === 1 ? `light ${states[0]}`
    : states.map((state, layer) => `${layerNames[layer]} light ${state}`).join(", ");
  cell.setAttribute("aria-label", `Row ${row}, column ${column}, ${description}`);
  cell.setAttribute("aria-pressed", lights.every((light) => light === lights[0]) ? String(Boolean(lights[0])) : "mixed");
  cell.setAttribute("aria-disabled", String(foldGame.solved));
  if (isHinted) cell.setAttribute("aria-describedby", "fold-status");
  else cell.removeAttribute("aria-describedby");
  if (lights.length > 1) {
    cell.classList.add("fold-stack");
    lights.forEach((light, layer) => { cell.children[layer].dataset.lit = String(Boolean(light)); });
  }
}

function wireBoardKeyboard(cell, index, rows, columns, { initialTab = false } = {}) {
  cell.tabIndex = initialTab ? 0 : -1;
  if (initialTab) boardTabCell = cell;
  cell.addEventListener("focus", () => {
    if (boardTabCell && boardTabCell !== cell) boardTabCell.tabIndex = -1;
    cell.tabIndex = 0;
    boardTabCell = cell;
  });
  cell.addEventListener("keydown", (event) => {
    const row = Math.floor(index / columns);
    const column = index % columns;
    const next = {
      ArrowUp: row > 0 ? index - columns : index,
      ArrowDown: row + 1 < rows ? index + columns : index,
      ArrowLeft: column > 0 ? index - 1 : index,
      ArrowRight: column + 1 < columns ? index + 1 : index,
      Home: row * columns,
      End: row * columns + columns - 1,
    }[event.key];
    if (next === undefined || !cellNodes[next] || cellNodes[next].disabled) return;
    event.preventDefault();
    cellNodes[next].focus();
  });
}

export function renderBoard(state, handlers, animCtx = null) {
  const isDaily = state.gameMode === "daily";
  const coverBoard = isDaily && !["running", "solved"].includes(state.dailyStatus);
  const wasCover = Boolean(dailyOverlayElement && !dailyOverlayElement.hidden);
  const prevFocusedCell = boardElement.contains(document.activeElement)
    ? document.activeElement.closest(".board-cell") : null;
  const focusInOverlay = Boolean(dailyOverlayElement?.contains(document.activeElement));
  const foldGame = getVisibleFoldGame(state);
  const layout = foldGame ? getFoldView(foldGame.orientation, foldGame.size, foldGame.foldSides) : null;
  const layoutKey = layout
    ? `fold-${foldGame.size}-${foldGame.orientation}-${layout.rowOffset}-${layout.columnOffset}` : "standard";
  const visibleCells = coverBoard ? [] : layout
    ? layout.stacks.map((stack) => stack.map((index) => foldGame.board[index]))
    : state.board.map((light) => [light]);
  const columns = layout?.columns ?? state.gridSize;
  const rows = layout?.rows ?? state.gridSize;
  const fixedTrack = foldGame?.size % 2 ? Math.ceil(foldGame.size / 2) : 0;
  const needsRebuild = layoutKey !== boardLayoutKey || visibleCells.length !== cellNodes.length;
  const foldAxis = foldGame && needsRebuild ? animCtx?.foldAxis : null;
  const flapSide = foldAxis ? foldSide(foldGame, foldAxis) : null;
  const folding = foldAxis && isFoldAxisActive(foldGame.orientation, foldAxis);

  // A flap must clone the settled logical bulbs. Covered boards keep no light data.
  if (needsRebuild || coverBoard) liquidLight.cancel();
  if (needsRebuild || coverBoard || !foldGame) foldAnimation.cancel();
  renderedFoldBoard = foldGame?.board ?? null;
  const closingFlap = folding ? foldAnimation.capture(foldGame.size, foldAxis, flapSide) : null;

  boardElement.className = "board-grid";
  boardElement.style.setProperty("--grid-size", foldGame?.size ?? state.gridSize);
  boardElement.toggleAttribute("data-fold-fixed-center", fixedTrack > 0);
  if (foldGame) {
    boardElement.dataset.foldLayout = foldGame.orientation;
    boardElement.dataset.foldAxes = (isDaily ? foldGame.axes : getFoldSessionPuzzle(foldGame).axes).join(" ");
  } else {
    delete boardElement.dataset.foldLayout;
    delete boardElement.dataset.foldAxes;
  }

  if (needsRebuild) {
    const restoreSheetIndex = prevFocusedCell?.dataset.sheetIndex != null
      ? Number(prevFocusedCell.dataset.sheetIndex) : null;
    const restoredVisible = restoreSheetIndex === null ? 0
      : layout
        ? Math.max(0, layout.stacks.findIndex((stack) => stack.includes(restoreSheetIndex)))
        : (restoreSheetIndex < visibleCells.length ? restoreSheetIndex : 0);
    boardElement.replaceChildren();
    boardLayoutKey = layoutKey;
    boardTabCell = null;
    cellNodes = visibleCells.map((cellValue, index) => {
      const cell = document.createElement("button");
      cell.type = "button";
      const engineIndex = layout ? layout.toEngine(index) : index;
      const topSheetIndex = layout ? layout.stacks[index][layout.stacks[index].length - 1] : index;
      cell.dataset.sheetIndex = String(topSheetIndex);
      cell.addEventListener("click", (event) => {
        const keyboardClick = event.detail === 0;
        handlers.onCellClick(engineIndex);
        if (keyboardClick) triggerKeyboardPress(cellNodes[index] ?? cell);
      });
      wireBoardKeyboard(cell, index, rows, columns, { initialTab: index === restoredVisible });
      if (layout) {
        const row = layout.rowOffset + Math.floor(index / columns) + 1;
        const column = layout.columnOffset + (index % columns) + 1;
        cell.style.gridRowStart = String(row);
        cell.style.gridColumnStart = String(column);
        if (row === fixedTrack) cell.dataset.foldCenterRow = "";
        if (column === fixedTrack) cell.dataset.foldCenterColumn = "";
        if (cellValue.length > 1) {
          cell.dataset.layers = String(cellValue.length);
          cellValue.forEach(() => {
            const bulb = document.createElement("span");
            bulb.className = "fold-bulb";
            bulb.setAttribute("aria-hidden", "true");
            cell.appendChild(bulb);
          });
        }
      }
      boardElement.appendChild(cell);
      return cell;
    });
    if (restoreSheetIndex !== null) {
      cellNodes[restoredVisible]?.focus({ preventScroll: true });
    }
  }

  const boardSolved = !coverBoard && Boolean(foldGame?.solved ?? (isDaily ? state.dailyStatus === "solved" : state.solved));
  boardElement.dataset.solved = String(boardSolved);

  visibleCells.forEach((cellValue, index) => {
    const cell = cellNodes[index];
    const isOn = cellValue.some(Boolean);
    const isHinted = !isDaily && (foldGame ? foldGame.hint?.action === "tap" && foldGame.hint.index === layout.toEngine(index)
      : index === state.hintIndex);
    const classes = ["board-cell", isOn ? "is-on" : "is-off"];
    if (isHinted) classes.push("is-hinted");
    if (Number(cell.dataset.keyPressUntil || 0) > Date.now()) classes.push("is-key-pressing");
    cell.className = classes.join(" ");
    if (foldGame) {
      renderFoldCell(cell, index, layout, cellValue, foldGame, isHinted);
    } else {
      cell.setAttribute("aria-label", `Cell ${index + 1}, ${isOn ? "on" : "off"}`);
      cell.setAttribute("aria-pressed", String(isOn));
      if (isHinted) cell.setAttribute("aria-describedby", "fold-status");
      else cell.removeAttribute("aria-describedby");
    }
    cell.disabled = isDaily && Boolean(state.dailyInputPaused || state.dailyStartPending);
  });

  if (!foldGame && foldStatusElement) {
    let statusMessage = "";
    if (state.gameMode === "casual" && !coverBoard && state.hintIndex !== null && !state.solved) {
      const row = Math.floor(state.hintIndex / state.gridSize) + 1;
      const column = state.hintIndex % state.gridSize + 1;
      statusMessage = `Tap row ${row}, column ${column}.`;
    }
    if (foldStatusElement.textContent !== statusMessage) foldStatusElement.textContent = statusMessage;
  }

  if (!coverBoard) {
    // Engine taps are indexed from the canonical sheet. Canvas, focus and
    // hints all use the row-major order the player actually sees.
    const tap = layout && animCtx?.changedIndices ? {
      clickedIndex: layout.toVisible(animCtx.clickedIndex),
      changedIndices: animCtx.changedIndices.map(layout.toVisible),
    } : animCtx;
    liquidLight.reconcile({
      tiles: cellNodes, values: visibleCells, columns, rows: layout?.rows ?? columns,
      rowOffset: layout?.rowOffset, columnOffset: layout?.columnOffset,
      size: foldGame?.size ?? state.gridSize, half: Boolean(foldGame),
      folded: Boolean(foldGame && foldGame.orientation !== "none"),
    }, tap);
  }

  if (dailyOverlayElement) {
    boardElement.hidden = coverBoard;
    dailyOverlayElement.hidden = !coverBoard;
    if (wasCover && !coverBoard && (focusInOverlay || document.activeElement === document.body)) {
      cellNodes.find((cell) => !cell.disabled)?.focus({ preventScroll: true });
    } else if (!wasCover && coverBoard && (prevFocusedCell || document.activeElement === document.body)) {
      const target = dailyOverlayElement.querySelector(
        "#start-challenge-btn:not([hidden]):not([disabled]), #daily-replay-btn:not([hidden]):not([disabled]), #leaderboard-name-input:not([disabled]), #daily-auth-options:not([hidden]) button, #daily-retry-btn:not([hidden]):not([disabled]), #daily-today-btn:not([hidden]):not([disabled])",
      );
      if (target && !target.closest("[hidden]")) target.focus({ preventScroll: true });
    }
  }

  if (!foldAxis) return null;
  const flap = folding ? closingFlap : foldAnimation.capture(foldGame.size, foldAxis, flapSide);
  return foldAnimation.play(flap, foldAxis, folding);
}

export function renderStats(state) {
  const foldGame = state.gameMode === "fold" ? state.foldGame : null;
  const campaign = foldGame ?? (state.gameMode === "casual" ? state.casualCampaign : null);
  const rankedDaily = state.gameMode === "daily" ? state.rankedDaily : null;
  const practiceRun = state.dailyPracticeOnly && state.dailyStatus !== "idle";
  if (movesLabelElement) movesLabelElement.textContent = rankedDaily ? "Taps" : "Moves";
  personalStatRows.forEach((row) => { row.hidden = Boolean(rankedDaily); });
  if (parRowElement) parRowElement.hidden = !rankedDaily || !Number.isInteger(rankedDaily.result?.par);

  if (rankedDaily) {
    const challenge = rankedDaily.challenge;
    const attempt = practiceRun ? null : rankedDaily.result;
    if (statsHintUsedElement) statsHintUsedElement.hidden = true;
    selectedGridSizeElement.textContent = challenge ? formatGridSize(challenge.size) : "—";
    selectedDifficultyElement.textContent = challenge?.date ?? "—";
    parValueElement.textContent = String(attempt?.par ?? "—");
    movesElement.textContent = String(state.dailyFoldGame?.moves ?? state.moves);
    timerElement.textContent = attempt ? formatTimeMs(attempt.elapsedMs) : formatTime(state.timerSeconds);
    return;
  }

  if (campaign) {
    const stage = campaign.stages[campaign.puzzleIndex];
    const chapter = getCampaignSizeStatus(campaign.stages, campaign.progress, stage.size);
    selectedGridSizeElement.textContent = formatGridSize(stage.size);
    selectedDifficultyElement.textContent = `Stage ${campaign.puzzleIndex - chapter.first + 1}`;
    movesElement.textContent = String(foldGame?.moves ?? state.moves);
    renderTimerValue(timerElement, formatTime(state.timerSeconds), foldGame?.usedHint ?? state.usedHint);
    solutionMovesElement.textContent = "\u2014";
    bestMovesElement.textContent = String(campaign.progress[stage.id] ?? "\u2014");
    const bestTime = campaign.bestTimes[stage.id];
    bestTimeElement.textContent = bestTime === undefined ? "\u2014" : formatTime(Math.floor(bestTime / 1000));
    totalSolvedElement.textContent = `${Object.keys(campaign.progress).length}/${campaign.stages.length}`;
    return;
  }

  selectedGridSizeElement.textContent = formatGridSize(state.gridSize);
  selectedDifficultyElement.textContent = "—";
  movesElement.textContent = String(state.moves);
  renderTimerValue(timerElement, formatTime(state.timerSeconds), state.usedHint);
}

export function renderTimer(state) {
  if (!timerElement) return;
  const foldGame = state.gameMode === "fold" ? state.foldGame : null;
  const rankedDaily = state.gameMode === "daily" ? state.rankedDaily : null;
  const practiceRun = state.dailyPracticeOnly && state.dailyStatus !== "idle";
  const attempt = rankedDaily && !practiceRun ? rankedDaily.result : null;
  const usedHint = rankedDaily ? false : Boolean(foldGame?.usedHint ?? state.usedHint);
  const display = attempt ? formatTimeMs(attempt.elapsedMs) : formatTime(state.timerSeconds);
  renderTimerValue(timerElement, display, usedHint);
}

function renderTimerValue(element, display, usedHint) {
  if (element === timerElement && statsHintUsedElement) {
    statsHintUsedElement.hidden = !usedHint;
    element.textContent = display;
    return;
  }
  if (!usedHint) {
    element.textContent = display;
    return;
  }

  const label = document.createElement("span");
  label.className = "hint-used-label";
  label.textContent = "Hint used · ";
  element.replaceChildren(label, display);
}

export function setStatusText(text) {
  if (text) showToast(text);
}

export function showWinModal(state) {
  const foldGame = state.gameMode === "fold" ? state.foldGame : null;
  const campaign = foldGame ?? (state.gameMode === "casual" ? state.casualCampaign : null);
  const rankedDaily = state.gameMode === "daily" ? state.rankedDaily : null;
  const rankedResult = state.dailyPracticeOnly ? null : rankedDaily?.result;
  if (modalDifficultyLabel) modalDifficultyLabel.textContent = campaign ? "Stage" : "Date (UTC)";
  if (modalMovesLabel) modalMovesLabel.textContent = rankedDaily ? "Taps" : "Moves";
  const hasNextStage = Boolean(campaign && canSelectCampaignStage(campaign.stages, campaign.progress,
    campaign.puzzleIndex + 1, campaign.previewAll));
  modalNewPuzzleButton.textContent = campaign ? (hasNextStage ? "Next Stage" : "Back to Board") : "Back to Game";
  if (campaignWinNote) {
    const finaleNote = campaign && !hasNextStage && !state.campaignUnlock ? "Final stage complete." : "";
    const note = campaign ? (state.campaignUnlock || finaleNote) : "";
    campaignWinNote.hidden = !note;
    campaignWinNote.textContent = note;
  }

  if (campaign) {
    const stage = campaign.stages[campaign.puzzleIndex];
    const chapter = getCampaignSizeStatus(campaign.stages, campaign.progress, stage.size);
    modalGridSizeElement.textContent = formatGridSize(stage.size);
    modalDifficultyElement.textContent = `${campaign.puzzleIndex - chapter.first + 1}/${chapter.end - chapter.first}`;
    modalMovesElement.textContent = String(foldGame?.moves ?? state.moves);
    renderTimerValue(modalTimeElement, formatTime(state.timerSeconds), foldGame?.usedHint ?? state.usedHint);
  } else {
    const challenge = rankedDaily?.challenge;
    modalGridSizeElement.textContent = formatGridSize(challenge?.size ?? state.gridSize);
    modalDifficultyElement.textContent = challenge?.date ?? "—";
    modalMovesElement.textContent = String(rankedResult?.moves ?? state.dailyFoldGame?.moves ?? state.moves);

    const timeDisplay = rankedDaily
      ? rankedResult ? formatTimeMs(rankedResult.elapsedMs) : formatTime(state.timerSeconds)
      : state.gameMode === "daily"
      ? formatTimeMs(state.timerMs)
      : formatTime(state.timerSeconds);

    renderTimerValue(modalTimeElement, timeDisplay, state.usedHint);
  }

  renderRankedResult(state);

  foldModalFocus = document.activeElement ?? boardElement;
  winModalElement.classList.add("is-visible");
  winModalElement.setAttribute("aria-hidden", "false");
  syncBackgroundInert();
  modalNewPuzzleButton.focus();
}

function renderRankedResult(state) {
  const result = state.dailyPracticeOnly ? null : state.rankedDaily?.result;
  const show = state.gameMode === "daily" && state.dailyStatus === "solved" && result?.status === "solved";
  dailySubmitPanelElement.hidden = !show;
  if (!show) return;

  dailySubmitPanelElement.dataset.status = "accepted";
  dailySubmitNicknameElement.textContent = state.profileNickname ?? "—";
  dailySubmitParElement.textContent = String(result.par);
  dailySubmitRankElement.textContent = result.rank ?? "—";
  dailySubmitScoreElement.textContent = Number.isInteger(result.score)
    ? leaderboardNumberFormatter.format(result.score)
    : "—";
}

export function hideWinModal() {
  winModalElement.classList.remove("is-visible");
  winModalElement.setAttribute("aria-hidden", "true");
  syncBackgroundInert();
  if (!foldModalFocus) return;
  const previousFocus = foldModalFocus;
  foldModalFocus = null;
  const canRestore = previousFocus !== document.body && previousFocus.isConnected &&
    !previousFocus.disabled && previousFocus.getAttribute("aria-disabled") !== "true";
  const fallbackFocus = boardElement.querySelector('.board-cell[tabindex="0"]:not(:disabled), .board-cell:not(:disabled)') ?? boardElement;
  (canRestore ? previousFocus : fallbackFocus).focus({ preventScroll: true });
}

export function bindModalHandlers(handlers) {
  modalNewPuzzleButton.addEventListener("click", handlers.onNewPuzzle);
  if (handlers.onShare) modalShareButton.addEventListener("click", handlers.onShare);
  winModalCloseButton?.addEventListener("click", () => (handlers.onClose ?? hideWinModal)());
  winModalElement?.addEventListener("click", (event) => {
    if (event.target === winModalElement) (handlers.onClose ?? hideWinModal)();
  });
  winModalElement.addEventListener("keydown", (event) => {
    if (!winModalElement.classList.contains("is-visible")) return;
    if (event.key === "Escape") {
      event.preventDefault();
      (handlers.onClose ?? hideWinModal)();
    } else if (event.key === "Tab") {
      trapDialogTab(winDialogElement, event);
    }
  });
}

// ----- Daily forfeit confirmation modal -----

export function showForfeitModal(state) {
  if (!forfeitModalElement) return;
  if (forfeitDescriptionElement) {
    const grid = formatGridSize(state.rankedDaily?.gridSize ?? state.gridSize);
    const style = state.ruleset === "half-light" ? "Half Light" : "Full Light";
    forfeitDescriptionElement.textContent = state.dailyPracticeOnly
      ? "Forfeiting ends this practice run."
      : `Forfeiting ends today’s ranked ${grid} ${style} run. Other grid sizes stay open.`;
  }
  forfeitModalElement.classList.add("is-visible");
  forfeitModalElement.setAttribute("aria-hidden", "false");
  syncBackgroundInert();
  // Default focus to the safe, non-destructive choice.
  forfeitContinueButton?.focus();
}

export function hideForfeitModal() {
  if (!forfeitModalElement) return;
  forfeitModalElement.classList.remove("is-visible");
  forfeitModalElement.setAttribute("aria-hidden", "true");
  syncBackgroundInert();
}

// onContinue = cancel (keep state unchanged); onConfirm = commit the forfeit.
export function bindForfeitHandlers({ onContinue, onConfirm }) {
  forfeitContinueButton?.addEventListener("click", onContinue);
  forfeitConfirmButton?.addEventListener("click", onConfirm);
  // Backdrop click is treated as "Continue" (the safe default).
  forfeitModalElement?.addEventListener("click", (event) => {
    if (event.target === forfeitModalElement) onContinue();
  });
  // Escape cancels and Tab cycles strictly inside the forfeit dialog while open.
  document.addEventListener("keydown", (event) => {
    if (!forfeitModalElement?.classList.contains("is-visible")) return;
    if (event.key === "Escape") {
      event.preventDefault();
      onContinue();
    } else if (event.key === "Tab") {
      trapDialogTab(forfeitDialogElement, event);
    }
  });
}

let toastTimer = null;
export function showToast(message, duration = 2200) {
  const alreadyVisible = toastElement.classList.contains("is-visible");
  toastElement.textContent = message;
  toastElement.classList.add("is-visible");
  if (alreadyVisible) {
    toastElement.classList.remove("is-pulsing");
    void toastElement.offsetWidth;
    toastElement.classList.add("is-pulsing");
  } else {
    toastElement.classList.remove("is-pulsing");
  }
  if (toastAnnouncementElement) {
    toastAnnouncementElement.textContent = "";
    requestAnimationFrame(() => {
      if (toastElement.textContent === message) toastAnnouncementElement.textContent = message;
    });
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastElement.classList.remove("is-visible", "is-pulsing");
    if (toastAnnouncementElement) toastAnnouncementElement.textContent = "";
  }, duration);
}

function formatGridSize(size) {
  return `${size}\u00d7${size}`;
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
  if (Number.isInteger(row.score)) {
    const points = leaderboardNumberFormatter.format(row.score);
    if (Number.isInteger(row.gridSize)) {
      const grid = document.createElement("span");
      grid.className = "lb-grid";
      grid.textContent = ` · ${formatGridSize(row.gridSize)}`;
      score.append(points, grid);
    } else {
      score.textContent = points;
    }
  } else {
    score.textContent = "—";
  }

  item.append(rank, player, score);
  return item;
}

function createLeaderboardPreviewMessage(text) {
  const item = document.createElement("li");
  item.className = "leaderboard-placeholder";
  item.textContent = text;
  return item;
}

export function renderLeaderboardPreview({
  status = "loaded", rows = [], ruleset = null, demo = false,
} = {}) {
  if (!leaderboardListElement) return;

  const rankedLabel = { "full-light": "Full Light Daily", "half-light": "Half Light Daily" }[ruleset];
  if (leaderboardPreviewMetric) leaderboardPreviewMetric.textContent = demo ? "Sample · Grid" : "Score · Grid";
  if (rankedLabel) {
    leaderboardListElement.setAttribute("aria-label", `Top five ${rankedLabel} ${demo ? "sample " : ""}scores`);
  } else {
    leaderboardListElement.setAttribute("aria-label", "Top five all-time players");
  }
  if (status === "loading") {
    if (leaderboardListElement.querySelector(".leaderboard-row")) {
      leaderboardListElement.setAttribute("aria-busy", "true");
      return;
    }
    leaderboardListElement.replaceChildren(createLeaderboardPreviewMessage("Loading rankings."));
    return;
  }

  leaderboardListElement.removeAttribute("aria-busy");
  leaderboardListElement.replaceChildren();

  if (status === "error") {
    leaderboardListElement.appendChild(createLeaderboardPreviewMessage("Rankings unavailable right now."));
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
