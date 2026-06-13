// Owns the initial shape of app state before gameplay systems are added.
export function createInitialState() {
  return {
    gridSize: 3,
    difficulty: "easy",
    board: [],
    initialBoard: [],
    moves: 0,
    started: false,
    solved: false,
    hintIndex: null,
    usedHint: false,
    timerSeconds: 0,
    timerMs: 0,
    generatedMoveCount: 0,
    solutionMoves: [],
    solutionMoveCount: null,
    initialSolutionMoveCount: null,
    bestMoves: {},
    bestTimes: {},
    totalSolved: 0,
    gameMode: 'casual',
    challengeStarted: false,
    challengeStartedAt: null,
    usedSolver: false,
    leaderboardEligible: false,
    puzzleKey: null,
    // Daily fairness state machine (Sprint 1b)
    dailyStatus: 'idle', // 'idle' | 'running' | 'solved' | 'forfeited'
    dailyAttemptCommitted: false,
    runStartedAt: null,
    runEndedAt: null,
    moveSequence: [],
    // Daily completion (Sprint 4)
    dailyResult: null,        // persisted record for the current daily setup (Phase 5)
    lastDailyCompletion: null, // in-memory payload of the most recent solve (Phase 4)
    dailyPracticeOnly: false,
    dailyAttemptId: null, // future server-issued attempt identifier
    dailyStartPending: false,
    dailySubmissionCandidate: null,
    dailySubmissionStatus: "idle", // idle | ready | submitting | accepted | already-accepted | retryable-error | rejected | skipped
    dailySubmissionResult: null,
    dailySubmissionError: null,
    dailySubmissionOwnerId: null,
    dailyCompletionErrors: [],
    dailyLinkStatus: null, // null | historical
    dailyPuzzleReady: false,
    dailyMinMoves: null,
    dailyCalibrationMatched: null,
    dailyCalibrationAttempt: null,
    dailyPuzzleSeed: null,
    dailyFallbackReason: null,
    authStatus: "loading", // loading | signed-out | signed-in | unavailable | error
    authUserId: null,
    authProviders: [],
    authActiveProvider: null,
    authError: null,
    profileStatus: "unknown", // unknown | loading | required | ready | saving | error
    profileNickname: null,
    profileError: null,
    leaderboardOpen: false,
    leaderboardStatus: "idle", // idle | loading | loaded | empty | error
    leaderboardRows: [],
    leaderboardError: null,
    leaderboardFilters: null,
  };
}
