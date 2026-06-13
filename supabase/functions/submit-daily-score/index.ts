import { createClient } from "https://esm.sh/@supabase/supabase-js@2.108.1";

const ALLOWED_PROVIDERS = new Set(["google", "twitch"]);
const ALLOWED_DIFFICULTIES = new Set(["easy", "medium", "hard", "expert"]);
const DAILY_GENERATOR_V1 = "daily-v1";
const DAILY_GENERATOR_VERSION = "daily-v2";
const ALLOWED_GENERATOR_VERSIONS = new Set([DAILY_GENERATOR_V1, DAILY_GENERATOR_VERSION]);
const VALIDATION_VERSION = "daily-validator-v2.1";
const MAX_TIME_MS = 24 * 60 * 60 * 1000;
const MAX_REQUEST_BYTES = 8192;

const DIFFICULTY_CONFIG: Record<string, number> = {
  easy: 0.25,
  medium: 0.45,
  hard: 0.65,
  expert: 0.80,
};

const GRID_SCORE_WEIGHTS: Record<number, number> = {
  4: 1.0,
  5: 2.4,
  6: 5.0,
  7: 9.0,
};

const DIFFICULTY_SCORE_WEIGHTS: Record<string, number> = {
  easy: 0.75,
  medium: 1.0,
  hard: 1.45,
  expert: 2.1,
};

const EXPECTED_TIME_SECONDS: Record<number, Record<string, number>> = {
  4: { easy: 20, medium: 35, hard: 55, expert: 75 },
  5: { easy: 45, medium: 80, hard: 130, expert: 180 },
  6: { easy: 90, medium: 160, hard: 260, expert: 360 },
  7: { easy: 180, medium: 300, hard: 480, expert: 720 },
};

const DAILY_MIN_MOVE_BANDS: Record<number, Record<string, { min: number; max: number }>> = {
  4: {
    easy: { min: 2, max: 3 },
    medium: { min: 4, max: 4 },
    hard: { min: 5, max: 6 },
    expert: { min: 7, max: 7 },
  },
  5: {
    easy: { min: 5, max: 6 },
    medium: { min: 7, max: 9 },
    hard: { min: 10, max: 11 },
    expert: { min: 12, max: 15 },
  },
  6: {
    easy: { min: 8, max: 10 },
    medium: { min: 14, max: 17 },
    hard: { min: 21, max: 24 },
    expert: { min: 28, max: 31 },
  },
  7: {
    easy: { min: 11, max: 13 },
    medium: { min: 20, max: 23 },
    hard: { min: 30, max: 34 },
    expert: { min: 37, max: 42 },
  },
};

