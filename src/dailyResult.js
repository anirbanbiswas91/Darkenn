// Versioned Daily Challenge persistence. This module owns local attempt state,
// reveal consumption, legacy migration, and completion bests without DOM access.

export const DAILY_RECORD_SCHEMA_VERSION = 2;
export const DAILY_STORAGE_PREFIX = "darkenn:daily:v2";
const LEGACY_DAILY_STORAGE_PREFIX = "darkenn:daily:v1";

const VALID_STATUSES = new Set(["idle", "running", "completed", "forfeited"]);

export function createDailyIdentity({
  puzzleKey,
  gridSize,
  difficulty,
  generatorVersion,
}) {
  return {
    puzzleKey: String(puzzleKey),
    gridSize: Number(gridSize),
    difficulty: String(difficulty),
    generatorVersion: String(generatorVersion),
  };
}

export function getDailyStorageKey(identityInput) {
  const identity = createDailyIdentity(identityInput);
  return [
    DAILY_STORAGE_PREFIX,
    identity.puzzleKey,
    identity.gridSize,
    identity.difficulty,
    identity.generatorVersion,
  ].join(":");
}

function getLegacyStorageKey(identity) {
  return [
    LEGACY_DAILY_STORAGE_PREFIX,
    identity.puzzleKey,
    identity.gridSize,
    identity.difficulty,
  ].join(":");
}

function getLocalStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function resolveStorage(options) {
  if (Object.hasOwn(options, "storage")) return options.storage;
  return getLocalStorage();
}

function createDefaultRecord(identity, overrides = {}) {
  return {
    schemaVersion: DAILY_RECORD_SCHEMA_VERSION,
    ...identity,
    officialRevealConsumed: false,
    revealedAt: null,
    status: "idle",
    attemptCount: 0,
    completed: false,
    bestMoves: null,
    bestTimeMs: null,
    completedAt: null,
    ...overrides,
  };
}

function toNullableNonNegativeInteger(value) {
  if (value === null || value === undefined) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return null;
  return Math.round(number);
}

function toNonNegativeInteger(value, fallback = 0) {
  return toNullableNonNegativeInteger(value) ?? fallback;
}

function normalizeRecord(value, identity) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (value.schemaVersion !== DAILY_RECORD_SCHEMA_VERSION) return null;

  const storedIdentity = createDailyIdentity(value);
  if (
    storedIdentity.puzzleKey !== identity.puzzleKey ||
    storedIdentity.gridSize !== identity.gridSize ||
    storedIdentity.difficulty !== identity.difficulty ||
    storedIdentity.generatorVersion !== identity.generatorVersion
  ) {
    return null;
  }

  return createDefaultRecord(identity, {
    officialRevealConsumed: Boolean(value.officialRevealConsumed),
    revealedAt: toNullableNonNegativeInteger(value.revealedAt),
    status: VALID_STATUSES.has(value.status) ? value.status : "idle",
    attemptCount: toNonNegativeInteger(value.attemptCount),
    completed: Boolean(value.completed),
    bestMoves: toNullableNonNegativeInteger(value.bestMoves),
    bestTimeMs: toNullableNonNegativeInteger(value.bestTimeMs),
    completedAt: toNullableNonNegativeInteger(value.completedAt),
  });
}

function normalizeLegacyRecord(value, identity) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;

  const completed = Boolean(value.completed);
  const attemptCount = toNonNegativeInteger(value.attempts);
  const officialRevealConsumed = completed || attemptCount > 0;

  return createDefaultRecord(identity, {
    officialRevealConsumed,
    revealedAt: officialRevealConsumed
      ? toNullableNonNegativeInteger(value.completedAt)
      : null,
    status: completed ? "completed" : "idle",
    attemptCount,
    completed,
    bestMoves: toNullableNonNegativeInteger(value.bestMoves),
    bestTimeMs: toNullableNonNegativeInteger(value.bestTimeMs),
    completedAt: toNullableNonNegativeInteger(value.completedAt),
  });
}

function readJson(storage, key) {
  const raw = storage.getItem(key);
  if (raw === null) return { kind: "missing", value: null };

  try {
    return { kind: "value", value: JSON.parse(raw) };
  } catch {
    return { kind: "corrupt", value: null };
  }
}

function writeRecord(storage, identity, record) {
  storage.setItem(getDailyStorageKey(identity), JSON.stringify(record));
}

