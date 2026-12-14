// Owns the initial shape of app state before gameplay systems are added.
export function createInitialState() {
  return {
    gridSize: 3,
    board: [],
    initialBoard: [],
    moves: 0,
    started: false,
    solved: false,
    hintIndex: null,
    usedHint: false,
    timerSeconds: 0,
    timerMs: 0,
    solutionMoves: [],
    solutionMoveCount: null,
    casualCampaign: null,
    campaignUnlock: "",
    gameMode: 'casual',
    ruleset: "full-light",
    rankedDaily: null,
    dailyFoldGame: null,
    dailyInputPaused: false,
    foldGame: null,
    leaderboardEligible: false,
    puzzleKey: null,
    dailyStatus: "idle",
    dailyAttemptCommitted: false,
    dailyPracticeOnly: false,
    dailyAttemptId: null,
    dailyStartPending: false,
    dailyLinkStatus: null,
    authStatus: "loading", // loading | signed-out | signed-in | unavailable | error
    authUserId: null,
    authProviders: [],
    authActiveProvider: null,
    authError: null,
    profileStatus: "unknown", // unknown | loading | required | ready | saving | error
    profileNickname: null,
    profileError: null,
    profileErrorKind: null, // "load" | "save" | null
    leaderboardOpen: false,
    leaderboardStatus: "idle", // idle | loading | loaded | empty | error
    leaderboardRows: [],
    leaderboardError: null,
    leaderboardFilters: null,
  };
}
