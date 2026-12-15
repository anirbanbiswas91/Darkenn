import { APP_NAME } from "./config.js?v=polish-feedback-r1";
import {
  isBoardSolved,
  toggleCellAndNeighbours,
} from "./board.js?v=polish-feedback-r1";
import { createAuthIntent } from "./authIntent.js?v=polish-feedback-r1";
import { SUPABASE_AUTH_CONFIG, isGoogleIdentityConfigured } from "./authConfig.js?v=polish-feedback-r1";
import { AUTH_PROVIDERS, createAuthSession } from "./authSession.js?v=polish-feedback-r1";
import { createGoogleNoncePair, renderGoogleSignInButton } from "./googleIdentity.js?v=polish-feedback-r1";
import { createPlayerProfileService, validateNickname } from "./playerProfile.js?v=polish-feedback-r1";
import { createLeaderboardService } from "./leaderboardService.js?v=polish-feedback-r1";
import { getDemoLeaderboard } from "./demoLeaderboard.js?v=polish-feedback-r1";
import {
  buildCampaignSharePayload,
  buildRankedDailySharePayload,
  parseRankedDailyLink,
} from "./share.js?v=polish-feedback-r1";
import { createRankedDailyService, FULL_LIGHT, HALF_LIGHT, isRankedRuleset } from "./rankedDaily.js?v=polish-feedback-r1";
import { createRankedDailyGame } from "./rankedDailyGame.js?v=polish-feedback-r1";
import {
  applyFoldTap,
  getAffectedStacks,
  getFoldSessionPuzzle,
  isLocalFoldPreview,
  loadFoldCampaign,
  resetFoldPuzzle,
  selectFoldPuzzle,
  toggleFoldAxis,
} from "./foldGame.js?v=polish-feedback-r1";
import { getSessionHint } from "./foldHints.js?v=polish-feedback-r1";
import {
  canSelectCampaignStage, discardPrelaunchProgress, getCampaignResumeIndex, getCampaignSizeStatus, getCampaignUnlock,
  loadCampaignSave, recordCampaignClear, saveCampaign,
} from "./casualCampaign.js?v=polish-feedback-r1";
import { FULL_LIGHT_CAMPAIGN } from "./fullLightCampaign.js?v=polish-feedback-r1";
import { wireFoldGestures } from "./foldInput.js?v=polish-feedback-r1";
import { canFoldSide } from "./foldView.js?v=polish-feedback-r1";
import { solveBoard } from "./solver.js?v=polish-feedback-r1";
import { createInitialState } from "./state.js?v=polish-feedback-r1";
import { createTimer } from "./timer.js?v=polish-feedback-r1";
import {
  bindModalHandlers,
  bindForfeitHandlers,
  cancelLiquidLight,
  getWinLeadTime,
  hideWinModal,
  showForfeitModal,
  hideForfeitModal,
  renderBoard,
  revealHint,
  retriggerHintPulse,
  renderModeToggle,
  renderDailyActionStates,
  renderDailyResult,
  renderFoldControls,
  renderLeaderboardPreview,
  renderStats,
  renderTimer,
  showToast,
  showWinModal,
} from "./ui.js?v=polish-feedback-r1";
import { playInkTransition, resetInkTransition } from "./inkTransition.js?v=polish-feedback-r1";
import { createOnboarding } from "./onboarding.js?v=polish-feedback-r1";
import { createRitualMenu } from "./ritualMenu.js?v=polish-feedback-r1";
import { playSound, isSoundEnabled, toggleSound, initSounds } from "./sound.js?v=polish-feedback-r1";

const state = createInitialState();
const localFoldPreview = isLocalFoldPreview(window.location);
discardPrelaunchProgress();
const fullCampaignSave = loadCampaignSave(FULL_LIGHT, FULL_LIGHT_CAMPAIGN);
state.casualCampaign = {
  ...fullCampaignSave,
  stages: FULL_LIGHT_CAMPAIGN,
  puzzleIndex: getCampaignResumeIndex(FULL_LIGHT_CAMPAIGN, fullCampaignSave, localFoldPreview),
  previewAll: localFoldPreview,
};
const gameTimer = createTimer();
const onboarding = createOnboarding({ onExit: exitOnboarding });
const authSession = createAuthSession({
  onChange: handleAuthStateChange,
});
const playerProfile = createPlayerProfileService({
  getClient: () => authSession.getClient(),
});
const leaderboardService = createLeaderboardService({
  getClient: () => authSession.getClient(),
});
const rankedDaily = createRankedDailyGame({
  state,
  request: createRankedDailyService({ getClient: () => authSession.getClient() }),
  render: renderGame,
  reset: () => {
    resetInkTransition();
    hideWinModal();
    resetLifecycle();
  },
  clock: {
    start: (seconds) => {
      gameTimer.reset();
      state.timerSeconds = seconds;
      state.timerMs = seconds * 1000;
      startTimer(state.timerMs);
    },
    stop: (seconds) => {
      const elapsedMs = gameTimer.stop();
      state.timerSeconds = seconds ?? Math.floor(elapsedMs / 1000);
      state.timerMs = seconds == null ? elapsedMs : seconds * 1000;
    },
  },
  sound: playSound,
  message: showToast,
  win: () => {
    const lobby = state.rankedDaily;
    // A ranked receipt may arrive partway through the drain or after it settled.
    scheduleWinReveal(() => {
      if (lobby === state.rankedDaily && state.dailyStatus === "solved" && !onboarding.isActive()) showWinModal(state);
    }, getWinLeadTime());
  },
  onResult: () => { void loadLeaderboardPreview({ force: true }); },
  onProfileRequired: loadPlayerProfile,
  onLobbyChange() {
    syncModeUrl();
    void loadLeaderboardPreview();
  },
});
const AUTH_POPUP_FEATURES = "popup=yes,width=520,height=720,menubar=no,toolbar=no,location=yes,status=no,scrollbars=yes,resizable=yes";
const ritualMenu = createRitualMenu({
  isLocked: isRitualMenuLocked,
  getAuthState: () => ({
    status: state.authStatus,
    userId: state.authUserId,
  }),
  getRuleset: () => state.ruleset,
  onReplayFirstLight: replayFirstLight,
  onContinueWithGoogle: () => {
    if (state.gameMode !== "daily") {
      setModeSelection("daily", state.ruleset);
      showToast("Daily Challenge opened — sign in below to join the rankings.");
    } else {
      showToast("Sign in using Google or Twitch below.");
    }
  },
  onSignOut: signOut,
  onAuthUnavailable: () => {
    showToast(state.authError ?? "Account sign-in is temporarily unavailable.");
  },
  onBlocked: () => showToast(state.dailyStartPending
    ? "Wait for the Daily Challenge to start."
    : "Finish or forfeit the Daily Challenge first."),
  onAboutClose: () => {
    const pending = deferredWin;
    deferredWin = null;
    pending?.();
  },
});

