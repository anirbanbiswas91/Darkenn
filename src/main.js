import { APP_NAME, DIFFICULTY_CONFIG, GRID_SIZE_OPTIONS, GAME_MODES, getPuzzleKeyUTC, GENERATOR_VERSION, PLATFORM } from "./config.js?v=crazygames-r1";
import {
  isBoardSolved,
  toggleCellAndNeighbours,
} from "./board.js";
import { generateSolvablePuzzle } from "./puzzleGenerator.js";
import { generateDailyPuzzle } from "./dailyPuzzleGenerator.js?v=daily-v2-r1";
import {
  consumeDailyReveal,
  createDailyIdentity,
  loadDailyResult,
  saveDailyAttemptStatus,
  saveDailyResult,
} from "./dailyResult.js?v=daily-completion-r3";
import {
  appendDailyMove,
  buildDailyCompletion,
  createDailySubmissionCandidate,
  isValidMoveIndex,
  validateDailyCompletion,
} from "./dailyCompletion.js?v=daily-completion-r3";
import { createAuthIntent } from "./authIntent.js?v=daily-auth-r4";
import { SUPABASE_AUTH_CONFIG, isGoogleIdentityConfigured } from "./authConfig.js";
import { AUTH_PROVIDERS, createAuthSession } from "./authSession.js?v=daily-auth-r4a-button-polish";
import { createGoogleNoncePair, renderGoogleSignInButton } from "./googleIdentity.js?v=daily-auth-r4a-button-polish";
import { createPlayerProfileService, validateNickname } from "./playerProfile.js?v=daily-auth-r4a-button-polish";
import { createDailyAttemptService } from "./dailyAttemptService.js?v=daily-attempt-r1";
import { createDailyScoreSubmissionService } from "./dailyScoreSubmissionService.js?v=daily-submit-r1";
import { createLeaderboardService } from "./leaderboardService.js?v=daily-v2-r1";
import {
  buildCasualSharePayload,
  buildDailySharePayload,
  parseCasualSetupParams,
  parseDailyDeepLink,
} from "./share.js?v=daily-share-r2";
import { solveBoard } from "./solver.js";
import { createInitialState } from "./state.js?v=daily-v2-r1";
import {
  loadLocalStats,
  saveLocalStats,
  updateStatsAfterSolve,
} from "./storage.js";
import { createTimer } from "./timer.js?v=daily-completion-r3";
import {
  bindModalHandlers,
  bindForfeitHandlers,
  hideWinModal,
  showForfeitModal,
  hideForfeitModal,
  renderBoard,
  renderModeToggle,
  renderDailyActionStates,
  renderDailySetupLocks,
  renderDailyResult,
  renderDailySubmissionPanel,
  renderLeaderboardPreview,
  renderStats,
  setStatusText,
  showToast,
  showWinModal,
} from "./ui.js?v=crazygames-r1";
import { playInkTransition, resetInkTransition } from "./inkTransition.js?v=r3";
import { createOnboarding } from "./onboarding.js?v=r14";
import { createRitualMenu } from "./ritualMenu.js?v=daily-auth-r4a-button-polish";
import { playSound, isSoundEnabled, toggleSound, initSounds } from "./sound.js";

const state = createInitialState();
const gameTimer = createTimer();
const onboarding = createOnboarding({ onExit: exitOnboarding });
const authSession = createAuthSession({
  onChange: handleAuthStateChange,
});
const playerProfile = createPlayerProfileService({
  getClient: () => authSession.getClient(),
});
const dailyAttemptService = createDailyAttemptService({
  getClient: () => authSession.getClient(),
});
const dailyScoreSubmissionService = createDailyScoreSubmissionService({
  getClient: () => authSession.getClient(),
});
const leaderboardService = createLeaderboardService({
  getClient: () => authSession.getClient(),
});
const AUTH_POPUP_FEATURES = "popup=yes,width=520,height=720,menubar=no,toolbar=no,location=yes,status=no,scrollbars=yes,resizable=yes";
const ritualMenu = createRitualMenu({
  isLocked: isRitualMenuLocked,
  getAuthState: () => ({
    status: state.authStatus,
    userId: state.authUserId,
  }),
  onReplayFirstLight: replayFirstLight,
  onContinueWithGoogle: () => {
    showToast("Open Daily Challenge to sign in with Google or Twitch.");
  },
  onSignOut: signOut,
  onAuthUnavailable: () => {
    showToast(state.authError ?? "Google sign-in is temporarily unavailable.");
  },
  onBlocked: () => showToast("Finish or forfeit the Daily Challenge first."),
});

