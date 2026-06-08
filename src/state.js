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
  };
}