// Retain the requested navigation and its focus target until the decision is made.
let pendingForfeit = null;
let deferredWin = null;
let profileRequestVersion = 0;
let leaderboardPreviewRequestVersion = 0;
let loadedPreviewKey = null;
let googleButtonRenderKey = null;
let authInitPromise = null;
let authPopup = null;
let authPopupModeRevision = null;
let authRevision = 0;
let modeRevision = 0;
let cancelFoldGesture = () => {};
let casualSession = null;
const lastDailySelection = {
  dateByRuleset: { "full-light": null, "half-light": null },
  gridSizeByRuleset: { "full-light": 4, "half-light": 4 },
};

const CASUAL_SESSION_FIELDS = [
  "gridSize", "board", "initialBoard", "moves", "started", "solved", "hintIndex",
  "usedHint", "timerSeconds", "timerMs", "solutionMoves", "solutionMoveCount",
];

function isDailyRunning() {
  return state.gameMode === "daily" && state.dailyStatus === "running";
}

function needsRankedForfeit() {
  return state.gameMode === "daily" && !state.dailyPracticeOnly && (isDailyRunning()
    || (state.dailyStatus === "idle" && state.rankedDaily?.attemptStatus === "running"
      && state.dailyLinkStatus !== "historical"));
}

function applyAuthSnapshot(snapshot) {
  if (state.authStatus !== snapshot.status || state.authUserId !== snapshot.userId) {
    authRevision += 1;
  }
  state.authStatus = snapshot.status;
  state.authUserId = snapshot.userId;
  state.authProviders = Array.isArray(snapshot.providers) ? [...snapshot.providers] : [];
  state.authActiveProvider = snapshot.activeProvider ?? null;
  state.authError = snapshot.error;
}

function clearProfileState() {
  profileRequestVersion += 1;
  state.profileStatus = "unknown";
  state.profileNickname = null;
  state.profileError = null;
  state.profileErrorKind = null;
}

async function loadLeaderboardPreview({ force = false } = {}) {
  const requestVersion = ++leaderboardPreviewRequestVersion;
  const ruleset = state.ruleset;
  const lobby = state.gameMode === "daily" ? state.rankedDaily : null;
  const demoRows = getDemoLeaderboard(window.location, { ruleset, limit: 5 });
  const params = new URLSearchParams({ ruleset });
  const linkDate = lobby?.serverDate ?? lobby?.date;
  if (linkDate) params.set("date", linkDate);
  if (lobby?.gridSize) params.set("size", String(lobby.gridSize));
  if (new URLSearchParams(window.location.search).get("preview") === "off") params.set("preview", "off");
  document.querySelector("#leaderboard-trigger")?.setAttribute("href", `leaderboard.html?${params}`);

  const previewKey = `${ruleset}:${demoRows ? "demo" : "live"}`;
  if (!force && loadedPreviewKey === previewKey) return;

  if (demoRows) {
    loadedPreviewKey = previewKey;
    renderLeaderboardPreview({ rows: demoRows, ruleset, demo: true });
    return;
  }
  renderLeaderboardPreview({ status: "loading", ruleset });

  const result = await leaderboardService.loadRankedLeaderboard({ ruleset, limit: 5 });
  if (requestVersion !== leaderboardPreviewRequestVersion || state.ruleset !== ruleset) return;

  if (!result.ok) {
    renderLeaderboardPreview({ status: "error", ruleset });
    return;
  }

  loadedPreviewKey = previewKey;
  renderLeaderboardPreview({ rows: result.rows, ruleset });
}

function applyProfileResult(result, errorKind = "load") {
  state.profileStatus = result.status;
  state.profileNickname = result.profile?.nickname ?? null;
  state.profileError = result.error ?? null;
  state.profileErrorKind = result.status === "error" ? errorKind : null;
}

async function loadPlayerProfile() {
  if (state.authStatus !== "signed-in" || !state.authUserId) {
    clearProfileState();
    return;
  }

  const requestVersion = ++profileRequestVersion;
  state.profileStatus = "loading";
  state.profileError = null;
  state.profileErrorKind = null;
  renderGame();

  const result = await playerProfile.loadOwnProfile();
  if (requestVersion !== profileRequestVersion) return;

  applyProfileResult(result, "load");
  renderGame();
  const focusCell = document.querySelector('#board:not([hidden]) .board-cell[tabindex="0"]:not(:disabled), #board:not([hidden]) .board-cell:not(:disabled)');
  if (focusCell) {
    focusCell.focus({ preventScroll: true });
  } else {
    const lobbyCta = document.querySelector(
      "#daily-overlay:not([hidden]) button:not([hidden]):not([disabled]), #daily-overlay:not([hidden]) input:not([disabled])",
    );
    lobbyCta?.focus({ preventScroll: true });
  }
}

async function saveLeaderboardName(nickname) {
  if (state.authStatus !== "signed-in" || !state.authUserId) {
    showToast("Sign in before choosing a leaderboard name.");
    return;
  }

  const validation = validateNickname(nickname);
  if (!validation.ok) {
    state.profileStatus = "error";
    state.profileError = validation.error;
    state.profileErrorKind = "save";
    renderGame();
    return;
  }

  const requestVersion = ++profileRequestVersion;
  state.profileStatus = "saving";
  state.profileError = null;
  state.profileErrorKind = null;
  renderGame();

  const result = await playerProfile.createOwnProfile({
    userId: state.authUserId,
    nickname: validation.value,
  });
  if (requestVersion !== profileRequestVersion) return;

  applyProfileResult(result, "save");
  renderGame();
  if (result.status === "ready") {
    showToast("Leaderboard name saved.");
  }
}

function handleAuthStateChange(snapshot) {
  const previousUser = state.authUserId;
  applyAuthSnapshot(snapshot);
  if (snapshot.status === "signed-in") {
    loadPlayerProfile();
  } else {
    clearProfileState();
  }

  if (state.rankedDaily && previousUser !== state.authUserId) {
    if (isDailyRunning() && !state.dailyPracticeOnly) rankedDaily.leaveRun();
    else void rankedDaily.refresh();
  }

  renderGame();
  const focusCell = document.querySelector('#board:not([hidden]) .board-cell[tabindex="0"]:not(:disabled), #board:not([hidden]) .board-cell:not(:disabled)');
  if (focusCell) {
    focusCell.focus({ preventScroll: true });
  } else {
    const lobbyCta = document.querySelector(
      "#daily-overlay:not([hidden]) button:not([hidden]):not([disabled]), #daily-overlay:not([hidden]) input:not([disabled])",
    );
    lobbyCta?.focus({ preventScroll: true });
  }
}