const DAILY_SOURCE_MOVE_TARGETS: Record<number, Record<string, number>> = {
  4: { easy: 3, medium: 4, hard: 6, expert: 7 },
  5: { easy: 6, medium: 9, hard: 11, expert: 13 },
  6: { easy: 9, medium: 16, hard: 23, expert: 29 },
  7: { easy: 12, medium: 22, hard: 32, expert: 39 },
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type ValidationFailure = {
  ok: false;
  error: string;
  code: string;
  status: number;
};

type SubmissionPayload = {
  attemptId: string;
  mode: "daily";
  puzzleKey: string;
  gridSize: number;
  difficulty: string;
  generatorVersion: string;
  moveSequence: number[];
  timeMs: number;
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function fail(error: string, code: string, status = 400): ValidationFailure {
  return { ok: false, error, code, status };
}

function getBearerToken(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1] ?? null;
}

function getContentLengthBytes(request: Request) {
  const header = request.headers.get("content-length");
  if (!header) return null;

  const value = Number(header);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function isRequestTooLarge(request: Request) {
  const contentLength = getContentLengthBytes(request);
  return contentLength !== null && contentLength > MAX_REQUEST_BYTES;
}

function getSupabaseSecretKey() {
  const secretKeysJson = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (secretKeysJson) {
    try {
      const secretKeys = JSON.parse(secretKeysJson);
      if (secretKeys && typeof secretKeys === "object" && !Array.isArray(secretKeys)) {
        const firstSecretKey = Object.values(secretKeys).find(
          (value) => typeof value === "string" && value.trim().length > 0,
        );
        if (typeof firstSecretKey === "string") return firstSecretKey;
      }
    } catch {
      // Fall through to the legacy variable so older projects still work.
    }
  }

  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
}

function getProviders(user: any) {
  const providers = new Set<string>();
  const metadataProvider = user?.app_metadata?.provider;
  const metadataProviders = user?.app_metadata?.providers;
  const identities = Array.isArray(user?.identities) ? user.identities : [];

  if (typeof metadataProvider === "string") providers.add(metadataProvider);
  if (Array.isArray(metadataProviders)) {
    metadataProviders.forEach((provider) => {
      if (typeof provider === "string") providers.add(provider);
    });
  }
  identities.forEach((identity) => {
    if (typeof identity?.provider === "string") {
      providers.add(identity.provider);
    }
  });

  return Array.from(providers);
}

function hasAllowedProvider(user: any) {
  return getProviders(user).some((provider) => ALLOWED_PROVIDERS.has(provider));
}

function isAnonymousUser(user: any) {
  return user?.is_anonymous === true || getProviders(user).includes("anonymous");
}

async function getVerifiedUser(supabase: any, token: string) {
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) {
    return fail("Sign in before submitting Daily.", "signed_out", 401);
  }

  const user = data.user;
  if (isAnonymousUser(user)) {
    return fail("Use Google or Twitch for official Daily ranking.", "anonymous_not_allowed", 403);
  }

  const adminResult = await supabase.auth.admin.getUserById(user.id);
  const trustedUser = adminResult?.data?.user ?? user;
  if (!hasAllowedProvider(trustedUser)) {
    return fail("Use Google or Twitch for official Daily ranking.", "provider_not_allowed", 403);
  }

  return { ok: true, user: trustedUser };
}

function validatePayload(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return fail("Invalid Daily score request.", "invalid_payload");
  }

  const payload = value as Record<string, unknown>;
  const keys = Object.keys(payload).sort();
  const allowedKeys = [
    "attempt_id",
    "difficulty",
    "generator_version",
    "grid_size",
    "mode",
    "move_sequence",
    "puzzle_key",
    "time_ms",
  ];

  if (keys.length !== allowedKeys.length || keys.some((key, index) => key !== allowedKeys[index])) {
    return fail("Invalid Daily score request.", "unexpected_fields");
  }

  const attemptId = payload.attempt_id;
  const mode = payload.mode;
  const puzzleKey = payload.puzzle_key;
  const gridSize = payload.grid_size;
  const difficulty = payload.difficulty;
  const generatorVersion = payload.generator_version;
  const moveSequence = payload.move_sequence;
  const timeMs = payload.time_ms;

  if (typeof attemptId !== "string" || !isUuid(attemptId)) {
    return fail("Invalid Daily attempt.", "invalid_attempt_id");
  }
  if (mode !== "daily") {
    return fail("Invalid Daily mode.", "invalid_mode");
  }
  if (typeof puzzleKey !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(puzzleKey)) {
    return fail("Invalid Daily date.", "invalid_puzzle_key");
  }
  if (!Number.isInteger(gridSize) || gridSize < 4 || gridSize > 7) {
    return fail("Invalid Daily grid size.", "invalid_grid_size");
  }
  if (typeof difficulty !== "string" || !ALLOWED_DIFFICULTIES.has(difficulty)) {
    return fail("Invalid Daily difficulty.", "invalid_difficulty");
  }
  if (gridSize === 4 && difficulty === "easy") {
    return fail("Daily Challenge starts at 4x4 Medium.", "invalid_bracket");
  }
  if (typeof generatorVersion !== "string" || !ALLOWED_GENERATOR_VERSIONS.has(generatorVersion)) {
    return fail("Unsupported Daily generator.", "unsupported_generator");
  }
  if (!Array.isArray(moveSequence)) {
    return fail("Invalid Daily move sequence.", "invalid_move_sequence");
  }
  if (moveSequence.length === 0) {
    return fail("Daily move sequence is empty.", "empty_move_sequence");
  }
  if (moveSequence.length > getMaxMoveSequenceLength(gridSize)) {
    return fail("Daily move sequence is too long.", "move_sequence_too_long", 413);
  }
  if (!Number.isInteger(timeMs) || timeMs <= 0 || timeMs > MAX_TIME_MS) {
    return fail("Invalid Daily time.", "invalid_time_ms");
  }
  for (const moveIndex of moveSequence) {
    if (!isValidMoveIndex(moveIndex, gridSize)) {
      return fail("Daily move sequence contains an invalid cell.", "invalid_move_index");
    }
  }

  return {
    ok: true,
    payload: {
      attemptId,
      mode,
      puzzleKey,
      gridSize,
      difficulty,
      generatorVersion,
      moveSequence,
      timeMs,
    } as SubmissionPayload,
  };
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function getMaxMoveSequenceLength(gridSize: number) {
  return Math.max(80, gridSize * gridSize * 8);
}

function isValidMoveIndex(index: unknown, gridSize: number) {
  return Number.isInteger(index) && index >= 0 && index < gridSize * gridSize;
}

function getPuzzleMoveCount(gridSize: number, difficulty: string) {
  const difficultyPercent = DIFFICULTY_CONFIG[difficulty];
  return Math.max(1, Math.round(gridSize * gridSize * difficultyPercent));
}

function getDailyMinMoveBand(gridSize: number, difficulty: string) {
  return DAILY_MIN_MOVE_BANDS[Number(gridSize)]?.[String(difficulty)] ?? null;
}

function getDailyCalibrationAttemptLimit(gridSize: number, difficulty: string) {
  return Number(gridSize) === 4 && String(difficulty) === "expert" ? 256 : 80;
}

function getDailySourceMoveTarget(gridSize: number, difficulty: string) {
  return DAILY_SOURCE_MOVE_TARGETS[Number(gridSize)]?.[String(difficulty)] ?? null;
}

function isMinMovesInBand(minMoves: number, band: { min: number; max: number } | null) {
  return (
    Number.isInteger(minMoves) &&
    band !== null &&
    minMoves >= band.min &&
    minMoves <= band.max
  );
}

function getBandDistance(minMoves: number, band: { min: number; max: number } | null) {
  if (!Number.isInteger(minMoves) || !band) return Number.POSITIVE_INFINITY;
  if (minMoves < band.min) return band.min - minMoves;
  if (minMoves > band.max) return minMoves - band.max;
  return 0;
}

function serializeDailyIdentity({
  puzzleKey,
  gridSize,
  difficulty,
  generatorVersion = DAILY_GENERATOR_VERSION,
}: {
  puzzleKey: string;
  gridSize: number;
  difficulty: string;
  generatorVersion?: string;
}) {
  return [
    "daily",
    String(puzzleKey),
    Number(gridSize),
    String(difficulty),
    String(generatorVersion),
  ].join("|");
}

function getDailySeedInput({
  puzzleKey,
  gridSize,
  difficulty,
  generatorVersion = DAILY_GENERATOR_VERSION,
  attemptIndex = null,
}: {
  puzzleKey: string;
  gridSize: number;
  difficulty: string;
  generatorVersion?: string;
  attemptIndex?: number | null;
}) {
  const fields = [
    `darkenn-${String(generatorVersion)}`,
    String(puzzleKey),
    Number(gridSize),
    String(difficulty),
  ];

  if (generatorVersion !== DAILY_GENERATOR_V1 && attemptIndex !== null) {
    fields.push(Number(attemptIndex));
  }

  return fields.join(":");
}

function hashString32(value: unknown) {
  const input = String(value);
  let hash = 5381;

  for (let index = 0; index < input.length; index += 1) {
    hash = (((hash << 5) + hash) + input.charCodeAt(index)) >>> 0;
  }

  return hash;
}

function formatDjb2Hash(value: string) {
  return `djb2-${hashString32(value).toString(16).padStart(8, "0")}`;
}

function createPuzzleHash(board: number[]) {
  if (!board.every((cell) => cell === 0 || cell === 1)) {
    throw new Error("Puzzle hash requires a binary board");
  }

  return formatDjb2Hash(board.join(""));
}

function createSeededRandom(seed: number) {
  let state = seed >>> 0;

  return function nextRandom() {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleInPlace(items: number[], random: () => number) {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
  }
}

function pickUniqueRandomIndexes(count: number, gridSize: number, random: () => number) {
  const available = Array.from(
    { length: gridSize * gridSize },
    (_, index) => index,
  );
  shuffleInPlace(available, random);
  return available.slice(0, count);
}

function createEmptyBoard(gridSize: number) {
  return new Array(gridSize * gridSize).fill(0);
}

function getNeighbourIndexes(index: number, gridSize: number) {
  const row = Math.floor(index / gridSize);
  const col = index % gridSize;
  const neighbours = [];

  if (row > 0) neighbours.push(index - gridSize);
  if (row < gridSize - 1) neighbours.push(index + gridSize);
  if (col > 0) neighbours.push(index - 1);
  if (col < gridSize - 1) neighbours.push(index + 1);

  return neighbours;
}

function toggleCellAndNeighbours(board: number[], index: number, gridSize: number) {
  const indexesToToggle = new Set([index, ...getNeighbourIndexes(index, gridSize)]);

  return board.map((cell, cellIndex) => (
    indexesToToggle.has(cellIndex) ? Number(!cell) : cell
  ));
}

function isBoardSolved(board: number[]) {
  return board.every((cell) => cell === 0);
}

function applyMovesToSolvedBoard(gridSize: number, appliedMoves: number[]) {
  return appliedMoves.reduce(
    (board, moveIndex) => toggleCellAndNeighbours(board, moveIndex, gridSize),
    createEmptyBoard(gridSize),
  );
}

function pickForcedMove(appliedMoves: number[], gridSize: number, random: () => number) {
  const cellCount = gridSize * gridSize;
  const usedMoves = new Set(appliedMoves);
  const unusedMoves = Array.from({ length: cellCount }, (_, index) => index)
    .filter((index) => !usedMoves.has(index));

  if (unusedMoves.length > 0) {
    return unusedMoves[Math.floor(random() * unusedMoves.length)];
  }

  return Math.floor(random() * cellCount);
}

function generateDailyPuzzle(
  puzzleKey: string,
  gridSize: number,
  difficulty: string,
  generatorVersion = DAILY_GENERATOR_VERSION,
) {
  if (generatorVersion === DAILY_GENERATOR_V1) {
    return generateDailyV1Puzzle(puzzleKey, gridSize, difficulty);
  }

  if (generatorVersion === DAILY_GENERATOR_VERSION) {
    return generateDailyV2Puzzle({ puzzleKey, gridSize, difficulty });
  }

  throw new Error(`Unsupported Daily generator version: ${generatorVersion}`);
}

function generateDailyV1Puzzle(
  puzzleKey: string,
  gridSize: number,
  difficulty: string,
) {
  const generatorVersion = DAILY_GENERATOR_V1;
  const identity = {
    puzzleKey,
    gridSize,
    difficulty,
    generatorVersion,
  };
  const random = createSeededRandom(hashString32(getDailySeedInput(identity)));
  const moveCount = getPuzzleMoveCount(gridSize, difficulty);

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const appliedMoves = pickUniqueRandomIndexes(moveCount, gridSize, random);
    const board = applyMovesToSolvedBoard(gridSize, appliedMoves);

    if (!isBoardSolved(board)) {
      return buildPuzzleResult(identity, board, appliedMoves);
    }
  }

  const appliedMoves = pickUniqueRandomIndexes(moveCount, gridSize, random);
  let board = applyMovesToSolvedBoard(gridSize, appliedMoves);

  if (isBoardSolved(board)) {
    const forcedMove = pickForcedMove(appliedMoves, gridSize, random);
    appliedMoves.push(forcedMove);
    board = toggleCellAndNeighbours(board, forcedMove, gridSize);
  }

  return buildPuzzleResult(identity, board, appliedMoves);
}

function generateDailyV2Puzzle({
  puzzleKey,
  gridSize,
  difficulty,
  maxAttempts = getDailyCalibrationAttemptLimit(gridSize, difficulty),
}: {
  puzzleKey: string;
  gridSize: number;
  difficulty: string;
  maxAttempts?: number;
}) {
  const generatorVersion = DAILY_GENERATOR_VERSION;
  const identity = {
    puzzleKey,
    gridSize,
    difficulty,
    generatorVersion,
  };
  const band = getDailyMinMoveBand(gridSize, difficulty);

  if (!band) {
    throw new Error(`Unsupported Daily v2 bracket: ${gridSize} ${difficulty}`);
  }

  const moveCount = getDailySourceMoveTarget(gridSize, difficulty) ?? getPuzzleMoveCount(gridSize, difficulty);
  let closestCandidate: { result: any; bandDistance: number } | null = null;

  for (let attemptIndex = 0; attemptIndex < maxAttempts; attemptIndex += 1) {
    const seedInput = getDailySeedInput({ ...identity, attemptIndex });
    const random = createSeededRandom(hashString32(seedInput));
    const appliedMoves = pickUniqueRandomIndexes(moveCount, gridSize, random);
    const board = applyMovesToSolvedBoard(gridSize, appliedMoves);
    const solverResult = solveBoard(board, gridSize);

    if (!solverResult || isBoardSolved(board)) continue;

    const minMoves = solverResult.moveCount;
    const candidate = buildPuzzleResult(identity, board, appliedMoves, {
      minMoves,
      solution: solverResult.moveIndexes,
      calibrationMatched: isMinMovesInBand(minMoves, band),
      calibrationAttempt: attemptIndex + 1,
      puzzleSeed: seedInput,
    });
    const distance = getBandDistance(minMoves, band);

    if (
      !closestCandidate ||
      distance < closestCandidate.bandDistance ||
      (
        distance === closestCandidate.bandDistance &&
        candidate.minMoves > closestCandidate.result.minMoves
      )
    ) {
      closestCandidate = { result: candidate, bandDistance: distance };
    }

    if (candidate.calibrationMatched) {
      return candidate;
    }
  }

  if (!closestCandidate) {
    throw new Error("Daily v2 calibration could not produce a solvable puzzle");
  }

  return {
    ...closestCandidate.result,
    calibrationMatched: false,
    fallbackReason: "closest_min_moves",
  };
}

function buildPuzzleResult(
  identity: {
    puzzleKey: string;
    gridSize: number;
    difficulty: string;
    generatorVersion: string;
  },
  board: number[],
  appliedMoves: number[],
  metadata: Record<string, unknown> = {},
) {
  return {
    board,
    appliedMoves,
    puzzleHash: createPuzzleHash(board),
    canonicalIdentity: serializeDailyIdentity(identity),
    ...metadata,
  };
}

function buildToggleMatrix(gridSize: number) {
  const totalCells = gridSize * gridSize;
  const matrix = Array.from(
    { length: totalCells },
    () => new Array(totalCells).fill(0),
  );

  for (let pressIndex = 0; pressIndex < totalCells; pressIndex += 1) {
    const affectedIndexes = [pressIndex, ...getNeighbourIndexes(pressIndex, gridSize)];

    affectedIndexes.forEach((cellIndex) => {
      matrix[cellIndex][pressIndex] = 1;
    });
  }

  return matrix;
}

function solveBoard(board: number[], gridSize: number) {
  const totalCells = gridSize * gridSize;

  if (board.length !== totalCells) return null;

  const matrix = buildToggleMatrix(gridSize);
  const augmentedMatrix = matrix.map((row, rowIndex) => [
    ...row,
    board[rowIndex] & 1,
  ]);
  const elimination = reduceToRowEchelon(augmentedMatrix, totalCells);

  if (hasContradiction(elimination.matrix, totalCells)) return null;

  const particularSolution = buildParticularSolution(
    elimination.matrix,
    elimination.pivotColumns,
    totalCells,
  );
  const basisVectors = buildNullspaceBasis(
    elimination.matrix,
    elimination.pivotColumns,
    elimination.freeColumns,
    totalCells,
  );
  const bestSolution = findLowestWeightSolution(particularSolution, basisVectors);
  const moveIndexes = getMoveIndexes(bestSolution);
  const solvedBoard = applySolution(board, moveIndexes, gridSize);

  if (solvedBoard.some((cell) => cell !== 0)) return null;

  return {
    solution: bestSolution,
    moveIndexes,
    moveCount: moveIndexes.length,
  };
}

function applySolution(board: number[], moveIndexes: number[], gridSize: number) {
  return moveIndexes.reduce(
    (currentBoard, moveIndex) => toggleCellAndNeighbours(currentBoard, moveIndex, gridSize),
    [...board],
  );
}

function reduceToRowEchelon(sourceMatrix: number[][], variableCount: number) {
  const matrix = sourceMatrix.map((row) => [...row]);
  const pivotColumns = [];
  let pivotRow = 0;

  for (let column = 0; column < variableCount && pivotRow < matrix.length; column += 1) {
    const selectedRow = findPivotRow(matrix, pivotRow, column);

    if (selectedRow === -1) continue;

    swapRows(matrix, pivotRow, selectedRow);

    for (let row = 0; row < matrix.length; row += 1) {
      if (row !== pivotRow && matrix[row][column] === 1) {
        xorRows(matrix[row], matrix[pivotRow], column);
      }
    }

    pivotColumns.push(column);
    pivotRow += 1;
  }

  return {
    matrix,
    pivotColumns,
    freeColumns: getFreeColumns(pivotColumns, variableCount),
  };
}

function findPivotRow(matrix: number[][], startRow: number, column: number) {
  for (let row = startRow; row < matrix.length; row += 1) {
    if (matrix[row][column] === 1) return row;
  }

  return -1;
}

function swapRows(matrix: number[][], firstRow: number, secondRow: number) {
  if (firstRow === secondRow) return;

  [matrix[firstRow], matrix[secondRow]] = [matrix[secondRow], matrix[firstRow]];
}

function xorRows(targetRow: number[], pivotRow: number[], startColumn: number) {
  for (let column = startColumn; column < targetRow.length; column += 1) {
    targetRow[column] ^= pivotRow[column];
  }
}

function getFreeColumns(pivotColumns: number[], variableCount: number) {
  const pivotSet = new Set(pivotColumns);
  const freeColumns = [];

  for (let column = 0; column < variableCount; column += 1) {
    if (!pivotSet.has(column)) freeColumns.push(column);
  }

  return freeColumns;
}

function hasContradiction(matrix: number[][], variableCount: number) {
  return matrix.some((row) => (
    row.slice(0, variableCount).every((value) => value === 0)
    && row[variableCount] === 1
  ));
}

function buildParticularSolution(matrix: number[][], pivotColumns: number[], variableCount: number) {
  const solution = new Array(variableCount).fill(0);

  pivotColumns.forEach((pivotColumn, rowIndex) => {
    solution[pivotColumn] = matrix[rowIndex][variableCount];
  });

  return solution;
}

function buildNullspaceBasis(
  matrix: number[][],
  pivotColumns: number[],
  freeColumns: number[],
  variableCount: number,
) {
  return freeColumns.map((freeColumn) => {
    const basisVector = new Array(variableCount).fill(0);
    basisVector[freeColumn] = 1;

    pivotColumns.forEach((pivotColumn, rowIndex) => {
      basisVector[pivotColumn] = matrix[rowIndex][freeColumn];
    });

    return basisVector;
  });
}

function findLowestWeightSolution(particularSolution: number[], basisVectors: number[][]) {
  let bestSolution = particularSolution;
  let bestWeight = countOnes(particularSolution);
  const combinationCount = 2 ** basisVectors.length;

  for (let mask = 1; mask < combinationCount; mask += 1) {
    const candidate = [...particularSolution];

    basisVectors.forEach((basisVector, basisIndex) => {
      if ((mask & (1 << basisIndex)) !== 0) {
        xorVector(candidate, basisVector);
      }
    });

    const candidateWeight = countOnes(candidate);

    if (candidateWeight < bestWeight) {
      bestSolution = candidate;
      bestWeight = candidateWeight;
    }
  }

  return bestSolution;
}

function xorVector(targetVector: number[], sourceVector: number[]) {
  for (let index = 0; index < targetVector.length; index += 1) {
    targetVector[index] ^= sourceVector[index];
  }
}

function countOnes(values: number[]) {
  return values.reduce((total, value) => total + value, 0);
}

function getMoveIndexes(solution: number[]) {
  return solution
    .map((value, index) => (value === 1 ? index : null))
    .filter((index) => index !== null);
}

function validateTimeMs(timeMs: number, moves: number) {
  const minimumTimeMs = Math.max(300, moves * 120);
  return timeMs >= minimumTimeMs && timeMs <= MAX_TIME_MS;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function computeScore(gridSize: number, difficulty: string, moves: number, minMoves: number, timeMs: number) {
  const gridWeight = GRID_SCORE_WEIGHTS[gridSize];
  const difficultyWeight = DIFFICULTY_SCORE_WEIGHTS[difficulty];
  const expectedTimeSeconds = EXPECTED_TIME_SECONDS[gridSize]?.[difficulty];

  if (
    !gridWeight ||
    !difficultyWeight ||
    !expectedTimeSeconds ||
    !Number.isFinite(moves) ||
    !Number.isFinite(minMoves) ||
    !Number.isFinite(timeMs) ||
    moves <= 0 ||
    minMoves <= 0 ||
    timeMs <= 0
  ) {
    throw new Error("Invalid Daily score input.");
  }

  const timeSeconds = Math.max(timeMs / 1000, 1);
  const moveEfficiency = clamp(minMoves / moves, 0.35, 1.0);
  const rawTimeBonus = Math.pow(expectedTimeSeconds / timeSeconds, 0.165);
  const timeBonus = clamp(rawTimeBonus, 0.85, 1.15);

  return Math.max(
    0,
    Math.round(
      1000 *
      gridWeight *
      difficultyWeight *
      Math.sqrt(minMoves) *
      moveEfficiency *
      timeBonus,
    ),
  );
}

function buildSubmissionSignature(payload: SubmissionPayload) {
  return formatDjb2Hash(JSON.stringify({
    attempt_id: payload.attemptId,
    mode: payload.mode,
    puzzle_key: payload.puzzleKey,
    generator_version: payload.generatorVersion,
    grid_size: payload.gridSize,
    difficulty: payload.difficulty,
    move_sequence: payload.moveSequence,
    time_ms: payload.timeMs,
  }));
}

function isUniqueViolation(error: any) {
  return error?.code === "23505";
}

async function writeAudit(
  supabase: any,
  {
    accepted,
    attempt,
    payload,
    code,
    details = {},
  }: {
    accepted: boolean;
    attempt?: any;
    payload?: SubmissionPayload;
    code?: string;
    details?: Record<string, unknown>;
  },
) {
  try {
    await supabase.rpc("write_daily_score_audit", {
      p_attempt_id: attempt?.id ?? payload?.attemptId ?? null,
      p_user_id: attempt?.user_id ?? null,
      p_mode: attempt?.mode ?? payload?.mode ?? "daily",
      p_puzzle_key: attempt?.puzzle_key ?? payload?.puzzleKey ?? null,
      p_grid_size: attempt?.grid_size ?? payload?.gridSize ?? null,
      p_difficulty: attempt?.difficulty ?? payload?.difficulty ?? null,
      p_generator_version: attempt?.generator_version ?? payload?.generatorVersion ?? null,
      p_accepted: accepted,
      p_rejection_code: accepted ? null : code,
      p_rejection_details: details,
      p_validation_version: VALIDATION_VERSION,
    });
  } catch {
    // Validation must never leak details or fail open because audit logging failed.
  }
}

async function rejectWithAudit(
  supabase: any,
  error: string,
  code: string,
  status: number,
  {
    attempt,
    payload,
    details = {},
  }: {
    attempt?: any;
    payload?: SubmissionPayload;
    details?: Record<string, unknown>;
  } = {},
) {
  await writeAudit(supabase, {
    accepted: false,
    attempt,
    payload,
    code,
    details,
  });

  return jsonResponse({ ok: false, error, code }, status);
}

async function loadExistingScore(supabase: any, attempt: any) {
  const byAttempt = await supabase
    .from("daily_scores")
    .select("id,attempt_id,user_id,nickname,mode,puzzle_key,grid_size,difficulty,generator_version,moves,min_moves,time_ms,score,puzzle_hash,validation_version,submission_signature,created_at")
    .eq("attempt_id", attempt.id)
    .maybeSingle();

  if (byAttempt.error) return { ok: false, error: byAttempt.error };
  if (byAttempt.data) return { ok: true, score: byAttempt.data };

  const byBracket = await supabase
    .from("daily_scores")
    .select("id,attempt_id,user_id,nickname,mode,puzzle_key,grid_size,difficulty,generator_version,moves,min_moves,time_ms,score,puzzle_hash,validation_version,submission_signature,created_at")
    .eq("user_id", attempt.user_id)
    .eq("mode", attempt.mode)
    .eq("puzzle_key", attempt.puzzle_key)
    .eq("grid_size", attempt.grid_size)
    .eq("difficulty", attempt.difficulty)
    .eq("generator_version", attempt.generator_version)
    .maybeSingle();

  if (byBracket.error) return { ok: false, error: byBracket.error };
  return { ok: true, score: byBracket.data ?? null };
}

async function loadRank(supabase: any, scoreRow: any) {
  const { data, error } = await supabase
    .from("daily_scores")
    .select("id")
    .eq("mode", scoreRow.mode)
    .eq("puzzle_key", scoreRow.puzzle_key)
    .eq("grid_size", scoreRow.grid_size)
    .eq("difficulty", scoreRow.difficulty)
    .eq("generator_version", scoreRow.generator_version)
    .order("score", { ascending: false })
    .order("moves", { ascending: true })
    .order("time_ms", { ascending: true })
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });

  if (error || !Array.isArray(data)) return null;

  const index = data.findIndex((row: any) => row.id === scoreRow.id);
  return index === -1 ? null : index + 1;
}

