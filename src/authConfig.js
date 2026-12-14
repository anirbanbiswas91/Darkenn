export const SUPABASE_BROWSER_MODULE_URL =
  "https://esm.sh/@supabase/supabase-js@2.108.1?bundle";

const PRODUCTION_CONFIG = Object.freeze({
  url: "https://vyfelfwnclzswmgntzwi.supabase.co",
  publishableKey: "sb_publishable_Exa3O0VjZcmp-vZt0h8kLg_OLhI-wPm",
  googleClientId: "139019363353-li8504pbta6vjvntftl3p85f4ksdepbm.apps.googleusercontent.com",
  storageKey: "darkenn:auth:v1",
});

const LOCAL_ORIGIN = "http://127.0.0.1:8000";
const PRODUCTION_ORIGINS = new Set([
  "https://darkenn.com",
  "https://www.darkenn.com",
]);

// Cloudflare also serves this bundle at public branch URLs. Only the two
// production origins should initialize the live client, even for public reads.
export function authConfigForOrigin(origin) {
  return PRODUCTION_ORIGINS.has(origin) ? PRODUCTION_CONFIG : null;
}

export const SUPABASE_AUTH_CONFIG = authConfigForOrigin(globalThis.location?.origin);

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
  if (!config || (config === PRODUCTION_CONFIG && !PRODUCTION_ORIGINS.has(origin))) return null;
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