function restoreAuthIntent(intent, revision) {
  if (intent?.mode !== "daily" || revision !== modeRevision || state.gameMode === "fold"
    || state.dailyStartPending || isDailyRunning()) return false;

  if (state.gameMode === "casual") retainCasualSession();
  state.gameMode = "daily";
  state.ruleset = isRankedRuleset(intent.ruleset) ? intent.ruleset : FULL_LIGHT;
  rankedDaily.enter(intent.date, intent.gridSize);
  syncModeUrl();
  void rankedDaily.refresh();
  return true;
}

function toastSignedIn(duration = 3600) {
  const ready = state.profileStatus === "ready" && state.profileNickname;
  showToast(
    ready ? `Signed in as ${state.profileNickname}.` : "Signed in. Choose a leaderboard name before starting Daily.",
    duration,
  );
}

function hasOAuthUrlResponse(locationLike) {
  if (!locationLike?.search) return false;
  const searchParams = new URLSearchParams(locationLike.search);
  return ["code", "error", "error_code", "error_description"].some((key) => searchParams.has(key));
}

function hasPersistedSupabaseSession(storageKey) {
  if (!storageKey) return false;
  try {
    return Boolean(window.localStorage?.getItem(storageKey));
  } catch {
    return false;
  }
}

function initializeAuth() {
  if (authInitPromise) return authInitPromise;
  const revision = modeRevision;
  authInitPromise = (async () => {
    const result = await authSession.initialize();
    applyAuthSnapshot(result.snapshot);
    if (result.snapshot.status === "signed-in") {
      await loadPlayerProfile();
    } else {
      clearProfileState();
    }

    if (result.snapshot.status === "signed-in" && restoreAuthIntent(result.intent, revision)) {
      toastSignedIn(3200);
      void loadLeaderboardPreview();
      return;
    }

    if (result.snapshot.status === "error") {
      showToast(result.snapshot.error, 3600);
    }
    renderGame();
    if (state.rankedDaily) void rankedDaily.refresh();
    void loadLeaderboardPreview();
  })();
  return authInitPromise;
}

async function refreshAuthAfterPopup(revision) {
  const result = await authSession.refreshFromStorage();
  applyAuthSnapshot(result.snapshot);
  if (result.snapshot.status === "signed-in") {
    await loadPlayerProfile();
  } else {
    clearProfileState();
  }

  if (result.snapshot.status === "signed-in" && restoreAuthIntent(result.intent, revision)) {
    toastSignedIn(3600);
    return;
  }

  if (result.snapshot.status === "error") {
    showToast(result.snapshot.error, 3600);
  }
  renderGame();
  if (state.rankedDaily) void rankedDaily.refresh();
}

function createCurrentAuthIntent() {
  if (state.rankedDaily) {
    return createAuthIntent({ mode: "daily", ruleset: state.ruleset,
      date: state.rankedDaily.date ?? state.rankedDaily.serverDate,
      gridSize: state.rankedDaily.gridSize,
      returnPath: window.location.pathname });
  }
  return null;
}

async function handleGoogleCredential({ credential, nonce }) {
  if (state.authStatus === "loading") {
    showToast("Checking your account.");
    return;
  }

  const revision = modeRevision;
  const result = await authSession.signInWithGoogleIdToken({
    credential,
    nonce,
    intent: createCurrentAuthIntent(),
  });
  if (!result.ok) {
    showToast(result.error, 3600);
    return;
  }

  applyAuthSnapshot(result.snapshot);
  await loadPlayerProfile();
  const restored = restoreAuthIntent(result.intent, revision);
  if (restored) toastSignedIn(3600);
  else showToast(state.profileStatus === "ready" && state.profileNickname ? `Signed in as ${state.profileNickname}.` : "Signed in.", 3600);
}

async function beginTwitchSignIn() {
  if (!authInitPromise) {
    state.authStatus = "loading";
    renderGame();
    await initializeAuth();
  }
  if (state.authStatus === "loading") {
    showToast("Checking your account.");
    return;
  }

  authPopup?.close?.();
  const popup = window.open("about:blank", "darkenn-twitch-signin", AUTH_POPUP_FEATURES);
  authPopup = popup;
  authPopupModeRevision = popup ? modeRevision : null;
  if (!popup) {
    showToast("Allow popups to sign in with Twitch.", 3600);
    return;
  }

  try {
    popup.document?.write?.("<p style=\"font-family: sans-serif; padding: 24px;\">Opening Twitch sign-in...</p>");
  } catch {
    // Cross-window access can fail in hardened browsers; the popup URL will still be assigned below.
  }

  const result = await authSession.signInWithProvider(
    AUTH_PROVIDERS.twitch,
    createCurrentAuthIntent(),
    {
      callbackPath: "/auth-callback.html",
      skipBrowserRedirect: true,
    },
  );
  if (authPopup !== popup) return;

  if (!result.ok) {
    authPopup?.close?.();
    authPopup = null;
    authPopupModeRevision = null;
    showToast(result.error, 3600);
    return;
  }

  if (!result.url) {
    authPopup?.close?.();
    authPopup = null;
    authPopupModeRevision = null;
    showToast("Twitch sign-in could not open. Please try again.", 3600);
    return;
  }

  popup.location.href = result.url;
}

async function signOut() {
  if (state.dailyStartPending) return;
  if (isDailyRunning()) {
    showToast("Finish or forfeit the Daily Challenge first.");
    return;
  }

  const result = await authSession.signOut();
  if (!result.ok) {
    showToast(result.error, 3600);
    return;
  }

  showToast("Signed out.");
}

const elements = {
  actionButtons: document.querySelectorAll("[data-action]"),
};

