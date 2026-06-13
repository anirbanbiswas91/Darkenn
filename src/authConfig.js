export const SUPABASE_BROWSER_MODULE_URL =
  "https://esm.sh/@supabase/supabase-js@2.108.1?bundle";

export const SUPABASE_AUTH_CONFIG = Object.freeze({
  url: "https://vyfelfwnclzswmgntzwi.supabase.co",
  publishableKey: "sb_publishable_Exa3O0VjZcmp-vZt0h8kLg_OLhI-wPm",
  googleClientId: "139019363353-li8504pbta6vjvntftl3p85f4ksdepbm.apps.googleusercontent.com",
  storageKey: "darkenn:auth:v1",
  previewOrigins: [
    "https://darkenn.pages.dev",
    "https://darkenn-qa-87876585.pages.dev",
  ],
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
