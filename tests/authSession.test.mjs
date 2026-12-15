import test from "node:test";
import assert from "node:assert/strict";

import {
  AUTH_PROVIDERS,
  cleanOAuthUrl,
  createAuthSession,
  hasAllowedAuthProvider,
} from "../src/authSession.js";
import {
  authConfigForOrigin,
  getApprovedAuthRedirectUrl,
  isGoogleIdentityConfigured,
  isSupabaseAuthConfigured,
} from "../src/authConfig.js?v=polish-feedback-r1";

const TEST_CONFIG = {
  url: "https://project.supabase.co",
  publishableKey: "sb_publishable_test",
  googleClientId: "google-client-id.apps.googleusercontent.com",
  storageKey: "darkenn:auth:test",
  previewOrigins: [],
};

function createMemoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    removeItem: (key) => values.delete(key),
    setItem: (key, value) => values.set(key, value),
  };
}

function createFakeClient({ session = null } = {}) {
  const calls = {
    createClient: [],
    idToken: [],
    oauth: [],
    signOut: 0,
  };
  let listener = null;

  const client = {
    auth: {
      getSession: async () => ({
        data: { session },
        error: null,
      }),
      onAuthStateChange: (callback) => {
        listener = callback;
        return {
          data: {
            subscription: {
              unsubscribe() {},
            },
          },
        };
      },
      signInWithOAuth: async (options) => {
        calls.oauth.push(options);
        return {
          data: { url: "https://project.supabase.co/auth/v1/authorize?provider=twitch" },
          error: null,
        };
      },
      signInWithIdToken: async (options) => {
        calls.idToken.push(options);
        return {
          data: {
            session: {
              user: {
                id: "user-google",
                identities: [{ provider: "google" }],
                app_metadata: { provider: "google" },
              },
            },
          },
          error: null,
        };
      },
      signOut: async () => {
        calls.signOut += 1;
        listener?.("SIGNED_OUT", null);
        return { error: null };
      },
    },
  };

  return {
    calls,
    module: {
      createClient: (...args) => {
        calls.createClient.push(args);
        return client;
      },
    },
  };
}

test("the two production domains share the existing Supabase project and callback paths", () => {
  for (const origin of ["https://darkenn.com", "https://www.darkenn.com"]) {
    const config = authConfigForOrigin(origin);
    assert.equal(config.url, "https://vyfelfwnclzswmgntzwi.supabase.co");
    assert.equal(config.storageKey, "darkenn:auth:v1");
    assert.equal(isSupabaseAuthConfigured(config), true);
    assert.equal(isGoogleIdentityConfigured(config), true);
    assert.equal(getApprovedAuthRedirectUrl({ origin }, config), origin + "/");
    assert.equal(getApprovedAuthRedirectUrl({ origin }, config, { path: "/auth-callback.html" }),
      origin + "/auth-callback.html");
  }
});

test("preview and local origins never initialize live authentication or ranked clients", async () => {
  for (const origin of [
    "http://127.0.0.1:8000",
    "http://localhost:8016",
    "https://darkenn.pages.dev",
    "https://faa9c77a.darkenn-qa-87876585.pages.dev",
    "https://darkenn.anirban-biswas.workers.dev",
    "https://abc12345-darkenn.anirban-biswas.workers.dev",
    "https://darkenn.com.example.com",
    "http://darkenn.com",
  ]) {
    const config = authConfigForOrigin(origin);
    assert.equal(isSupabaseAuthConfigured(config), false, origin);
    assert.equal(isGoogleIdentityConfigured(config), false, origin);
    assert.equal(getApprovedAuthRedirectUrl({ origin }, authConfigForOrigin("https://darkenn.com")), null);
    let loads = 0;
    const session = createAuthSession({
      config,
      locationLike: { origin, href: origin + "/?preview=off" },
      historyLike: { replaceState() {} },
      intentStorage: createMemoryStorage(),
      clientModuleLoader: async () => { loads++; },
    });
    assert.equal((await session.initialize()).snapshot.status, "unavailable");
    assert.equal(session.getClient(), null);
    assert.equal(loads, 0);
  }
});