function renderGame(animCtx = null) {
  document.title = APP_NAME;
  const onboardingActive = onboarding.isActive();
  document.body.dataset.onboarding = onboardingActive ? "active" : "idle";
  const board = document.querySelector("#board");
  const dailyOverlay = document.querySelector("#daily-overlay");
  const lotusContainer = document.querySelector("#lotus-container");
  let foldMotion = null;

  if (onboardingActive) {
    // First Light owns the board frame until it exits. Avoid building the live
    // puzzle or showing Daily controls during the first visit.
    if (board) board.hidden = true;
    if (dailyOverlay) dailyOverlay.hidden = true;
  } else {
    if (board) board.hidden = false;
    foldMotion = renderBoard(state, { onCellClick: handleCellClick }, animCtx);
  }
  if (lotusContainer) lotusContainer.hidden = onboardingActive;
  const shellState = onboardingActive ? { ...state, gameMode: "casual" } : state;
  renderStats(shellState);
  renderModeToggle(state, { hidden: onboardingActive });
  renderFoldControls(state, { hidden: onboardingActive });
  renderDailyActionStates(shellState, { onboardingActive });
  renderDailyResult(state, { hidden: onboardingActive });
  ritualMenu.sync();
  syncGoogleSignInButton();
  return foldMotion;
}

async function syncGoogleSignInButton() {
  const container = document.querySelector("#google-signin-button");
  if (!container) return;

  const shouldShow =
    !onboarding.isActive() &&
    state.gameMode === "daily" &&
    state.dailyStatus === "idle" &&
    state.authStatus !== "signed-in" &&
    state.authStatus !== "loading" &&
    state.authStatus !== "unavailable";

  if (!shouldShow) {
    googleButtonRenderKey = null;
    container.replaceChildren();
    return;
  }

  if (!isGoogleIdentityConfigured(SUPABASE_AUTH_CONFIG)) {
    googleButtonRenderKey = "unavailable";
    container.textContent = "Google sign-in unavailable";
    return;
  }

  const renderKey = state.authStatus;
  if (googleButtonRenderKey === renderKey) return;
  googleButtonRenderKey = renderKey;
  container.textContent = "";

  try {
    const nonce = await createGoogleNoncePair();
    if (googleButtonRenderKey !== renderKey) return;
    await renderGoogleSignInButton({
      container,
      clientId: SUPABASE_AUTH_CONFIG.googleClientId,
      nonce,
      onCredential: handleGoogleCredential,
    });
  } catch {
    if (googleButtonRenderKey === renderKey) {
      container.textContent = "Google sign-in unavailable";
    }
  }
}

function startNewPuzzle() {
  if (state.gameMode !== "casual") return;
  resetInkTransition();
  hideWinModal();
  const stage = FULL_LIGHT_CAMPAIGN[state.casualCampaign.puzzleIndex];
  state.gridSize = stage.size;
  state.board = [...stage.initialBoard];
  state.initialBoard = [...stage.initialBoard];
  resetLifecycle();
}

function resetCurrentPuzzle() {
  resetInkTransition();
  hideWinModal();
  state.board = [...state.initialBoard];
  resetLifecycle();
}

function resetLifecycle() {
  cancelLiquidLight();
  gameTimer.reset();
  state.moves = 0;
  state.started = false;
  state.solved = false;
  state.hintIndex = null;
  state.campaignUnlock = "";
  state.usedHint = false;
  state.solutionMoves = [];
  state.solutionMoveCount = null;
  state.timerSeconds = 0;
  state.timerMs = 0;
  state.dailyStartPending = false;
  state.dailyAttemptId = null;
}

function handleCellClick(index) {
  if (onboarding.isActive()) return;
  if (state.rankedDaily) {
    rankedDaily.act({ type: "tap", index });
    return;
  }
  if (state.gameMode === "fold") {
    tapFoldCell(index);
    return;
  }
  if (state.solved || !Number.isInteger(index) || index < 0 || index >= state.board.length) return;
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

  state.moves++;
  state.solutionMoves = [];
  state.solutionMoveCount = null;
  state.solved = isBoardSolved(state.board);
  if (state.solved) {
    stopTimerForStats();
    saveFullLightClear();
  }
  renderGame({ clickedIndex: index, changedIndices });

  if (state.solved) {
    playSound("solved"); // dark-wave calm on solve
    const solvedBoard = state.board;
    const solvedMode = state.gameMode;
    scheduleWinReveal(() => {
      if (state.gameMode === solvedMode && state.board === solvedBoard && state.solved && !onboarding.isActive()) {
        showWinModal(state);
      }
    }, getWinLeadTime());
  }
}

function scheduleWinReveal(showFn, leadTime) {
  const trigger = () => {
    if (ritualMenu.isAboutOpen?.()) {
      deferredWin = trigger;
      return;
    }
    playInkTransition(() => {
      if (ritualMenu.isAboutOpen?.()) {
        deferredWin = () => playInkTransition(showFn, 0);
        return;
      }
      showFn();
    }, leadTime);
  };
  trigger();
}

function updateFoldGame(next, animCtx = null) {
  if (next === state.foldGame) return;
  const justSolved = next.solved && !state.foldGame.solved;
  let run = next;
  if (justSolved) {
    stopTimerForStats();
    run = { ...next, elapsedMs: state.timerMs };
    const before = state.foldGame;
    const clear = recordCampaignClear(run.stages, before, run.puzzleIndex, {
      moves: run.moves, usedHint: run.usedHint, timeMs: state.timerMs, allowAnyStage: run.previewAll,
    });
    const saved = saveCampaign(HALF_LIGHT, run.stages, clear);
    run = { ...run, ...saved };
    state.campaignUnlock = getCampaignUnlock(run.stages, run.progress, before.progress, run.puzzleIndex);
  }
  state.foldGame = run;
  const foldMotion = renderGame(animCtx);

  if (justSolved) {
    if (!animCtx?.foldAxis) playSound("solved");
    const isCurrentRun = () => state.gameMode === "fold" && state.foldGame === run && !onboarding.isActive();
    const showFoldWin = () => {
      if (!isCurrentRun()) return;
      if (animCtx?.foldAxis) playSound("solved");
      scheduleWinReveal(() => {
        if (isCurrentRun()) showWinModal(state);
      }, animCtx?.foldAxis ? 0 : getWinLeadTime());
    };
    if (foldMotion) void foldMotion.then(showFoldWin);
    else showFoldWin();
  }
}

function tapFoldCell(index) {
  const game = state.foldGame;
  const next = applyFoldTap(game, index);
  if (next === game) return;

  if (game.moves === 0 && !game.usedHint) startTimer();
  playSound("tile");
  updateFoldGame(next, {
    clickedIndex: index,
    changedIndices: getAffectedStacks(index, game.orientation, game.size),
  });
}