function scoreResponse(scoreRow: any, rankPosition: number | null, idempotent = false) {
  return jsonResponse({
    ok: true,
    accepted: true,
    idempotent,
    result: {
      nickname: scoreRow.nickname,
      mode: scoreRow.mode,
      puzzle_key: scoreRow.puzzle_key,
      grid_size: scoreRow.grid_size,
      difficulty: scoreRow.difficulty,
      generator_version: scoreRow.generator_version,
      moves: scoreRow.moves,
      min_moves: scoreRow.min_moves,
      time_ms: scoreRow.time_ms,
      score: scoreRow.score,
      puzzle_hash: scoreRow.puzzle_hash,
      validation_version: scoreRow.validation_version,
      created_at: scoreRow.created_at,
      rank_position: rankPosition,
    },
  });
}

function payloadMatchesAttempt(payload: SubmissionPayload, attempt: any) {
  return (
    attempt.id === payload.attemptId &&
    attempt.mode === payload.mode &&
    String(attempt.puzzle_key) === payload.puzzleKey &&
    attempt.grid_size === payload.gridSize &&
    attempt.difficulty === payload.difficulty &&
    attempt.generator_version === payload.generatorVersion
  );
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed.", code: "method_not_allowed" }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const secretKey = getSupabaseSecretKey();
  if (!supabaseUrl || !secretKey) {
    return jsonResponse({ ok: false, error: "Daily scoring is not configured.", code: "server_not_configured" }, 500);
  }

  const supabase = createClient(supabaseUrl, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const token = getBearerToken(request);
  if (!token) {
    return jsonResponse({ ok: false, error: "Sign in before submitting Daily.", code: "signed_out" }, 401);
  }

  if (isRequestTooLarge(request)) {
    return jsonResponse({ ok: false, error: "Daily score request is too large.", code: "request_too_large" }, 413);
  }

  const userResult = await getVerifiedUser(supabase, token);
  if (!userResult.ok) {
    return jsonResponse({ ok: false, error: userResult.error, code: userResult.code }, userResult.status);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "Invalid Daily score request.", code: "invalid_json" }, 400);
  }

  const validation = validatePayload(body);
  if (!validation.ok) {
    return jsonResponse({ ok: false, error: validation.error, code: validation.code }, validation.status);
  }

  const payload = validation.payload;
  const submissionSignature = buildSubmissionSignature(payload);
  const { data: attempt, error: attemptError } = await supabase
    .from("daily_attempts")
    .select("id,user_id,mode,puzzle_key,grid_size,difficulty,generator_version,status,revealed_at,completed_at,forfeited_at")
    .eq("id", payload.attemptId)
    .maybeSingle();

  if (attemptError) {
    return rejectWithAudit(supabase, "Daily attempt could not be loaded.", "attempt_load_failed", 500, { payload });
  }
  if (!attempt) {
    return rejectWithAudit(supabase, "Daily attempt was not found.", "attempt_not_found", 404, { payload });
  }
  if (attempt.user_id !== userResult.user.id) {
    return rejectWithAudit(supabase, "Daily attempt does not belong to this player.", "attempt_owner_mismatch", 403, { attempt, payload });
  }
  if (!payloadMatchesAttempt(payload, attempt)) {
    return rejectWithAudit(supabase, "Daily submission does not match the official attempt.", "attempt_identity_mismatch", 409, { attempt, payload });
  }

  const existingResult = await loadExistingScore(supabase, attempt);
  if (!existingResult.ok) {
    return rejectWithAudit(supabase, "Daily score could not be checked.", "existing_score_lookup_failed", 500, { attempt, payload });
  }
  if (existingResult.score) {
    if (existingResult.score.submission_signature === submissionSignature) {
      const rankPosition = await loadRank(supabase, existingResult.score);
      return scoreResponse(existingResult.score, rankPosition, true);
    }

    return rejectWithAudit(
      supabase,
      "This Daily attempt already has an official score.",
      "duplicate_submission_changed",
      409,
      { attempt, payload, details: { submission_signature: submissionSignature } },
    );
  }

  if (attempt.status === "completed") {
    return rejectWithAudit(supabase, "This Daily attempt is already completed.", "attempt_already_completed", 409, { attempt, payload });
  }
  if (attempt.status === "forfeited") {
    return rejectWithAudit(supabase, "Forfeited Daily attempts cannot be submitted.", "attempt_forfeited", 409, { attempt, payload });
  }
  if (attempt.status === "invalid") {
    return rejectWithAudit(supabase, "This Daily attempt is not eligible for submission.", "attempt_invalid", 409, { attempt, payload });
  }
  if (attempt.status !== "revealed") {
    return rejectWithAudit(supabase, "This Daily attempt cannot be submitted.", "attempt_not_submittable", 409, { attempt, payload });
  }

  const moves = payload.moveSequence.length;
  if (!validateTimeMs(payload.timeMs, moves)) {
    return rejectWithAudit(
      supabase,
      "Daily time is outside the accepted range.",
      "time_sanity_failed",
      422,
      { attempt, payload, details: { moves, time_ms: payload.timeMs } },
    );
  }

  const puzzle = generateDailyPuzzle(
    payload.puzzleKey,
    payload.gridSize,
    payload.difficulty,
    payload.generatorVersion,
  );
  const replayedBoard = payload.moveSequence.reduce(
    (board, moveIndex) => toggleCellAndNeighbours(board, moveIndex, payload.gridSize),
    [...puzzle.board],
  );

  if (!isBoardSolved(replayedBoard)) {
    return rejectWithAudit(
      supabase,
      "Daily move sequence does not solve the board.",
      "board_not_solved",
      422,
      { attempt, payload, details: { puzzle_hash: puzzle.puzzleHash } },
    );
  }

  const solverResult = solveBoard(puzzle.board, payload.gridSize);
  if (!solverResult || solverResult.moveCount <= 0 || solverResult.moveCount > moves) {
    return rejectWithAudit(
      supabase,
      "Daily solution could not be validated.",
      "minimum_moves_unavailable",
      500,
      { attempt, payload, details: { puzzle_hash: puzzle.puzzleHash } },
    );
  }

  const minMoves = solverResult.moveCount;
  let score: number;
  try {
    score = computeScore(payload.gridSize, payload.difficulty, moves, minMoves, payload.timeMs);
  } catch {
    return rejectWithAudit(
      supabase,
      "Daily score could not be calculated.",
      "score_unavailable",
      500,
      { attempt, payload, details: { moves, min_moves: minMoves } },
    );
  }
  const { data: profile, error: profileError } = await supabase
    .from("players")
    .select("nickname")
    .eq("user_id", userResult.user.id)
    .maybeSingle();

  if (profileError) {
    return rejectWithAudit(supabase, "Darkenn could not load your leaderboard profile.", "profile_load_failed", 500, { attempt, payload });
  }
  if (!profile?.nickname || !/^[A-Za-z0-9]{4,15}$/.test(profile.nickname)) {
    return rejectWithAudit(supabase, "Choose a leaderboard name before submitting Daily.", "profile_required", 409, { attempt, payload });
  }

  const scoreRow = {
    attempt_id: attempt.id,
    user_id: userResult.user.id,
    nickname: profile.nickname,
    mode: "daily",
    puzzle_key: payload.puzzleKey,
    grid_size: payload.gridSize,
    difficulty: payload.difficulty,
    generator_version: payload.generatorVersion,
    moves,
    min_moves: minMoves,
    time_ms: payload.timeMs,
    score,
    puzzle_hash: puzzle.puzzleHash,
    validation_version: VALIDATION_VERSION,
    submission_signature: submissionSignature,
  };

  const { data: insertedScore, error: scoreError } = await supabase
    .from("daily_scores")
    .insert(scoreRow)
    .select("id,attempt_id,user_id,nickname,mode,puzzle_key,grid_size,difficulty,generator_version,moves,min_moves,time_ms,score,puzzle_hash,validation_version,submission_signature,created_at")
    .single();

  if (scoreError) {
    if (isUniqueViolation(scoreError)) {
      const duplicateResult = await loadExistingScore(supabase, attempt);
      if (duplicateResult.ok && duplicateResult.score) {
        if (duplicateResult.score.submission_signature === submissionSignature) {
          const rankPosition = await loadRank(supabase, duplicateResult.score);
          return scoreResponse(duplicateResult.score, rankPosition, true);
        }
      }

      return rejectWithAudit(
        supabase,
        "This Daily attempt already has an official score.",
        "duplicate_submission_changed",
        409,
        { attempt, payload, details: { submission_signature: submissionSignature } },
      );
    }

    return rejectWithAudit(supabase, "Daily score could not be saved.", "score_insert_failed", 500, { attempt, payload });
  }

  await writeAudit(supabase, {
    accepted: true,
    attempt,
    payload,
    details: {
      canonical_identity: puzzle.canonicalIdentity,
      puzzle_hash: puzzle.puzzleHash,
      move_sequence_hash: formatDjb2Hash(JSON.stringify(payload.moveSequence)),
      submission_signature: submissionSignature,
      moves,
      min_moves: minMoves,
      time_ms: payload.timeMs,
      score,
    },
  });

  await supabase
    .from("daily_attempts")
    .update({
      status: "completed",
      completed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", attempt.id)
    .eq("user_id", userResult.user.id)
    .eq("status", "revealed");

  const rankPosition = await loadRank(supabase, insertedScore);
  return scoreResponse(insertedScore, rankPosition, false);
});