// Holds the action to run once a forfeit is confirmed: { reason, followUp }.
let pendingForfeit = null;
let profileRequestVersion = 0;
let leaderboardPreviewRequestVersion = 0;
let googleButtonRenderKey = null;
let authPopup = null;

function currentDailyIdentity() {
  return createDailyIdentity({
    puzzleKey: state.puzzleKey,
    gridSize: state.gridSize,
    difficulty: state.difficulty,
    generatorVersion: GENERATOR_VERSION,
  });
}

function isDailyRunning() {
  return state.gameMode === "daily" && state.dailyStatus === "running";
}

function applyAuthSnapshot(snapshot) {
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
}

async function loadLeaderboardPreview() {
  // CrazyGames build: no external leaderboard. The preview card is hidden via the
  // is-crazygames body class, and the backend client is null, so skip entirely.
  if (!PLATFORM.enableExternalLeaderboard) return;

  const requestVersion = ++leaderboardPreviewRequestVersion;
  renderLeaderboardPreview({ status: "loading", rows: [] });

  const result = await leaderboardService.loadGlobalLeaderboard({ limit: 5 });
  if (requestVersion !== leaderboardPreviewRequestVersion) return;

  if (!result.ok) {
    renderLeaderboardPreview({ status: "error", rows: [] });
    return;
  }

  renderLeaderboardPreview({ status: "loaded", rows: result.rows });
}

function applyProfileResult(result) {
  state.profileStatus = result.status;
  state.profileNickname = result.profile?.nickname ?? null;
  state.profileError = result.error ?? null;
}

async function loadPlayerProfile() {
  if (state.authStatus !== "signed-in" || !state.authUserId) {
    clearProfileState();
    return;
  }

  const requestVersion = ++profileRequestVersion;
  state.profileStatus = "loading";
  state.profileError = null;
  renderGame();

  const result = await playerProfile.loadOwnProfile();
  if (requestVersion !== profileRequestVersion) return;

  applyProfileResult(result);
  renderGame();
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
    renderGame();
    return;
  }

  const requestVersion = ++profileRequestVersion;
  state.profileStatus = "saving";
  state.profileError = null;
  renderGame();

  const result = await playerProfile.createOwnProfile({
    userId: state.authUserId,
    nickname: validation.value,
  });
  if (requestVersion !== profileRequestVersion) return;

  applyProfileResult(result);
  renderGame();
  if (result.status === "ready") {
    showToast("Leaderboard name saved.");
  }
}

function handleAuthStateChange(snapshot) {
  const previousStatus = state.authStatus;
  applyAuthSnapshot(snapshot);
  if (snapshot.status === "signed-in") {
    loadPlayerProfile();
  } else {
    clearProfileState();
  }

  if (
    previousStatus === "signed-in" &&
    snapshot.status !== "signed-in" &&
    isDailyRunning()
  ) {
    state.leaderboardEligible = false;
    state.dailyPracticeOnly = true;
    resetDailySubmissionState();
    showToast("Your account session ended. This run is now practice-only.", 3600);
  }

  renderGame();
}

function restoreAuthIntent(intent) {
  if (!intent || intent.mode !== "daily") return;

  state.gridSize = intent.gridSize;
  state.difficulty = intent.difficulty;
  state.gameMode = "daily";
  state.puzzleKey = getPuzzleKeyUTC();
  state.dailyLinkStatus = null;
  enterDailyIdle();
  renderGame();
}

async function initializeAuth() {
  const result = await authSession.initialize();
  applyAuthSnapshot(result.snapshot);
  if (result.snapshot.status === "signed-in") {
    await loadPlayerProfile();
  } else {
    clearProfileState();
  }

  if (result.snapshot.status === "signed-in" && result.intent) {
    restoreAuthIntent(result.intent);
    showToast("Signed in. Start the Daily when you are ready.", 3200);
    void loadLeaderboardPreview();
    return;
  }

  if (result.snapshot.status === "error") {
    showToast(result.snapshot.error, 3600);
  }
  renderGame();
  void loadLeaderboardPreview();
}