function changeFold(axis, side) {
  const daily = state.gameMode === "daily";
  const game = daily ? state.dailyFoldGame : state.gameMode === "fold" ? state.foldGame : null;
  if (!game || onboarding.isActive() || !canFoldSide(game, daily ? game : getFoldSessionPuzzle(game), axis, side)) return;
  if (daily) {
    playSound("fold");
    rankedDaily.act({ type: "fold", axis }, side);
    return;
  }
  const next = toggleFoldAxis(game, axis);
  if (next === game) return;
  playSound("fold");
  updateFoldGame({ ...next, foldSides: { ...game.foldSides, [axis]: side } }, { foldAxis: axis });
}

function showFoldPuzzle(next, { focus = false } = {}) {
  if (next === state.foldGame) return;
  cancelFoldGesture();
  resetInkTransition();
  hideWinModal();
  resetLifecycle();
  state.foldGame = next;
  if (!next.previewAll) {
    const saved = saveCampaign(HALF_LIGHT, next.stages, { ...next, activeId: getFoldSessionPuzzle(next).id });
    state.foldGame = { ...next, ...saved };
  }
  syncModeUrl();
  renderGame();
  if (focus) document.querySelector("#board .board-cell")?.focus();
}

function advanceFoldPuzzle() {
  const game = state.foldGame;
  if (!game.solved) return;
  const next = selectFoldPuzzle(game, game.puzzleIndex + 1);
  if (next === game) return;
  showFoldPuzzle(next, { focus: true });
  playSound("start");
}

function saveFullLightClear() {
  const campaign = state.casualCampaign;
  const { puzzleIndex, progress, stages } = campaign;
  const clear = recordCampaignClear(stages, campaign, puzzleIndex, {
    moves: state.moves, usedHint: state.usedHint, timeMs: state.timerMs, allowAnyStage: campaign.previewAll,
  });
  Object.assign(campaign, saveCampaign(FULL_LIGHT, stages, clear));
  state.campaignUnlock = getCampaignUnlock(stages, campaign.progress, progress, puzzleIndex);
}

function showFullLightStage(index) {
  const campaign = state.casualCampaign;
  if (!canSelectCampaignStage(campaign.stages, campaign.progress, index, campaign.previewAll)) return;
  campaign.puzzleIndex = index;
  if (!campaign.previewAll) Object.assign(campaign, saveCampaign(FULL_LIGHT, campaign.stages, {
    ...campaign,
    activeId: campaign.stages[index].id,
  }));
  startNewPuzzle();
  syncModeUrl();
  renderGame();
  document.querySelector("#board .board-cell")?.focus();
}

function handleFoldAction(action) {
  const game = state.foldGame;
  if (action === "new-puzzle") {
    advanceFoldPuzzle();
  } else if (action === "reset") {
    showFoldPuzzle(resetFoldPuzzle(game));
  } else if (action === "hint" && !game.solved) {
    const hint = getSessionHint(game);
    if (!hint) return;
    stopTimerForStats();
    state.foldGame = { ...game, hint, usedHint: true, elapsedMs: state.timerMs };
    renderGame();
    retriggerHintPulse();
    revealHint();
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

function startTimer(elapsedMs = 0) {
  return gameTimer.start(() => {
    state.timerMs = gameTimer.getMs();
    state.timerSeconds = gameTimer.getSeconds();
    renderTimer(state);
  }, elapsedMs);
}

function stopTimerForStats() {
  const elapsedMs = gameTimer.stop();
  state.timerMs = Number.isFinite(elapsedMs) ? Math.round(elapsedMs) : 0;
  state.timerSeconds = Math.floor(state.timerMs / 1000);
}

function pauseFoldTimer() {
  stopTimerForStats();
  state.foldGame = { ...state.foldGame, elapsedMs: state.timerMs };
}

function restoreFoldTimer() {
  const { elapsedMs, moves, solved, usedHint } = state.foldGame;
  state.timerMs = elapsedMs;
  state.timerSeconds = Math.floor(elapsedMs / 1000);
  if (moves > 0 && !solved && !usedHint) startTimer(elapsedMs);
  else gameTimer.restore(elapsedMs);
}

function handleAction(action) {
  if (onboarding.isActive() || state.dailyStartPending) return;
  if (state.gameMode === "fold") {
    handleFoldAction(action);
    return;
  }

  // Daily mode routes the shared controls through the fairness state machine.
  if (state.gameMode === "daily") {
    handleDailyAction(action);
    return;
  }

  if (action === "new-puzzle") {
    if (state.solved) {
      playSound("start");
      showFullLightStage(state.casualCampaign.puzzleIndex + 1);
    }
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

function handleDailyAction(action) {
  if (action === "hint") {
    showHint(); // always toasts "disabled" in Daily
    return;
  }

  if (state.dailyStatus === "running") {
    // New Puzzle is relabeled "Forfeit Daily"; Reset is blocked outright.
    if (action === "new-puzzle") {
      if (state.dailyPracticeOnly && state.rankedDaily) returnToDailyIdle();
      else requestForfeitDaily("new-puzzle", returnToDailyIdle);
    } else if (action === "reset") {
      showToast("Reset is disabled during Daily Challenge");
    }
    return;
  }

  if (state.dailyStatus === "solved") {
    // Either button starts a fresh (hidden) attempt for today.
    returnToDailyIdle();
    return;
  }

  // dailyStatus === 'idle' - today's puzzle is fixed; never regenerate a Daily board.
  if (action === "new-puzzle") {
    showToast("Today's Daily puzzle is fixed.");
  } else if (action === "reset" && state.rankedDaily) {
    showToast("Reset is disabled in Daily Challenge");
  }
}

function showHint() {
  if (state.gameMode === 'daily') {
    showToast("Hints are disabled in Daily Challenge");
    return;
  }

  if (state.solved) {
    showToast("Already solved");
    return;
  }

  updateSolutionInfo();
  if (state.solutionMoves.length === 0) {
    showToast("No hint available");
    return;
  }

  state.hintIndex = state.solutionMoves[0];
  state.usedHint = true;
  // Freeze timer on first hint - hint runs don't count toward personal bests.
  stopTimerForStats();
  renderGame();
  retriggerHintPulse();
  revealHint();
  const focusCell = document.querySelector('#board:not([hidden]) .board-cell[tabindex="0"]:not(:disabled), #board:not([hidden]) .board-cell:not(:disabled)');
  if (focusCell) {
    focusCell.focus({ preventScroll: true });
  } else {
    const lobbyCta = document.querySelector(
      "#daily-overlay:not([hidden]) button:not([hidden]):not([disabled]), #daily-overlay:not([hidden]) input:not([disabled])",
    );
    lobbyCta?.focus({ preventScroll: true });
  }
}

function wireActionButtons() {
  elements.actionButtons.forEach((button) => {
    button.addEventListener("click", () => handleAction(button.dataset.action));
  });
}

function wireFoldControls() {
  document.querySelector("#fold-actions")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-fold-axis]");
    if (button && !button.disabled && button.getAttribute("aria-disabled") !== "true") {
      changeFold(button.dataset.foldAxis, button.dataset.foldSide);
    }
  });
  document.querySelector("#fold-puzzle-options")?.addEventListener("click", (event) => {
    if (state.gameMode === "daily" || onboarding.isActive()) return;
    const button = event.target.closest("[data-fold-puzzle]");
    if (!button || button.disabled) return;
    const index = Number(button.dataset.foldPuzzle);
    if (state.gameMode === "casual") {
      if (index !== state.casualCampaign.puzzleIndex) showFullLightStage(index);
    } else if (index !== state.foldGame.puzzleIndex) {
      showFoldPuzzle(selectFoldPuzzle(state.foldGame, index), { focus: true });
    }
  });
  cancelFoldGesture = wireFoldGestures({
    board: document.querySelector("#board"),
    getOrientation: () => {
      const game = state.gameMode === "fold" ? state.foldGame : state.dailyFoldGame;
      return game && !game.solved && !onboarding.isActive() && !state.dailyInputPaused && !state.dailyStartPending
        ? game.orientation : null;
    },
    getFoldSides: () => (state.gameMode === "fold" ? state.foldGame : state.dailyFoldGame)?.foldSides,
    canStackFolds: () => state.dailyFoldGame?.allowDoubleFold
      ?? Boolean(state.foldGame && getFoldSessionPuzzle(state.foldGame).allowDoubleFold),
    onFold: changeFold,
  });
}

function wireDailyAuthControls() {
  const twitchButton = document.querySelector("#twitch-signin-btn");
  const profileForm = document.querySelector("#daily-profile-form");
  const nicknameInput = document.querySelector("#leaderboard-name-input");

  twitchButton?.addEventListener("click", beginTwitchSignIn);
  profileForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    saveLeaderboardName(nicknameInput?.value ?? "");
  });
}

