import test from "node:test";
import assert from "node:assert/strict";

import {
  cleanOAuthUrl,
  createAuthSession,
} from "../src/authSession.js";

const TEST_CONFIG = {
  url: "https://project.supabase.co",
  publishableKey: "sb_publishable_test",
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
        return { error: null };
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
  storage.setItem("darkenn:auth-intent:v1", JSON.stringify({
    mode: "daily",
    gridSize: 5,
    difficulty: "hard",
    returnPath: "/",
    board: [1, 1, 1],
    leaderboardEligible: true,
  }));
  const fake = createFakeClient({
    session: {
      user: {
        id: "user-123",
        email: "private@example.com",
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
    difficulty: "hard",
    returnPath: "/",
  });
  assert.equal("attemptId" in result.intent, false);
  assert.equal("board" in result.intent, false);
  assert.equal("leaderboardEligible" in result.intent, false);
  assert.equal(historyCalls.at(-1)[2], "/");
});

test("Google sign-in uses PKCE client configuration and an approved redirect", async () => {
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
  const result = await auth.signInWithGoogle({
    mode: "daily",
    gridSize: 5,
    difficulty: "medium",
    returnPath: "/",
  });

  assert.equal(result.ok, true);
  assert.equal(fake.calls.createClient.length, 1);
  const clientOptions = fake.calls.createClient[0][2];
  assert.equal(clientOptions.auth.flowType, "pkce");
  assert.equal(clientOptions.auth.detectSessionInUrl, true);
  assert.equal(clientOptions.auth.persistSession, true);
  assert.deepEqual(fake.calls.oauth[0], {
    provider: "google",
    options: {
      redirectTo: "http://127.0.0.1:8000/",
      scopes: "openid email profile",
    },
  });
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
  const result = await auth.signInWithGoogle({
    mode: "daily",
    gridSize: 5,
    difficulty: "hard",
    returnPath: "/",
  });

  assert.equal(result.ok, false);
  assert.equal(fake.calls.oauth.length, 0);
});

test("Casual account sign-in clears an abandoned Daily intent", async () => {
  const storage = createMemoryStorage();
  storage.setItem("darkenn:auth-intent:v1", JSON.stringify({
    mode: "daily",
    gridSize: 7,
    difficulty: "expert",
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
  const result = await auth.signInWithGoogle(null);

  assert.equal(result.ok, true);
  assert.equal(storage.getItem("darkenn:auth-intent:v1"), null);
});

test("sign out clears the local session snapshot", async () => {
  const fake = createFakeClient({
    session: { user: { id: "user-123" } },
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
