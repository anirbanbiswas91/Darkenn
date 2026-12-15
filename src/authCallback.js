import { SUPABASE_AUTH_CONFIG, SUPABASE_BROWSER_MODULE_URL, isSupabaseAuthConfigured } from "./authConfig.js?v=polish-feedback-r1";

const statusElement = document.querySelector("#auth-callback-status");
const returnLinkElement = document.querySelector("#auth-return-link");

function setStatus(text) {
  if (statusElement) statusElement.textContent = text;
}

function revealReturnLink() {
  if (returnLinkElement) returnLinkElement.hidden = false;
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

function finishWindow(deliveredToOpener) {
  if (!deliveredToOpener) {
    revealReturnLink();
    return;
  }
  window.setTimeout(() => {
    window.close();
    // If the browser blocks window.close(), provide a visible path back.
    window.setTimeout(revealReturnLink, 450);
  }, 500);
}

async function finishAuthCallback() {
  try {
    const url = new URL(window.location.href);
    if (!isSupabaseAuthConfigured()) {
      window.history.replaceState(null, "", url.pathname);
      setStatus("Sign-in is unavailable on this preview. Return to Darkenn to continue.");
      if (!notifyOpener({ status: "error", error: "unavailable" })) revealReturnLink();
      return;
    }
    const error = url.searchParams.get("error_description") || url.searchParams.get("error");
    if (error) {
      setStatus("Sign-in did not finish. Return to Darkenn and try again.");
      if (!notifyOpener({ status: "error", error })) revealReturnLink();
      return;
    }

    const code = url.searchParams.get("code");
    if (!code) {
      setStatus("No sign-in response was found. Return to Darkenn to continue.");
      if (!notifyOpener({ status: "error", error: "missing_code" })) revealReturnLink();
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
    finishWindow(notifyOpener({ status: "success" }));
  } catch {
    setStatus("Darkenn could not finish sign-in. Return to Darkenn and try again.");
    if (!notifyOpener({ status: "error", error: "callback_failed" })) revealReturnLink();
  }
}

finishAuthCallback();