function createCurrentSharePayload() {
  const base = {
    origin: window.location.origin,
    pathname: window.location.pathname,
  };

  if (state.gameMode === "fold") {
    const game = state.foldGame;
    const stage = getFoldSessionPuzzle(game);
    return buildCampaignSharePayload({ ...base, ruleset: HALF_LIGHT, stage, moves: game.moves });
  }

  if (state.rankedDaily?.challenge) {
    const practiceResult = state.dailyStatus === "solved" && !state.rankedDaily.result
      ? { moves: state.dailyFoldGame?.moves ?? state.moves, elapsedMs: state.timerMs }
      : null;
    return buildRankedDailySharePayload({
      ...base,
      challenge: state.rankedDaily.challenge,
      result: state.rankedDaily.result,
      practiceResult,
    });
  }

  return buildCampaignSharePayload({ ...base, ruleset: FULL_LIGHT,
    stage: state.casualCampaign.stages[state.casualCampaign.puzzleIndex], moves: state.moves });
}

async function shareCurrentPuzzle() {
  const payload = createCurrentSharePayload();

  if (navigator.share) {
    try {
      await navigator.share({
        title: payload.title,
        text: payload.text,
        url: payload.url,
      });
      return;
    } catch (err) {
      if (err && err.name === "AbortError") return;
      // Any other native share failure falls through to clipboard.
    }
  }

  try {
    await navigator.clipboard.writeText(payload.clipboardText);
    showToast("Copied to clipboard");
  } catch {
    showToast("Could not copy — copy the page link from your address bar.", 3200);
  }
}

function wireModalButtons() {
  bindModalHandlers({
    onClose: () => {
      hideWinModal();
      resetInkTransition();
    },
    onNewPuzzle: () => {
      hideWinModal();
      if (state.gameMode === "fold") {
        resetInkTransition();
        if (selectFoldPuzzle(state.foldGame, state.foldGame.puzzleIndex + 1) !== state.foldGame) {
          advanceFoldPuzzle();
        }
        return;
      }
      if (state.gameMode === "daily") {
        resetInkTransition();
        returnToDailyIdle();
        return;
      }
      const nextIndex = state.casualCampaign.puzzleIndex + 1;
      if (canSelectCampaignStage(state.casualCampaign.stages, state.casualCampaign.progress,
        nextIndex, state.casualCampaign.previewAll)) {
        playSound("start");
        showFullLightStage(nextIndex);
      } else {
        resetInkTransition();
      }
    },
    onShare: shareCurrentPuzzle,
  });
}

function applyUrlParams() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("mode") === "fold") {
    state.gameMode = "fold";
    state.ruleset = HALF_LIGHT;
    const requestedStage = params.get("stage");
    state.foldGame = loadFoldCampaign({ previewAll: localFoldPreview, stageId: requestedStage });
    if (requestedStage && state.foldGame.stages.some(({ id }) => id === requestedStage)
      && getFoldSessionPuzzle(state.foldGame).id !== requestedStage) {
      showToast("That stage unlocks after earlier clears — opened your next stage.", 3400);
    }
    syncModeUrl();
    return;
  }
  if (params.get("mode") === "daily") {
    const rankedLink = parseRankedDailyLink(params);
    const retired = ["grid", "difficulty", "generator"].some((key) => params.has(key))
      || (rankedLink?.ruleset === FULL_LIGHT && rankedLink.date && rankedLink.gridSize === undefined);
    state.gameMode = "daily";
    state.ruleset = rankedLink?.ruleset ?? FULL_LIGHT;
    rankedDaily.enter(retired ? null : rankedLink?.date, retired ? undefined : rankedLink?.gridSize);
    if (retired) showToast("That Daily link has expired. Choose a grid for today’s challenge.", 4400);
    syncModeUrl();
    return;
  } else {
    const campaign = state.casualCampaign;
    const stageId = params.get("stage");
    const legacySize = getCampaignSizeStatus(campaign.stages, campaign.progress, Number(params.get("grid")));
    const requested = stageId ? campaign.stages.findIndex(({ id }) => id === stageId) : legacySize?.first;
    if (canSelectCampaignStage(campaign.stages, campaign.progress, requested, campaign.previewAll)) {
      campaign.puzzleIndex = requested;
    } else if (stageId && requested !== -1) {
      showToast("That stage unlocks after earlier clears — opened your next stage.", 3400);
    }
  }

  // Clean the address bar so params don't linger during play.
  if ([...params.keys()].length > 0) {
    syncModeUrl();
  }
}

