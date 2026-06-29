export const SUPABASE_BROWSER_MODULE_URL =
  "https://esm.sh/@supabase/supabase-js@2.108.1?bundle";

// CrazyGames build: auth is disabled and NO Supabase/Google keys are shipped.
// Empty url/publishableKey/googleClientId make isSupabaseAuthConfigured() and
// isGoogleIdentityConfigured() return false, so authSession.initialize() returns
// a signed-out snapshot with zero network calls and getClient() stays null —
// which makes the entire leaderboard/daily-backend stack inert. To restore the
// full darkenn.com build, put the real values back (and flip PLATFORM in config.js).
export const SUPABASE_AUTH_CONFIG = Object.freeze({
  url: "",
  publishableKey: "",
  googleClientId: "",
  storageKey: "darkenn:auth:v1",
  previewOrigins: [],
});

const LOCAL_ORIGIN = "http://127.0.0.1:8000";
const PRODUCTION_ORIGINS = new Set([
  "https://darkenn.com",
  "https://www.darkenn.com",
]);
const QA_PAGES_HOST = "darkenn-qa-87876585.pages.dev";
const QA_DEPLOYMENT_HOST_PATTERN = new RegExp(`^[a-f0-9]{8}\\.${QA_PAGES_HOST.replaceAll(".", "\\.")}$`);

export function isSupabaseAuthConfigured(config = SUPABASE_AUTH_CONFIG) {
  return Boolean(
    config?.url?.startsWith("https://") &&
    config?.publishableKey &&
    !config.publishableKey.startsWith("PASTE_"),
  );
}

export function isGoogleIdentityConfigured(config = SUPABASE_AUTH_CONFIG) {
  return Boolean(
    config?.googleClientId &&
    !config.googleClientId.startsWith("PASTE_"),
  );
}

export function getApprovedAuthRedirectUrl(
  locationLike = globalThis.location,
  config = SUPABASE_AUTH_CONFIG,
  options = {},
) {
  const origin = locationLike?.origin ?? "";
  const redirectPath = options.path === "/auth-callback.html"
    ? "/auth-callback.html"
    : "/";
  const previewOrigins = new Set(config?.previewOrigins ?? []);
  const approved =
    origin === LOCAL_ORIGIN ||
    PRODUCTION_ORIGINS.has(origin) ||
    previewOrigins.has(origin) ||
    isApprovedQaDeploymentOrigin(origin);

  if (!approved) return null;
  return `${origin}${redirectPath}`;
}

function isApprovedQaDeploymentOrigin(origin) {
  try {
    const url = new URL(origin);
    return url.protocol === "https:" &&
      QA_DEPLOYMENT_HOST_PATTERN.test(url.hostname);
  } catch {
    return false;
  }
}
