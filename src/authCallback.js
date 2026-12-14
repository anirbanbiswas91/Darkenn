import { SUPABASE_AUTH_CONFIG, SUPABASE_BROWSER_MODULE_URL, isSupabaseAuthConfigured } from "./authConfig.js?v=release-origin-r1";

const statusElement = document.querySelector("#auth-callback-status");

function setStatus(text) {
  if (statusElement) statusElement.textContent = text;
}

function notifyOpener(payload) {
  if (!window.opener || window.opener.closed) return false;
  window.opener.postMessage(
    {
      source: "darkenn-auth",
      ...payload,
    },
    window.location.origin,
  );
  return true;
}

function closeSoon() {
  window.setTimeout(() => window.close(), 500);
}

async function finishAuthCallback() {
  try {
    const url = new URL(window.location.href);
    if (!isSupabaseAuthConfigured()) {
      window.history.replaceState(null, "", url.pathname);
      setStatus("Sign-in is unavailable on this preview. You can close this window.");
      notifyOpener({ status: "error", error: "unavailable" });
      return;
    }
    const error = url.searchParams.get("error_description") || url.searchParams.get("error");
    if (error) {
      setStatus("Sign-in did not finish. You can close this window.");
      notifyOpener({ status: "error", error });
      return;
    }

    const code = url.searchParams.get("code");
    if (!code) {
      setStatus("No sign-in response was found. You can close this window.");
      notifyOpener({ status: "error", error: "missing_code" });
      return;
    }

    const { createClient } = await import(SUPABASE_BROWSER_MODULE_URL);
    const client = createClient(
      SUPABASE_AUTH_CONFIG.url,
      SUPABASE_AUTH_CONFIG.publishableKey,
      {
        auth: {
          autoRefreshToken: true,
          detectSessionInUrl: false,
          flowType: "pkce",
          persistSession: true,
          storageKey: SUPABASE_AUTH_CONFIG.storageKey,
        },
      },
    );

    const { error: exchangeError } = await client.auth.exchangeCodeForSession(code);
    if (exchangeError) throw exchangeError;

    window.history.replaceState(null, "", "/auth-callback.html");
    setStatus("Sign-in complete. Returning to Darkenn.");
    notifyOpener({ status: "success" });
    closeSoon();
  } catch {
    setStatus("Darkenn could not finish sign-in. You can close this window and try again.");
    notifyOpener({ status: "error", error: "callback_failed" });
  }
}

finishAuthCallback();