function syncModeUrl() {
  const { pathname, search } = window.location;
  const params = new URLSearchParams();
  if (state.gameMode === "fold") {
    params.set("mode", "fold");
    params.set("stage", getFoldSessionPuzzle(state.foldGame).id);
    if (state.foldGame.previewAll) params.set("preview", "all");
  } else if (state.rankedDaily) {
    params.set("mode", "daily");
    params.set("ruleset", state.ruleset);
    if (state.rankedDaily.date) params.set("date", state.rankedDaily.date);
    params.set("size", state.rankedDaily.gridSize);
  } else if (state.gameMode === "casual") {
    params.set("stage", state.casualCampaign.stages[state.casualCampaign.puzzleIndex].id);
  }
  if (new URLSearchParams(search).get("preview") === "off") params.set("preview", "off");
  const query = params.size ? `?${params}` : "";
  if (search !== query) history.replaceState(null, "", `${pathname}${query}`);
}

function isRitualMenuLocked() {
  return (isDailyRunning() && !state.dailyPracticeOnly) || state.dailyStartPending;
}

function replayFirstLight() {
  deferredWin = null;
  hideWinModal();
  resetInkTransition();
  if (onboarding.isActive()) {
    onboarding.replay();
    renderGame();
    return;
  }
  if (state.gameMode === "fold") {
    cancelLiquidLight();
    cancelFoldGesture();
    pauseFoldTimer();
  } else if (state.gameMode === "casual") {
    retainCasualSession();
    cancelLiquidLight();
  } else {
    cancelLiquidLight();
  }
  onboarding.replay();
  renderGame();
  const focusCell = document.querySelector('#board:not([hidden]) .board-cell[tabindex="0"]:not(:disabled), #board:not([hidden]) .board-cell:not(:disabled)');
  if (focusCell) {
    focusCell.focus({ preventScroll: true });
  } else {
    const lobbyCta = document.querySelector(
      "#daily-overlay:not([hidden]) button:not([hidden]):not([disabled]), #daily-overlay:not([hidden]) input:not([disabled])",
    );
    lobbyCta?.focus({ preventScroll: true });
  }
}

function exitOnboarding() {
  playSound("start"); // cave-wind breath as the player enters the game
  const root = document.querySelector("#onboarding-root");
  if (root) root.remove();
  const board = document.querySelector("#board");
  if (board) board.hidden = false;
  // Restore any paused session after First Light lets go of the board.
  if (state.gameMode === "fold") {
    restoreFoldTimer();
  } else if (state.gameMode === "casual") {
    if (casualSession) restoreCasualSession();
    else startNewPuzzle();
  }
  renderGame();
  const focusCell = document.querySelector('#board:not([hidden]) .board-cell[tabindex="0"]:not(:disabled), #board:not([hidden]) .board-cell:not(:disabled)');
  if (focusCell) {
    focusCell.focus({ preventScroll: true });
  } else {
    const lobbyCta = document.querySelector(
      "#daily-overlay:not([hidden]) button:not([hidden]):not([disabled]), #daily-overlay:not([hidden]) input:not([disabled])",
    );
    lobbyCta?.focus({ preventScroll: true });
  }
}

function returnToDailyIdle() {
  rankedDaily.leaveRun();
}

function retainCasualSession() {
  const running = gameTimer.isRunning();
  stopTimerForStats();
  casualSession = { running, fields: Object.fromEntries(CASUAL_SESSION_FIELDS.map((key) => [key, state[key]])) };
}

function restoreCasualSession() {
  if (!casualSession) return;
  const saved = casualSession;
  casualSession = null;
  Object.assign(state, saved.fields);
  if (saved.running) startTimer(state.timerMs);
  else gameTimer.restore(state.timerMs);
}

function doSetGameMode(mode, ruleset, { today = false } = {}) {
  deferredWin = null;
  const previousLobby = state.rankedDaily;
  if (previousLobby) {
    lastDailySelection.dateByRuleset[state.ruleset] = previousLobby.date ?? null;
    lastDailySelection.gridSizeByRuleset[state.ruleset] = previousLobby.gridSize ?? 4;
  }
  if (state.gameMode === "casual") retainCasualSession();
  if (state.gameMode === "fold") pauseFoldTimer();
  modeRevision += 1;
  cancelFoldGesture();
  rankedDaily.close();
  resetInkTransition();
  hideWinModal();
  resetLifecycle();
  state.gameMode = mode;
  state.ruleset = ruleset;
  state.dailyLinkStatus = null;
  if (mode === "fold") {
    state.foldGame ??= loadFoldCampaign({ previewAll: localFoldPreview });
    restoreFoldTimer();
  } else if (mode === "daily") {
    const savedDate = today ? null : (previousLobby?.date ?? lastDailySelection.dateByRuleset[ruleset]);
    const savedGrid = previousLobby?.gridSize ?? lastDailySelection.gridSizeByRuleset[ruleset] ?? 4;
    rankedDaily.enter(savedDate, savedGrid);
    if (!authInitPromise) {
      state.authStatus = "loading";
      void initializeAuth();
    }
  } else if (casualSession) {
    restoreCasualSession();
  } else {
    state.gridSize = 3;
    startNewPuzzle();
  }
  syncModeUrl();
  renderGame();
  if (state.rankedDaily) void rankedDaily.refresh();
  void loadLeaderboardPreview();
}

function setModeSelection(playMode, ruleset) {
  const mode = playMode === "daily" ? "daily" : ruleset === HALF_LIGHT ? "fold" : "casual";
  if (onboarding.isActive() || state.dailyStartPending || !isRankedRuleset(ruleset)
    || (mode === state.gameMode && ruleset === state.ruleset)) return;
  if (needsRankedForfeit()) {
    requestForfeitDaily("switch-mode", () => doSetGameMode(mode, ruleset));
    return;
  }
  doSetGameMode(mode, ruleset);
}

// ----- Forfeit flow -----

// Opens the confirmation dialog (when running) and remembers the follow-up to run
// once the player confirms. If no attempt is running, the follow-up runs immediately.
function requestForfeitDaily(reason, followUp) {
  if (!isDailyRunning() && !needsRankedForfeit()) {
    followUp?.();
    return;
  }
  pendingForfeit = { reason, followUp, trigger: document.activeElement };
  showForfeitModal(state);
}

