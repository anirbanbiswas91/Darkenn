import {
  SUPABASE_AUTH_CONFIG,
  SUPABASE_BROWSER_MODULE_URL,
  getApprovedAuthRedirectUrl,
  isGoogleIdentityConfigured,
  isSupabaseAuthConfigured,
} from "./authConfig.js?v=polish-feedback-r3";
import {
  clearAuthIntent,
  consumeAuthIntent,
  createAuthIntent,
  saveAuthIntent,
} from "./authIntent.js?v=polish-feedback-r3";

export const AUTH_PROVIDERS = Object.freeze({
  google: "google",
  twitch: "twitch",
});

const ALLOWED_PROVIDER_SET = new Set(Object.values(AUTH_PROVIDERS));

const AUTH_QUERY_KEYS = [
  "code",
  "error",
  "error_code",
  "error_description",
];

const INITIAL_SNAPSHOT = Object.freeze({
  status: "loading",
  userId: null,
  providers: [],
  activeProvider: null,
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

function getSessionProviders(session) {
  const providers = new Set();
  const identities = Array.isArray(session?.user?.identities)
    ? session.user.identities
    : [];

  identities.forEach((identity) => {
    if (typeof identity?.provider === "string") {
      providers.add(identity.provider);
    }
  });

  const metadataProvider = session?.user?.app_metadata?.provider;
  if (typeof metadataProvider === "string") {
    providers.add(metadataProvider);
  }

  return Array.from(providers);
}

export function hasAllowedAuthProvider(providers) {
  return Array.isArray(providers) &&
    providers.some((provider) => ALLOWED_PROVIDER_SET.has(provider));
}

export function isAllowedAuthProvider(provider) {
  return ALLOWED_PROVIDER_SET.has(provider);
}

function createSafeIntent(intent) {
  if (!intent) return null;
  return createAuthIntent(intent);
}

export function cleanOAuthUrl(locationLike, historyLike) {
  if (!hasOAuthResponse(locationLike) || !historyLike?.replaceState) return;

  const url = new URL(locationLike.href);
  AUTH_QUERY_KEYS.forEach((key) => url.searchParams.delete(key));
  const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
  historyLike.replaceState(null, "", cleanUrl);
}

function getDefaultSessionStorage() {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

export function createAuthSession({
  config = SUPABASE_AUTH_CONFIG,
  clientModuleLoader = loadSupabaseBrowserClient,
  locationLike = globalThis.location,
  historyLike = globalThis.history,
  intentStorage = getDefaultSessionStorage(),
  onChange = () => {},
} = {}) {
  let client = null;
  let subscription = null;
  let snapshot = { ...INITIAL_SNAPSHOT };

  function publish(nextSnapshot) {
    const providers = Array.isArray(nextSnapshot.providers)
      ? [...nextSnapshot.providers]
      : [];
    snapshot = {
      status: nextSnapshot.status,
      userId: nextSnapshot.userId ?? null,
      providers,
      activeProvider: nextSnapshot.activeProvider ?? providers[0] ?? null,
      error: nextSnapshot.error ?? null,
    };
    onChange({ ...snapshot });
  }

  function applySession(session) {
    if (session?.user?.id) {
      const providers = getSessionProviders(session);
      if (!hasAllowedAuthProvider(providers)) {
        publish({
          status: "error",
          userId: null,
          providers,
          error: "Use Google or Twitch for official Daily ranking.",
        });
        return;
      }

      publish({
        status: "signed-in",
        userId: session.user.id,
        providers,
        activeProvider: providers.find((provider) => ALLOWED_PROVIDER_SET.has(provider)) ?? null,
        error: null,
      });
    } else {
      publish({
        status: "signed-out",
        userId: null,
        providers: [],
        activeProvider: null,
        error: null,
      });
    }
  }

  async function initialize() {
    if (!isSupabaseAuthConfigured(config)) {
      cleanOAuthUrl(locationLike, historyLike);
      publish({
        status: "unavailable",
        providers: [],
        error: "Account sign-in is not configured yet.",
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
          providers: [],
          error: "Sign-in did not finish. Please try again.",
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
        providers: [],
        error: "Account sign-in is temporarily unavailable.",
      });
      return { snapshot: { ...snapshot }, intent: null };
    }
  }

  function prepareRedirectSignIn(intent, options = {}) {
    if (!client || !isSupabaseAuthConfigured(config)) {
      return {
        ok: false,
        error: "Account sign-in is not configured yet.",
      };
    }

    const redirectTo = getApprovedAuthRedirectUrl(locationLike, config, {
      path: options.callbackPath,
    });
    if (!redirectTo) {
      return {
        ok: false,
        error: "Account sign-in is unavailable from this address.",
      };
    }

    if (intent && !saveAuthIntent(intentStorage, intent)) {
      return {
        ok: false,
        error: "Darkenn could not preserve your Daily selection.",
      };
    }
    if (!intent) clearAuthIntent(intentStorage);

    return { ok: true, redirectTo };
  }

  async function signInWithProvider(provider, intent, options = {}) {
    if (!isAllowedAuthProvider(provider)) {
      return {
        ok: false,
        error: "That sign-in provider is not supported.",
      };
    }
    if (provider === AUTH_PROVIDERS.google) {
      return {
        ok: false,
        error: "Use the Google sign-in button.",
      };
    }

    const prepared = prepareRedirectSignIn(intent, options);
    if (!prepared.ok) return prepared;

    const { data, error } = await client.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: prepared.redirectTo,
        skipBrowserRedirect: options.skipBrowserRedirect === true,
      },
    });

    if (error) {
      return {
        ok: false,
        error: "Sign-in could not start. Please try again.",
      };
    }

    return {
      ok: true,
      error: null,
      url: data?.url ?? null,
    };
  }

  async function refreshFromStorage() {
    if (!client) {
      return {
        snapshot: { ...snapshot },
        intent: null,
      };
    }

    const { data, error } = await client.auth.getSession();
    if (error) {
      publish({
        status: "error",
        providers: [],
        error: "Account sign-in is temporarily unavailable.",
      });
      return {
        snapshot: { ...snapshot },
        intent: null,
      };
    }

    applySession(data?.session ?? null);
    const intent = snapshot.status === "signed-in"
      ? consumeAuthIntent(intentStorage)
      : null;

    return {
      snapshot: { ...snapshot },
      intent,
    };
  }

  async function signInWithGoogleIdToken({ credential, nonce, intent } = {}) {
    if (!client || !isSupabaseAuthConfigured(config) || !isGoogleIdentityConfigured(config)) {
      return {
        ok: false,
        error: "Google sign-in is not configured yet.",
      };
    }
    if (typeof credential !== "string" || credential.length === 0 || typeof nonce !== "string") {
      return {
        ok: false,
        error: "Google sign-in did not finish. Please try again.",
      };
    }

    const safeIntent = createSafeIntent(intent);
    if (intent && !safeIntent) {
      return {
        ok: false,
        error: "Darkenn could not preserve your Daily selection.",
      };
    }
    if (!intent) clearAuthIntent(intentStorage);

    const { data, error } = await client.auth.signInWithIdToken({
      provider: AUTH_PROVIDERS.google,
      token: credential,
      nonce,
    });

    if (error) {
      return {
        ok: false,
        error: "Google sign-in could not finish. Please try again.",
      };
    }

    applySession(data?.session ?? null);
    return {
      ok: snapshot.status === "signed-in",
      error: snapshot.status === "signed-in" ? null : snapshot.error,
      intent: safeIntent,
      snapshot: { ...snapshot },
    };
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
    getClient: () => client,
    getSnapshot: () => ({ ...snapshot }),
    initialize,
    refreshFromStorage,
    signInWithGoogleIdToken,
    signInWithProvider,
    signOut,
  };
}
