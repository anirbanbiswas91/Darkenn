import { DIFFICULTY_CONFIG, GRID_SIZE_OPTIONS } from "./config.js";

export const AUTH_INTENT_STORAGE_KEY = "darkenn:auth-intent:v1";

const ALLOWED_RETURN_PATHS = new Set(["/", "/index.html"]);

function isValidDailyBracket(gridSize, difficulty) {
  if (!GRID_SIZE_OPTIONS.includes(gridSize) || gridSize < 4) return false;
  if (!Object.hasOwn(DIFFICULTY_CONFIG, difficulty)) return false;
  return !(gridSize === 4 && difficulty === "easy");
}

export function sanitizeReturnPath(returnPath) {
  if (typeof returnPath !== "string") return "/";

  try {
    const parsed = new URL(returnPath, "https://darkenn.invalid");
    if (parsed.origin !== "https://darkenn.invalid") return "/";
    return ALLOWED_RETURN_PATHS.has(parsed.pathname) ? parsed.pathname : "/";
  } catch {
    return "/";
  }
}

export function createAuthIntent({
  mode,
  gridSize,
  difficulty,
  returnPath,
}) {
  const normalizedGridSize = Number(gridSize);
  if (mode !== "daily") return null;
  if (!isValidDailyBracket(normalizedGridSize, difficulty)) return null;

  return {
    mode: "daily",
    gridSize: normalizedGridSize,
    difficulty,
    returnPath: sanitizeReturnPath(returnPath),
  };
}

export function saveAuthIntent(storage, intent) {
  const safeIntent = createAuthIntent(intent ?? {});
  if (!storage || !safeIntent) return false;

  try {
    storage.setItem(AUTH_INTENT_STORAGE_KEY, JSON.stringify(safeIntent));
    return true;
  } catch {
    return false;
  }
}

export function clearAuthIntent(storage) {
  try {
    storage?.removeItem(AUTH_INTENT_STORAGE_KEY);
  } catch {
    // Storage failure is non-fatal because no account redirect has started yet.
  }
}

export function loadAuthIntent(storage) {
  if (!storage) return null;

  try {
    const raw = storage.getItem(AUTH_INTENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return createAuthIntent(parsed);
  } catch {
    return null;
  }
}

export function consumeAuthIntent(storage) {
  const intent = loadAuthIntent(storage);
  clearAuthIntent(storage);
  return intent;
}
