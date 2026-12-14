// Shared app constants for the Darkenn shell.
export const APP_NAME = "Darkenn";

export const GRID_SIZE_OPTIONS = [3, 4, 5, 6, 7];

export const DIFFICULTY_CONFIG = {
  easy: 0.25,
  medium: 0.45,
  hard: 0.65,
  expert: 0.80,
};

export const GAME_MODES = ["casual", "daily", "fold"];

export const GENERATOR_VERSION = 'daily-v2';

export function getPuzzleKeyUTC() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