test("missing publishable configuration fails closed without loading the client", async () => {
  let loaded = false;
  const auth = createAuthSession({
    config: {
      ...TEST_CONFIG,
      publishableKey: "PASTE_YOUR_SUPABASE_PUBLISHABLE_KEY_HERE",
    },
    clientModuleLoader: async () => {
      loaded = true;
      return {};
    },
    locationLike: {
      href: "http://127.0.0.1:8000/",
      origin: "http://127.0.0.1:8000",
    },
    historyLike: { replaceState() {} },
    intentStorage: createMemoryStorage(),
  });

  const result = await auth.initialize();
  assert.equal(loaded, false);
  assert.equal(result.snapshot.status, "unavailable");
});

test("signed-in callback restores intent but never starts an attempt", async () => {
  const storage = createMemoryStorage();
  storage.setItem("darkenn:auth-intent:v2", JSON.stringify({
    mode: "daily",
    gridSize: 5,
    ruleset: "full-light",
    date: null,
    returnPath: "/",
    board: [1, 1, 1],
    leaderboardEligible: true,
  }));
  const fake = createFakeClient({
    session: {
      user: {
        id: "user-123",
        identities: [{ provider: "google" }],
        app_metadata: { provider: "google" },
      },
    },
  });
  const historyCalls = [];
  const auth = createAuthSession({
    config: TEST_CONFIG,
    clientModuleLoader: async () => fake.module,
    locationLike: {
      href: "http://127.0.0.1:8000/?code=oauth-code",
      origin: "http://127.0.0.1:8000",
    },
    historyLike: {
      replaceState: (...args) => historyCalls.push(args),
    },
    intentStorage: storage,
  });

  const result = await auth.initialize();
  assert.equal(result.snapshot.status, "signed-in");
  assert.equal(result.snapshot.userId, "user-123");
  assert.deepEqual(result.intent, {
    mode: "daily",
    gridSize: 5,
    ruleset: "full-light",
    date: null,
    returnPath: "/",
  });
  assert.equal("attemptId" in result.intent, false);
  assert.equal("board" in result.intent, false);
  assert.equal("leaderboardEligible" in result.intent, false);
  assert.equal(historyCalls.at(-1)[2], "/");
});

test("Twitch sign-in uses PKCE client configuration and an approved redirect", async () => {
  const storage = createMemoryStorage();
  const fake = createFakeClient();
  const auth = createAuthSession({
    config: TEST_CONFIG,
    clientModuleLoader: async () => fake.module,
    locationLike: {
      href: "http://127.0.0.1:8000/",
      origin: "http://127.0.0.1:8000",
    },
    historyLike: { replaceState() {} },
    intentStorage: storage,
  });

  await auth.initialize();
  const result = await auth.signInWithProvider(AUTH_PROVIDERS.twitch, {
    mode: "daily",
    gridSize: 5,
    ruleset: "full-light",
    date: null,
    returnPath: "/",
  }, {
    callbackPath: "/auth-callback.html",
    skipBrowserRedirect: true,
  });

  assert.equal(result.ok, true);
  assert.equal(result.url, "https://project.supabase.co/auth/v1/authorize?provider=twitch");
  assert.equal(fake.calls.createClient.length, 1);
  const clientOptions = fake.calls.createClient[0][2];
  assert.equal(clientOptions.auth.flowType, "pkce");
  assert.equal(clientOptions.auth.detectSessionInUrl, true);
  assert.equal(clientOptions.auth.persistSession, true);
  assert.deepEqual(fake.calls.oauth[0], {
    provider: "twitch",
    options: {
      redirectTo: "http://127.0.0.1:8000/auth-callback.html",
      skipBrowserRedirect: true,
    },
  });
});

test("Google ID-token sign-in uses nonce and returns the preserved intent", async () => {
  const fake = createFakeClient();
  const auth = createAuthSession({
    config: TEST_CONFIG,
    clientModuleLoader: async () => fake.module,
    locationLike: {
      href: "http://127.0.0.1:8000/",
      origin: "http://127.0.0.1:8000",
    },
    historyLike: { replaceState() {} },
    intentStorage: createMemoryStorage(),
  });

  await auth.initialize();
  const result = await auth.signInWithGoogleIdToken({
    credential: "google.jwt",
    nonce: "raw-nonce",
    intent: {
      mode: "daily",
      gridSize: 6,
      ruleset: "full-light",
      date: null,
      returnPath: "/",
    },
  });

  assert.equal(result.ok, true);
  assert.deepEqual(fake.calls.idToken[0], {
    provider: "google",
    token: "google.jwt",
    nonce: "raw-nonce",
  });
  assert.deepEqual(result.intent, {
    mode: "daily",
    gridSize: 6,
    ruleset: "full-light",
    date: null,
    returnPath: "/",
  });
});

