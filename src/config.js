// Shared app constants for the Darkenn shell.
export const APP_NAME = "Darkenn";

export const GRID_SIZE_OPTIONS = [3, 4, 5, 6, 7];

export const DIFFICULTY_CONFIG = {
  easy: 0.25,
  medium: 0.45,
  hard: 0.65,
  expert: 0.80,
};

export const GAME_MODES = ['casual', 'daily'];

export const GENERATOR_VERSION = 'daily-v2';

// Platform / feature flags. This branch (crazygames/basic-launch) ships an
// instant-play, fully local build for CrazyGames Basic Launch: no external
// login, no Supabase/backend, no global leaderboard redirect, no ads/donations.
// Gate every external system behind these flags so the build stays mergeable
// with main. Flip these (or swap this block) to restore the full darkenn.com build.
export const PLATFORM = {
  target: "crazygames",
  isCrazyGames: true,

  enableAuth: false,
  enableSupabase: false,
  enableExternalLeaderboard: false,
  enableExternalLeaderboardRedirect: false,
  enableOnlineScoreSubmission: false,
  enableExternalLinks: false,
  enableDonations: false,
  enableAnalytics: false,
  enableAds: false,
  enableCrazyGamesSDK: false,

  // Kept ON — these are fully local:
  enableDailyChallenge: true,
  enablePracticeMode: true,
  enableLocalStats: true,
};

export function getPuzzleKeyUTC() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