function readDailyRecord(identityInput, options = {}) {
  const identity = createDailyIdentity(identityInput);
  const storage = resolveStorage(options);

  if (!storage) {
    return { identity, storage: null, kind: "unavailable", record: null };
  }

  try {
    const current = readJson(storage, getDailyStorageKey(identity));
    if (current.kind === "corrupt") {
      return { identity, storage, kind: "corrupt", record: null };
    }
    if (current.kind === "value") {
      const record = normalizeRecord(current.value, identity);
      return {
        identity,
        storage,
        kind: record ? "valid" : "corrupt",
        record,
      };
    }

    const legacy = readJson(storage, getLegacyStorageKey(identity));
    if (legacy.kind === "corrupt") {
      return { identity, storage, kind: "corrupt", record: null };
    }
    if (legacy.kind === "value") {
      const record = normalizeLegacyRecord(legacy.value, identity);
      if (!record) {
        return { identity, storage, kind: "corrupt", record: null };
      }

      try {
        writeRecord(storage, identity, record);
      } catch {
        // The migrated value is still safe for this session. A later reveal
        // remains practice-only because the legacy record consumed eligibility.
      }
      return { identity, storage, kind: "migrated", record };
    }

    return { identity, storage, kind: "missing", record: null };
  } catch {
    return { identity, storage, kind: "unavailable", record: null };
  }
}

// Returns the stored record for one exact Daily identity. Corrupt data is
// represented as a fail-closed consumed record so callers never grant eligibility.
export function loadDailyResult(identityInput, options = {}) {
  const read = readDailyRecord(identityInput, options);

  if (read.kind === "missing" || read.kind === "unavailable") return null;
  if (read.kind === "corrupt") {
    return createDefaultRecord(read.identity, {
      officialRevealConsumed: true,
    });
  }
  return read.record;
}

// Consumes the one official reveal before the caller exposes the board.
// `official` is true only when a previously unconsumed record is durably written.
export function consumeDailyReveal(identityInput, options = {}) {
  const read = readDailyRecord(identityInput, options);
  const now = toNonNegativeInteger(options.now ?? Date.now());
  const previous = read.record ?? createDefaultRecord(read.identity, {
    officialRevealConsumed: read.kind === "corrupt",
  });
  const wasConsumed =
    previous.officialRevealConsumed ||
    read.kind === "corrupt" ||
    read.kind === "unavailable";
  const record = {
    ...previous,
    officialRevealConsumed: true,
    revealedAt: previous.revealedAt ?? now,
    status: "running",
    attemptCount: previous.attemptCount + 1,
  };

  if (!read.storage) {
    return { official: false, persisted: false, record };
  }

  try {
    writeRecord(read.storage, read.identity, record);
    return {
      official: !wasConsumed,
      persisted: true,
      record,
    };
  } catch {
    return { official: false, persisted: false, record };
  }
}

// Assembles the full local completion payload. The future network DTO will be
// narrower and server-authoritative; this object remains useful for local state.
export function buildDailyCompletion(state, generatorVersion) {
  return {
    mode: "daily",
    generatorVersion,
    puzzleKey: state.puzzleKey,
    gridSize: state.gridSize,
    difficulty: state.difficulty,
    moves: state.moves,
    timeMs: Math.round(state.timerMs),
    usedHint: state.usedHint,
    usedSolver: state.usedSolver,
    moveSequence: [...state.moveSequence],
    completedAt: state.runEndedAt ?? Date.now(),
  };
}

// Persists a completion without incrementing attemptCount; reveal consumption
// already counted the attempt. Practice runs may improve local bests.
export function saveDailyResult(completion, options = {}) {
  const identity = createDailyIdentity(completion);
  const read = readDailyRecord(identity, options);
  if (!read.storage) return null;

  const record = read.record ?? createDefaultRecord(identity, {
    officialRevealConsumed: true,
    attemptCount: 1,
  });
  const updated = {
    ...record,
    officialRevealConsumed: true,
    status: "completed",
    completed: true,
    attemptCount: Math.max(1, record.attemptCount),
  };

  const isClean = !completion.usedHint && !completion.usedSolver;
  if (isClean && isBetterRun(completion, updated)) {
    updated.bestMoves = toNonNegativeInteger(completion.moves);
    updated.bestTimeMs = toNonNegativeInteger(completion.timeMs);
    updated.completedAt = toNonNegativeInteger(completion.completedAt);
  }

  try {
    writeRecord(read.storage, identity, updated);
    return updated;
  } catch {
    return null;
  }
}

export function saveDailyAttemptStatus(identityInput, status, options = {}) {
  if (!VALID_STATUSES.has(status)) return null;

  const read = readDailyRecord(identityInput, options);
  if (!read.storage || !read.record) return null;

  const updated = {
    ...read.record,
    status,
  };

  try {
    writeRecord(read.storage, read.identity, updated);
    return updated;
  } catch {
    return null;
  }
}

function isBetterRun(completion, record) {
  if (record.bestMoves === null || record.bestMoves === undefined) return true;
  if (completion.moves !== record.bestMoves) {
    return completion.moves < record.bestMoves;
  }
  return completion.timeMs < record.bestTimeMs;
}