async function refreshAuthAfterPopup() {
  const result = await authSession.refreshFromStorage();
  applyAuthSnapshot(result.snapshot);
  if (result.snapshot.status === "signed-in") {
    await loadPlayerProfile();
  } else {
    clearProfileState();
  }

  if (result.snapshot.status === "signed-in" && result.intent) {
    restoreAuthIntent(result.intent);
    showToast("Signed in. Choose a leaderboard name before starting Daily.", 3600);
    return;
  }

  if (result.snapshot.status === "error") {
    showToast(result.snapshot.error, 3600);
  }
  renderGame();
}

async function beginGoogleSignIn() {
  showToast("Use the Google button on the Daily Challenge screen.");
}

function createCurrentAuthIntent() {
  const intent = state.gameMode === "daily"
    ? createAuthIntent({
      mode: "daily",
      gridSize: state.gridSize,
      difficulty: state.difficulty,
      returnPath: window.location.pathname,
    })
    : null;

  return intent;
}

async function handleGoogleCredential({ credential, nonce }) {
  if (state.authStatus === "loading") {
    showToast("Checking your account.");
    return;
  }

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
  if (result.intent) {
    restoreAuthIntent(result.intent);
  }
  showToast("Signed in. Choose a leaderboard name before starting Daily.", 3600);
}