async function confirmForfeitDaily() {
  hideForfeitModal();
  const decision = pendingForfeit;
  pendingForfeit = null;
  if (!decision) return;
  const { reason, followUp, trigger } = decision;
  if (await rankedDaily.forfeit()) {
    followUp?.();
    if (reason === "switch-mode" && document.activeElement === document.body) {
      if (trigger?.isConnected && !trigger.disabled) trigger.focus({ preventScroll: true });
      else document.querySelector('#board .board-cell[tabindex="0"], #board .board-cell')?.focus({ preventScroll: true });
    }
  } else {
    trigger?.focus();
  }
}

// "Continue Challenge" - close the dialog and leave the run exactly as it was.
function cancelForfeit() {
  hideForfeitModal();
  pendingForfeit?.trigger?.focus();
  pendingForfeit = null;
}

function wireLotusMode() {
  document.querySelectorAll("[data-play-mode]").forEach((button) => {
    button.addEventListener("click", () => setModeSelection(button.dataset.playMode, state.ruleset));
  });
  document.querySelectorAll("[data-ruleset]").forEach((button) => {
    button.addEventListener("click", () => setModeSelection(state.gameMode === "daily" ? "daily" : "casual", button.dataset.ruleset));
  });
}

function wireStartChallenge() {
  document.querySelector("#daily-size-picker")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-daily-size]");
    if (button && !button.disabled && !onboarding.isActive()) void rankedDaily.selectGridSize(Number(button.dataset.dailySize));
  });
  document.querySelector("#daily-today-btn")?.addEventListener("click", () => {
    if (state.gameMode === "daily" && state.dailyStatus === "idle" && !state.dailyStartPending) {
      doSetGameMode("daily", state.ruleset, { today: true });
    }
  });
  document.querySelector("#daily-replay-btn")?.addEventListener("click", () => {
    if (!onboarding.isActive()) void rankedDaily.practice();
  });
  document.querySelector("#daily-retry-btn")?.addEventListener("click", () => {
    if (state.authStatus === "signed-in" && state.profileStatus === "error" && state.profileErrorKind === "load") {
      void loadPlayerProfile();
    }
    if (state.rankedDaily?.status === "unavailable") void rankedDaily.refresh();
  });
  document.querySelector("#daily-resume-connection")?.addEventListener("click", () => { void rankedDaily.reconnect(); });
  window.addEventListener("online", () => {
    void rankedDaily.reconnect();
    void rankedDaily.wake();
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) void rankedDaily.wake({ checkServer: true });
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void rankedDaily.wake({ checkServer: true });
  });
  window.addEventListener("offline", () => {
    if (state.rankedDaily && isDailyRunning() && !state.dailyPracticeOnly) {
      const boardHadFocus = Boolean(document.querySelector("#board")?.contains(document.activeElement));
      state.dailyInputPaused = true;
      renderGame();
      showToast("Connection lost — reconnect to continue today’s run.", 4000);
      if (boardHadFocus) {
        requestAnimationFrame(() => document.querySelector("#daily-resume-connection")?.focus({ preventScroll: true }));
      }
    }
  });
  document.querySelector("#start-challenge-btn")?.addEventListener("click", () => {
    if (!onboarding.isActive()) void rankedDaily.start();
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
  const label = on ? "Mute sound" : "Unmute sound";
  btn.setAttribute("aria-label", label);
  btn.setAttribute("aria-pressed", String(on));
  btn.title = label;
  btn.classList.toggle("is-muted", !on);
}

function wireAuthPopupMessages() {
  window.addEventListener("message", (event) => {
    if (event.origin !== window.location.origin) return;
    if (event.data?.source !== "darkenn-auth") return;
    if (!authPopup || event.source !== authPopup) return;

    const revision = authPopupModeRevision;
    authPopup?.close?.();
    authPopup = null;
    authPopupModeRevision = null;

    if (event.data.status === "success") {
      refreshAuthAfterPopup(revision);
      return;
    }

    showToast("Sign-in did not finish. Please try again.", 3600);
  });
}

function init() {
  const showOnboarding = onboarding.shouldShow();

  applyUrlParams();
  if (state.gameMode !== "fold") startNewPuzzle();
  wireActionButtons();
  wireFoldControls();
  wireDailyAuthControls();
  wireModalButtons();
  bindForfeitHandlers({ onContinue: cancelForfeit, onConfirm: confirmForfeitDaily });
  wireLotusMode();
  wireStartChallenge();
  wireSoundToggle();
  wireAuthPopupMessages();
  const eagerAuth =
    !SUPABASE_AUTH_CONFIG ||
    state.gameMode === "daily" ||
    hasOAuthUrlResponse(window.location) ||
    hasPersistedSupabaseSession(SUPABASE_AUTH_CONFIG?.storageKey);
  if (!eagerAuth) {
    state.authStatus = "signed-out";
  }
  if (showOnboarding) onboarding.start();
  renderGame();
  if (eagerAuth) {
    void initializeAuth();
  } else {
    queueMicrotask(() => { void loadLeaderboardPreview(); });
  }

  window.addEventListener("storage", (event) => {
    if (!event.key || event.key === "darkenn:sound:v1") {
      const soundBtn = document.querySelector("#sound-toggle");
      if (soundBtn) _updateSoundToggleUI(soundBtn);
    }
    if (!event.key || event.key === "darkenn:campaign:full-light:v1") {
      if (state.casualCampaign) {
        const refreshed = loadCampaignSave(FULL_LIGHT, FULL_LIGHT_CAMPAIGN);
        state.casualCampaign.progress = refreshed.progress;
        state.casualCampaign.bestTimes = refreshed.bestTimes;
      }
    }
    if (!event.key || event.key === "darkenn:campaign:half-light:v1") {
      if (state.foldGame) {
        const refreshed = loadCampaignSave(HALF_LIGHT, state.foldGame.stages);
        state.foldGame.progress = refreshed.progress;
        state.foldGame.bestTimes = refreshed.bestTimes;
      }
    }
    if (
      (!event.key || event.key.startsWith("darkenn:campaign:")) &&
      !onboarding.isActive()
    ) {
      renderStats(state);
      renderFoldControls(state);
    }
  });

  // Preload all audio elements + tile pool on the very first capture-phase gesture.
  const warmAudioOnce = () => {
    initSounds();
    document.removeEventListener("pointerdown", warmAudioOnce, true);
    document.removeEventListener("keydown", warmAudioOnce, true);
  };
  document.addEventListener("pointerdown", warmAudioOnce, { capture: true, once: true });
  document.addEventListener("keydown", warmAudioOnce, { capture: true, once: true });
}

init();
