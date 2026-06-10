import {
  SUPABASE_AUTH_CONFIG,
  SUPABASE_BROWSER_MODULE_URL,
  getApprovedAuthRedirectUrl,
  isSupabaseAuthConfigured,
} from "./authConfig.js";
import {
  clearAuthIntent,
  consumeAuthIntent,
  saveAuthIntent,
} from "./authIntent.js";

const AUTH_QUERY_KEYS = [
  "code",
  "error",
  "error_code",
  "error_description",
];

const INITIAL_SNAPSHOT = Object.freeze({
  status: "loading",
  userId: null,
  error: null,
});

async function loadSupabaseBrowserClient() {
  return import(SUPABASE_BROWSER_MODULE_URL);
}

function hasOAuthResponse(locationLike) {
  if (!locationLike?.href) return false;
  const url = new URL(locationLike.href);
  return AUTH_QUERY_KEYS.some((key) => url.searchParams.has(key));
}

function getOAuthError(locationLike) {
  if (!locationLike?.href) return null;
  const url = new URL(locationLike.href);
  return url.searchParams.get("error_description") ||
    url.searchParams.get("error") ||
    null;
}

export function cleanOAuthUrl(locationLike, historyLike) {
  if (!hasOAuthResponse(locationLike) || !historyLike?.replaceState) return;

  const url = new URL(locationLike.href);
  AUTH_QUERY_KEYS.forEach((key) => url.searchParams.delete(key));
  const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
  historyLike.replaceState(null, "", cleanUrl);
}

export function createAuthSession({
  config = SUPABASE_AUTH_CONFIG,
  clientModuleLoader = loadSupabaseBrowserClient,
  locationLike = globalThis.location,
  historyLike = globalThis.history,
  intentStorage = globalThis.sessionStorage,
  onChange = () => {},
} = {}) {
  let client = null;
  let subscription = null;
  let snapshot = { ...INITIAL_SNAPSHOT };

  function publish(nextSnapshot) {
    snapshot = {
      status: nextSnapshot.status,
      userId: nextSnapshot.userId ?? null,
      error: nextSnapshot.error ?? null,
    };
    onChange({ ...snapshot });
  }

  function applySession(session) {
    if (session?.user?.id) {
      publish({
        status: "signed-in",
        userId: session.user.id,
        error: null,
      });
    } else {
      publish({
        status: "signed-out",
        userId: null,
        error: null,
      });
    }
  }

  async function initialize() {
    if (!isSupabaseAuthConfigured(config)) {
      cleanOAuthUrl(locationLike, historyLike);
      publish({
        status: "unavailable",
        error: "Google sign-in is not configured yet.",
      });
      return { snapshot: { ...snapshot }, intent: null };
    }

    const callbackError = getOAuthError(locationLike);

    try {
      const module = await clientModuleLoader();
      client = module.createClient(config.url, config.publishableKey, {
        auth: {
          autoRefreshToken: true,
          detectSessionInUrl: true,
          flowType: "pkce",
          persistSession: true,
          storageKey: config.storageKey,
        },
      });

      const authListener = client.auth.onAuthStateChange((_event, session) => {
        applySession(session);
      });
      subscription = authListener?.data?.subscription ?? null;

      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      applySession(data?.session ?? null);
      cleanOAuthUrl(locationLike, historyLike);

      if (callbackError) {
        publish({
          status: "error",
          error: "Google sign-in did not finish. Please try again.",
        });
        return { snapshot: { ...snapshot }, intent: null };
      }

      const intent = snapshot.status === "signed-in"
        ? consumeAuthIntent(intentStorage)
        : null;
      return { snapshot: { ...snapshot }, intent };
    } catch {
      cleanOAuthUrl(locationLike, historyLike);
      publish({
        status: "error",
        error: "Google sign-in is temporarily unavailable.",
      });
      return { snapshot: { ...snapshot }, intent: null };
    }
  }

  async function signInWithGoogle(intent) {
    if (!client || !isSupabaseAuthConfigured(config)) {
      return {
        ok: false,
        error: "Google sign-in is not configured yet.",
      };
    }

    const redirectTo = getApprovedAuthRedirectUrl(locationLike, config);
    if (!redirectTo) {
      return {
        ok: false,
        error: "Google sign-in is unavailable from this address.",
      };
    }

    if (intent && !saveAuthIntent(intentStorage, intent)) {
      return {
        ok: false,
        error: "Darkenn could not preserve your Daily selection.",
      };
    }
    if (!intent) clearAuthIntent(intentStorage);

    const { error } = await client.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        scopes: "openid email profile",
      },
    });

    if (error) {
      return {
        ok: false,
        error: "Google sign-in could not start. Please try again.",
      };
    }

    return { ok: true, error: null };
  }

  async function signOut() {
    if (!client) {
      return {
        ok: false,
        error: "No account session is available.",
      };
    }

    const { error } = await client.auth.signOut();
    if (error) {
      return {
        ok: false,
        error: "Darkenn could not sign out. Please try again.",
      };
    }

    applySession(null);
    return { ok: true, error: null };
  }

  function destroy() {
    subscription?.unsubscribe?.();
    subscription = null;
    client = null;
  }

  return {
    destroy,
    getSnapshot: () => ({ ...snapshot }),
    initialize,
    signInWithGoogle,
    signOut,
  };
}