async function beginTwitchSignIn() {
  if (state.authStatus === "loading") {
    showToast("Checking your account.");
    return;
  }

  authPopup?.close?.();
  authPopup = window.open("about:blank", "darkenn-twitch-signin", AUTH_POPUP_FEATURES);
  if (!authPopup) {
    showToast("Allow popups to sign in with Twitch.", 3600);
    return;
  }

  try {
    authPopup.document?.write?.("<p style=\"font-family: sans-serif; padding: 24px;\">Opening Twitch sign-in...</p>");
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

  if (!result.ok) {
    authPopup?.close?.();
    authPopup = null;
    showToast(result.error, 3600);
    return;
  }

  if (!result.url) {
    authPopup?.close?.();
    authPopup = null;
    showToast("Twitch sign-in could not open. Please try again.", 3600);
    return;
  }

  authPopup.location.href = result.url;
}

async function signOut() {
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

// Daily's minimum eligible setup is 4x4 Medium: 3x3 is never allowed, and 4x4
// Easy is excluded. Larger grids may use any difficulty.
function isValidDailyConfig(gridSize, difficulty) {
  if (gridSize < 4) return false;
  if (gridSize === 4 && difficulty === "easy") return false;
  return true;
}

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
  const lotusContainer = document.querySelector("#lotus-container");

  if (onboardingActive) {
    // First Light owns the board frame until it exits. Avoid building the live
    // puzzle or showing Daily controls during the first visit.
    if (board) board.hidden = true;
    if (dailyOverlay) dailyOverlay.hidden = true;
  } else {
    if (board) board.hidden = false;
    renderBoard(state, { onCellClick: handleCellClick }, animCtx);
  }
  if (lotusContainer) lotusContainer.hidden = onboardingActive;
  renderStats(state);
  renderModeToggle(state);
  renderDailyActionStates(state);
  renderDailySetupLocks(state);
  renderDailyResult(state);
  ritualMenu.sync();
  syncGoogleSignInButton();
}

async function syncGoogleSignInButton() {
  const container = document.querySelector("#google-signin-button");
  if (!container) return;

  const shouldShow =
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

  const renderKey = `${state.gridSize}:${state.difficulty}:${state.puzzleKey}:${state.authStatus}`;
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
  resetInkTransition();
  hideWinModal();
  const isDailyPuzzle = state.gameMode === 'daily' && state.puzzleKey;
  if (isDailyPuzzle) {
    state.dailyPuzzleReady = false;
  }

  const puzzle = isDailyPuzzle
    ? generateDailyPuzzle(
      state.puzzleKey,
      state.gridSize,
      state.difficulty,
      DIFFICULTY_CONFIG,
      GENERATOR_VERSION,
    )
    : generateSolvablePuzzle(state.gridSize, state.difficulty, DIFFICULTY_CONFIG);

  state.board = puzzle.board;
  state.initialBoard = [...state.board];
  state.generatedMoveCount = puzzle.appliedMoves.length;
  if (isDailyPuzzle) {
    state.dailyPuzzleReady = true;
    state.dailyMinMoves = puzzle.minMoves ?? null;
    state.dailyCalibrationMatched = puzzle.calibrationMatched ?? null;
    state.dailyCalibrationAttempt = puzzle.calibrationAttempt ?? null;
    state.dailyPuzzleSeed = puzzle.puzzleSeed ?? null;
    state.dailyFallbackReason = puzzle.fallbackReason ?? null;
  } else {
    state.dailyPuzzleReady = false;
    state.dailyMinMoves = null;
    state.dailyCalibrationMatched = null;
    state.dailyCalibrationAttempt = null;
    state.dailyPuzzleSeed = null;
    state.dailyFallbackReason = null;
  }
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
  state.timerSeconds = 0;
  state.timerMs = 0;
  state.moveSequence = [];
  state.lastDailyCompletion = null;
  state.dailyStartPending = false;
  state.dailyAttemptId = null;
  resetDailySubmissionState();
  state.dailyCompletionErrors = [];
}

function resetDailySubmissionState() {
  state.dailySubmissionCandidate = null;
  state.dailySubmissionStatus = "idle";
  state.dailySubmissionResult = null;
  state.dailySubmissionError = null;
  state.dailySubmissionOwnerId = null;
}

function markDailySubmissionReady(candidate) {
  if (candidate?.ready && state.authStatus === "signed-in" && state.authUserId) {
    state.dailySubmissionCandidate = candidate.dto;
    state.dailySubmissionStatus = "ready";
    state.dailySubmissionResult = null;
    state.dailySubmissionError = null;
    state.dailySubmissionOwnerId = state.authUserId;
    return;
  }

  state.dailySubmissionCandidate = null;
  state.dailySubmissionStatus = "skipped";
  state.dailySubmissionResult = null;
  state.dailySubmissionError = candidate?.errors?.[0] ?? null;
  state.dailySubmissionOwnerId = null;
}

function validateDailySubmissionState() {
  if (state.gameMode !== "daily" || state.dailyStatus !== "solved") {
    return {
      ok: false,
      status: "skipped",
      error: null,
    };
  }

  if (!state.dailySubmissionCandidate) {
    return {
      ok: false,
      status: "skipped",
      error: null,
    };
  }

  if (state.dailyPracticeOnly || !state.leaderboardEligible) {
    return {
      ok: false,
      status: "skipped",
      error: null,
    };
  }

  if (state.authStatus !== "signed-in" || !state.authUserId) {
    return {
      ok: false,
      status: "retryable-error",
      error: "Sign in with the same account to submit this Daily result.",
    };
  }

  if (state.authUserId !== state.dailySubmissionOwnerId) {
    return {
      ok: false,
      status: "rejected",
      error: "This Daily result belongs to a different signed-in account.",
    };
  }

  if (state.profileStatus !== "ready" || !state.profileNickname) {
    return {
      ok: false,
      status: "retryable-error",
      error: "Choose a leaderboard name before submitting Daily.",
    };
  }

  return {
    ok: true,
    status: null,
    error: null,
  };
}

async function submitDailyCompletion() {
  // CrazyGames / local-only build: there is no leaderboard to submit to. The
  // completion is already saved locally (saveDailyResult); skip the backend.
  if (!PLATFORM.enableOnlineScoreSubmission) {
    state.dailySubmissionStatus = "skipped";
    return;
  }

  if (
    state.dailySubmissionStatus === "submitting" ||
    state.dailySubmissionStatus === "accepted" ||
    state.dailySubmissionStatus === "already-accepted"
  ) {
    return;
  }

  const guard = validateDailySubmissionState();
  if (!guard.ok) {
    state.dailySubmissionStatus = guard.status;
    state.dailySubmissionError = guard.error;
    state.dailySubmissionResult = null;
    renderDailySubmissionPanel(state);
    return;
  }

  state.dailySubmissionStatus = "submitting";
  state.dailySubmissionError = null;
  state.dailySubmissionResult = null;
  renderDailySubmissionPanel(state);

  const submissionCandidate = state.dailySubmissionCandidate;
  const submissionOwnerId = state.dailySubmissionOwnerId;
  const result = await dailyScoreSubmissionService.submitDailyScore(
    submissionCandidate,
  );

  if (
    state.dailySubmissionCandidate !== submissionCandidate ||
    state.dailySubmissionOwnerId !== submissionOwnerId ||
    state.dailySubmissionStatus !== "submitting"
  ) {
    return;
  }

  if (result.ok) {
    state.dailySubmissionStatus = result.status;
    state.dailySubmissionResult = result.result;
    state.dailySubmissionError = null;
    void loadLeaderboardPreview();
  } else {
    state.dailySubmissionStatus =
      result.status === "retryable-error" ? "retryable-error" : "rejected";
    state.dailySubmissionResult = null;
    state.dailySubmissionError = result.error;
  }

  renderDailySubmissionPanel(state);
}

function handleCellClick(index) {
  if (state.solved) return;
  // In Daily, cells are only live once the attempt is committed (running).
  if (state.gameMode === 'daily' && state.dailyStatus !== 'running') return;
  if (!isValidMoveIndex(index, state.gridSize)) return;

  const nextDailySequence = state.gameMode === 'daily'
    ? appendDailyMove(state.moveSequence, index, state.gridSize)
    : null;
  if (state.gameMode === 'daily' && !nextDailySequence) return;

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

  if (state.gameMode === 'daily') {
    state.moveSequence = nextDailySequence;
    state.moves = state.moveSequence.length;
  } else {
    state.moves += 1;
  }
  state.solved = isBoardSolved(state.board);

  if (state.solved) {
    const elapsedMs = gameTimer.stop();
    state.timerMs = Math.round(elapsedMs);
    state.timerSeconds = Math.floor(state.timerMs / 1000);
    if (state.gameMode === 'daily') {
      // Sample completion before any win animation. Date.now is audit metadata;
      // elapsed time comes only from the performance-based timer.
      state.dailyStatus = 'solved';
      state.runEndedAt = Date.now();
      state.leaderboardEligible =
        state.leaderboardEligible && state.gridSize >= 4 && !state.usedHint && !state.usedSolver;

      const completion = buildDailyCompletion(state, GENERATOR_VERSION);
      const validation = validateDailyCompletion(completion);
      const candidate = createDailySubmissionCandidate(
        completion,
        state.dailyAttemptId,
      );

      state.lastDailyCompletion = completion;
      state.dailyCompletionErrors = validation.errors;
      markDailySubmissionReady(candidate);

      if (validation.valid) {
        state.dailyResult = saveDailyResult(completion) ?? state.dailyResult;
      } else {
        state.leaderboardEligible = false;
        console.error(
          "[Darkenn] Invalid Daily completion:",
          validation.errors,
        );
      }
    }
    updateLocalStatsAfterSolve();
  }

  updateSolutionInfo();
  renderGame({ clickedIndex: index, changedIndices });

  if (state.solved) {
    playSound("solved"); // dark-wave calm on solve
    if (state.gameMode === "daily") {
      void submitDailyCompletion();
    }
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
  return gameTimer.start(() => {
    state.timerMs = gameTimer.getMs();
    state.timerSeconds = gameTimer.getSeconds();
    renderStats(state);
  });
}

function setGridSize(size) {
  if (!GRID_SIZE_OPTIONS.includes(size) || size === state.gridSize) return;
  // 3x3 is locked out of Daily entirely (below the eligible minimum).
  if (state.gameMode === 'daily' && size === 3) {
    showToast('Daily Challenge starts at 4x4 Medium');
    return;
  }
  // Changing setup mid-attempt would break fairness - confirm a forfeit first.
  if (isDailyRunning()) {
    requestForfeitDaily('grid', () => applyGridSize(size));
    return;
  }
  applyGridSize(size);
}

function applyGridSize(size) {
  state.gridSize = size;
  // Keep Daily on a valid setup: dropping to 4x4 while on Easy bumps to Medium.
  if (state.gameMode === 'daily' && !isValidDailyConfig(state.gridSize, state.difficulty)) {
    state.difficulty = 'medium';
  }
  if (state.gameMode === 'daily') {
    enterDailyIdle();
  } else {
    startNewPuzzle();
  }
  renderGame();
}

function setDifficulty(difficulty) {
  if (!Object.hasOwn(DIFFICULTY_CONFIG, difficulty) || difficulty === state.difficulty) return;
  // Easy is locked out at 4x4 in Daily (below the eligible minimum).
  if (state.gameMode === 'daily' && !isValidDailyConfig(state.gridSize, difficulty)) {
    showToast('Daily Challenge starts at 4x4 Medium');
    return;
  }
  if (isDailyRunning()) {
    requestForfeitDaily('difficulty', () => applyDifficulty(difficulty));
    return;
  }
  applyDifficulty(difficulty);
}

function applyDifficulty(difficulty) {
  state.difficulty = difficulty;
  if (state.gameMode === 'daily') {
    enterDailyIdle();
  } else {
    startNewPuzzle();
  }
  renderGame();
}

function handleAction(action) {
  if (onboarding.isActive()) return; // no-op Hint/New Puzzle/Reset during tutorial

  // Daily mode routes the shared controls through the fairness state machine.
  if (state.gameMode === "daily") {
    handleDailyAction(action);
    return;
  }

  if (action === "new-puzzle") {
    playSound("start");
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

function handleDailyAction(action) {
  if (action === "hint") {
    showHint(); // always toasts "disabled" in Daily
    return;
  }

  if (state.dailyStatus === "running") {
    // New Puzzle is relabeled "Forfeit Daily"; Reset is blocked outright.
    if (action === "new-puzzle") {
      requestForfeitDaily("new-puzzle", returnToDailyIdle);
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
  }
  // reset in idle is a no-op (board is already hidden, nothing to restore).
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
  // Freeze timer on first hint - hint runs don't count toward personal bests.
  gameTimer.stop();
  state.timerSeconds = gameTimer.getSeconds();
  state.timerMs = gameTimer.getMs();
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

  if (state.gameMode === "daily" && state.lastDailyCompletion) {
    return buildDailySharePayload({
      ...base,
      puzzleKey: state.lastDailyCompletion.puzzleKey,
      gridSize: state.lastDailyCompletion.gridSize,
      difficulty: state.lastDailyCompletion.difficulty,
      moves: state.lastDailyCompletion.moves,
      timeMs: state.lastDailyCompletion.timeMs,
      generatorVersion: state.lastDailyCompletion.generatorVersion,
    });
  }

  return buildCasualSharePayload({
    ...base,
    gridSize: state.gridSize,
    difficulty: state.difficulty,
  });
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
    /* clipboard blocked (rare) - silently ignore */
  }
}

function wireModalButtons() {
  bindModalHandlers({
    onClose: () => {
      hideWinModal();
    },
    onNewPuzzle: () => {
      hideWinModal();
      playSound("start");
      if (state.gameMode === 'daily') {
        returnToDailyIdle();
        return;
      }
      startNewPuzzle();
      renderGame();
    },
    onShare: shareCurrentPuzzle,
    onRetryDailySubmit: () => {
      void submitDailyCompletion();
    },
  });
}

function wireLeaderboardControls() {
  document
    .querySelector("#leaderboard-trigger")
    ?.setAttribute("href", "leaderboard.html");
}

function applyUrlParams() {
  const params = new URLSearchParams(window.location.search);
  const todayKey = getPuzzleKeyUTC();
  const dailyLink = parseDailyDeepLink(params, {
    todayKey,
    generatorVersion: GENERATOR_VERSION,
  });

  if (dailyLink.ok) {
    state.gameMode = "daily";
    state.puzzleKey = dailyLink.value.puzzleKey;
    state.gridSize = dailyLink.value.gridSize;
    state.difficulty = dailyLink.value.difficulty;
    state.dailyLinkStatus = dailyLink.value.historical ? "historical" : null;
    enterDailyIdle({ regenerate: false });
  } else {
    const casualSetup = parseCasualSetupParams(params);
    if (casualSetup.gridSize) state.gridSize = casualSetup.gridSize;
    if (casualSetup.difficulty) state.difficulty = casualSetup.difficulty;
  }

  // Clean the address bar so params don't linger during play.
  if ([...params.keys()].length > 0) {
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

// Resets the Daily run back to a fresh, hidden pre-start state. The board is
// regenerated so a puzzle is ready to reveal on the next Start Challenge.
function enterDailyIdle({ regenerate = true } = {}) {
  state.dailyStatus = 'idle';
  state.challengeStarted = false;
  state.dailyAttemptCommitted = false;
  state.dailyStartPending = false;
  state.dailyAttemptId = null;
  state.leaderboardEligible = false;
  state.runStartedAt = null;
  state.runEndedAt = null;
  state.moveSequence = [];
  resetDailySubmissionState();
  // Surface whether today's puzzle (this exact setup) was already completed.
  state.dailyResult = loadDailyResult(currentDailyIdentity());
  state.dailyPracticeOnly = Boolean(state.dailyResult?.officialRevealConsumed);
  if (regenerate) startNewPuzzle();
}

function returnToDailyIdle() {
  enterDailyIdle();
  renderGame();
}

function doSetGameMode(mode) {
  state.gameMode = mode;
  if (mode === 'daily') {
    state.puzzleKey = getPuzzleKeyUTC();
    state.dailyLinkStatus = null;
    // Entering Daily from a sub-minimum setup (3x3, or 4x4 Easy) serves 4x4 Medium.
    if (!isValidDailyConfig(state.gridSize, state.difficulty)) {
      state.gridSize = 4;
      state.difficulty = 'medium';
    }
    enterDailyIdle();
  } else {
    state.challengeStarted = false;
    state.dailyPracticeOnly = false;
    state.dailyStartPending = false;
    state.dailyAttemptId = null;
    state.dailyLinkStatus = null;
    startNewPuzzle();
  }
  renderGame();
}

function setGameMode(mode) {
  if (!GAME_MODES.includes(mode) || mode === state.gameMode) return;
  // Leaving a committed Daily attempt for Casual requires a forfeit.
  if (isDailyRunning() && mode === 'casual') {
    requestForfeitDaily('switch-casual', () => doSetGameMode('casual'));
    return;
  }
  doSetGameMode(mode);
}

// ----- Forfeit flow -----

// Opens the confirmation dialog (when running) and remembers the follow-up to run
// once the player confirms. If no attempt is running, the follow-up runs immediately.
function requestForfeitDaily(reason, followUp) {
  if (!isDailyRunning()) {
    followUp?.();
    return;
  }
  pendingForfeit = { reason, followUp };
  showForfeitModal(state);
}

function confirmForfeitDaily() {
  hideForfeitModal();
  const followUp = pendingForfeit?.followUp;
  const reason = pendingForfeit?.reason;
  pendingForfeit = null;
  forfeitDaily(reason);
  followUp?.();
}

// "Continue Challenge" - close the dialog and leave the run exactly as it was.
function cancelForfeit() {
  hideForfeitModal();
  pendingForfeit = null;
}

function forfeitDaily(reason) {
  const elapsedMs = gameTimer.stop();
  state.timerMs = Math.round(elapsedMs);
  state.timerSeconds = Math.floor(state.timerMs / 1000);
  state.dailyStatus = 'forfeited';
  state.challengeStarted = false;
  state.leaderboardEligible = false;
  state.runEndedAt = Date.now();
  state.lastDailyCompletion = null;
  resetDailySubmissionState();
  state.dailyCompletionErrors = [];
  state.dailyResult =
    saveDailyAttemptStatus(currentDailyIdentity(), "forfeited") ?? state.dailyResult;
}

function wireLotusMode() {
  const option1 = document.querySelector('#mode-option-1');
  const option2 = document.querySelector('#mode-option-2');

  // Left slot: Casual Mode (selected, no-op) in casual; Casual Mode (switch) in daily idle;
  // "Forfeit Daily" (action) in daily running.
  if (option1) {
    option1.addEventListener('click', () => {
      if (state.gameMode === 'casual') return; // already selected
      if (isDailyRunning()) {
        requestForfeitDaily('forfeit-button', returnToDailyIdle);
      } else {
        setGameMode('casual'); // daily idle -> switch back to casual
      }
    });
  }

  // Right slot: Daily Challenge (switch) in casual; Daily Challenge (selected, no-op) in daily.
  if (option2) {
    option2.addEventListener('click', () => {
      if (state.gameMode === 'daily') return; // already selected (or running)
      setGameMode('daily');
    });
  }
}

// Ensures today's deterministic Daily board is generated before reveal.
function ensureDailyBoardReady() {
  if (!state.dailyPuzzleReady || state.board.length !== state.gridSize * state.gridSize) {
    state.dailyStartPending = true;
    renderGame();
    startNewPuzzle();
    state.dailyStartPending = false;
    renderGame();
  }
}

// Consumes the local reveal and starts the running Daily attempt. `official`
// (online builds only) marks a leaderboard-eligible, server-tracked attempt; the
// CrazyGames build always passes official=false (no backend, no leaderboard).
function beginDailyRun({ official, attemptId, practiceOnly }) {
  const reveal = consumeDailyReveal(currentDailyIdentity());
  state.dailyResult = reveal.record;
  state.dailyPracticeOnly = practiceOnly;
  state.dailyStatus = 'running';
  state.challengeStarted = true;
  state.dailyAttemptCommitted = official;
  state.runStartedAt = Date.now();
  state.challengeStartedAt = state.runStartedAt;
  state.runEndedAt = null;
  state.moveSequence = [];
  state.lastDailyCompletion = null;
  state.dailyAttemptId = official ? attemptId : null;
  resetDailySubmissionState();
  state.dailyCompletionErrors = [];
  state.usedHint = false;
  state.usedSolver = false;
  state.started = true;
  state.leaderboardEligible =
    official && isValidDailyConfig(state.gridSize, state.difficulty);
  startTimer();
  renderGame();
}

function wireStartChallenge() {
  const btn = document.querySelector('#start-challenge-btn');
  if (!btn) return;
  btn.addEventListener('click', async () => {
    // Only a fresh, idle Daily can be started (prevents double-start / re-reveal).
    if (state.gameMode !== 'daily' || state.dailyStatus !== 'idle') return;

    if (state.dailyLinkStatus === "historical") {
      showToast("That Daily has ended. Open today's Daily for official ranking.", 3600);
      return;
    }

    // CrazyGames / local-only build: no sign-in, no backend attempt, no leaderboard.
    // Reveal today's deterministic board locally and start the run immediately.
    if (!PLATFORM.enableOnlineScoreSubmission) {
      if (state.dailyStartPending) return;
      ensureDailyBoardReady();
      beginDailyRun({ official: false, attemptId: null, practiceOnly: false });
      return;
    }

    if (state.authStatus !== "signed-in" || !state.authUserId) {
      if (state.authStatus === "loading") {
        showToast("Checking your account.");
      } else if (state.authStatus === "unavailable") {
        showToast(state.authError ?? "Account sign-in is not configured yet.", 3600);
      } else {
        showToast("Sign in with Google or Twitch before revealing the Daily board.", 3600);
      }
      return;
    }

    if (state.profileStatus !== "ready" || !state.profileNickname) {
      showToast("Choose a leaderboard name before revealing the Daily board.", 3600);
      return;
    }

    if (state.dailyStartPending) return;
    ensureDailyBoardReady();

    state.dailyStartPending = true;
    renderGame();

    const attempt = await dailyAttemptService.startDailyAttempt({
      puzzleKey: state.puzzleKey,
      gridSize: state.gridSize,
      difficulty: state.difficulty,
      generatorVersion: GENERATOR_VERSION,
    });

    state.dailyStartPending = false;

    if (!attempt.ok) {
      renderGame();
      showToast(attempt.error, 4200);
      return;
    }

    beginDailyRun({
      official: attempt.official,
      attemptId: attempt.attemptId,
      practiceOnly: attempt.practiceOnly,
    });
    if (state.dailyPracticeOnly) {
      showToast("Practice run. Today's official attempt has already been revealed.", 3600);
    }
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

function wireAuthPopupMessages() {
  window.addEventListener("message", (event) => {
    if (event.origin !== window.location.origin) return;
    if (event.data?.source !== "darkenn-auth") return;

    authPopup?.close?.();
    authPopup = null;

    if (event.data.status === "success") {
      refreshAuthAfterPopup();
      return;
    }

    showToast("Sign-in did not finish. Please try again.", 3600);
  });
}

function init() {
  // CrazyGames build: hide every external surface (leaderboard card + redirect,
  // sign-in/account, Support/Ko-fi link, daily auth + leaderboard-submit panels)
  // via CSS. Auth/backend are already inert (blank authConfig → null client).
  if (PLATFORM.isCrazyGames) document.body.classList.add("is-crazygames");

  const showOnboarding = onboarding.shouldShow();

  applyLocalStats(loadLocalStats());
  applyUrlParams();

  // CrazyGames build opens on Daily Challenge (retention), unless a deep link or
  // casual setup param already chose a mode. Mirrors the deep-link path: set up a
  // hidden, idle Daily; the startNewPuzzle() below performs the single generation.
  if (PLATFORM.isCrazyGames && state.gameMode === 'casual') {
    state.gameMode = 'daily';
    state.puzzleKey = getPuzzleKeyUTC();
    if (!isValidDailyConfig(state.gridSize, state.difficulty)) {
      state.gridSize = 4;
      state.difficulty = 'medium';
    }
    enterDailyIdle({ regenerate: false });
  }

  startNewPuzzle();
  wireGridSizeButtons();
  wireDifficultyButtons();
  wireActionButtons();
  wireDailyAuthControls();
  wireModalButtons();
  wireLeaderboardControls();
  bindForfeitHandlers({ onContinue: cancelForfeit, onConfirm: confirmForfeitDaily });
  wireLotusMode();
  wireStartChallenge();
  wireSoundToggle();
  wireAuthPopupMessages();
  if (showOnboarding) onboarding.start();
  renderGame();
  wirePanelHeightSync();
  initializeAuth();

  // Preload all audio elements after the first user gesture so the first
  // sound plays instantly without a perceptible delay.
  document.addEventListener("click", initSounds, { once: true });

}

init();