test("provider allowlist rejects unsupported providers", () => {
  assert.equal(hasAllowedAuthProvider(["google"]), true);
  assert.equal(hasAllowedAuthProvider(["twitch"]), true);
  assert.equal(hasAllowedAuthProvider(["email"]), false);
  assert.equal(hasAllowedAuthProvider(["discord"]), false);
});

test("unapproved origins cannot start OAuth", async () => {
  const fake = createFakeClient();
  const auth = createAuthSession({
    config: TEST_CONFIG,
    clientModuleLoader: async () => fake.module,
    locationLike: {
      href: "https://attacker.example/",
      origin: "https://attacker.example",
    },
    historyLike: { replaceState() {} },
    intentStorage: createMemoryStorage(),
  });

  await auth.initialize();
  const result = await auth.signInWithProvider(AUTH_PROVIDERS.twitch, {
    mode: "daily",
    gridSize: 5,
    ruleset: "full-light",
    date: null,
    returnPath: "/",
  });

  assert.equal(result.ok, false);
  assert.equal(fake.calls.oauth.length, 0);
});

test("Cloudflare QA deployment URLs can start OAuth", () => {
  assert.equal(
    getApprovedAuthRedirectUrl({
      origin: "https://faa9c77a.darkenn-qa-87876585.pages.dev",
    }, TEST_CONFIG, { path: "/auth-callback.html" }),
    "https://faa9c77a.darkenn-qa-87876585.pages.dev/auth-callback.html",
  );
  assert.equal(
    getApprovedAuthRedirectUrl({
      origin: "https://evil.darkenn-qa-87876585.pages.dev",
    }, TEST_CONFIG, { path: "/auth-callback.html" }),
    null,
  );
});

test("Casual account sign-in clears an abandoned Daily intent", async () => {
  const storage = createMemoryStorage();
  storage.setItem("darkenn:auth-intent:v2", JSON.stringify({
    mode: "daily",
    gridSize: 7,
    ruleset: "full-light",
    date: null,
    returnPath: "/",
  }));
  const fake = createFakeClient();
  const auth = createAuthSession({
    config: TEST_CONFIG,
    clientModuleLoader: async () => fake.module,
    locationLike: {
      href: "https://darkenn.com/",
      origin: "https://darkenn.com",
    },
    historyLike: { replaceState() {} },
    intentStorage: storage,
  });

  await auth.initialize();
  const result = await auth.signInWithProvider(AUTH_PROVIDERS.twitch, null);

  assert.equal(result.ok, true);
  assert.equal(storage.getItem("darkenn:auth-intent:v2"), null);
  assert.deepEqual(fake.calls.oauth[0].options, {
    redirectTo: "https://darkenn.com/",
    skipBrowserRedirect: false,
  });
});

test("sign out clears the local session snapshot", async () => {
  const fake = createFakeClient({
    session: {
      user: {
        id: "user-123",
        identities: [{ provider: "twitch" }],
        app_metadata: { provider: "twitch" },
      },
    },
  });
  const auth = createAuthSession({
    config: TEST_CONFIG,
    clientModuleLoader: async () => fake.module,
    locationLike: {
      href: "https://darkenn.com/",
      origin: "https://darkenn.com",
    },
    historyLike: { replaceState() {} },
    intentStorage: createMemoryStorage(),
  });

  await auth.initialize();
  const result = await auth.signOut();
  assert.equal(result.ok, true);
  assert.equal(fake.calls.signOut, 1);
  assert.equal(auth.getSnapshot().status, "signed-out");
});

test("OAuth cleanup removes auth data but keeps harmless parameters", () => {
  const calls = [];
  cleanOAuthUrl(
    {
      href: "https://darkenn.com/?code=secret&grid=5#error",
    },
    {
      replaceState: (...args) => calls.push(args),
    },
  );

  assert.equal(calls[0][2], "/?grid=5#error");
});

test("blocked sessionStorage access does not throw when creating auth session", (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    get() {
      throw new Error("SecurityError: sessionStorage blocked");
    },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "sessionStorage", original);
    else delete globalThis.sessionStorage;
  });

  const auth = createAuthSession({
    config: TEST_CONFIG,
    locationLike: { href: "https://darkenn.com/", origin: "https://darkenn.com" },
    historyLike: { replaceState() {} },
  });
  assert.equal(auth.getSnapshot().status, "loading");
});
