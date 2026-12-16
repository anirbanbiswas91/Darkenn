const GOOGLE_IDENTITY_SCRIPT_SRC = "https://accounts.google.com/gsi/client";
const NONCE_BYTES = 32;

let scriptLoadPromise = null;

function toBase64Url(bytes) {
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join("");
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export async function createGoogleNoncePair(cryptoLike = globalThis.crypto) {
  if (!cryptoLike?.getRandomValues || !cryptoLike?.subtle?.digest) {
    throw new Error("Secure browser crypto is unavailable.");
  }

  const bytes = new Uint8Array(NONCE_BYTES);
  cryptoLike.getRandomValues(bytes);
  const raw = toBase64Url(bytes);
  const encoded = new TextEncoder().encode(raw);
  const hashed = toHex(await cryptoLike.subtle.digest("SHA-256", encoded));

  return { raw, hashed };
}

export function loadGoogleIdentityScript(documentLike = globalThis.document) {
  if (globalThis.google?.accounts?.id) {
    return Promise.resolve(globalThis.google);
  }
  if (scriptLoadPromise) return scriptLoadPromise;
  if (!documentLike?.createElement) {
    return Promise.reject(new Error("Document is unavailable."));
  }

  scriptLoadPromise = new Promise((resolve, reject) => {
    const handleFailure = (scriptEl) => {
      scriptLoadPromise = null;
      scriptEl?.remove?.();
      reject(new Error("Google Identity Services failed to load."));
    };
    const existing = documentLike.querySelector?.(`script[src="${GOOGLE_IDENTITY_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve(globalThis.google), { once: true });
      existing.addEventListener("error", () => handleFailure(existing), { once: true });
      return;
    }

    const script = documentLike.createElement("script");
    script.src = GOOGLE_IDENTITY_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.addEventListener("load", () => resolve(globalThis.google), { once: true });
    script.addEventListener("error", () => handleFailure(script), { once: true });
    documentLike.head.appendChild(script);
  });

  return scriptLoadPromise;
}

export async function renderGoogleSignInButton({
  container,
  clientId,
  nonce,
  onCredential,
  documentLike = globalThis.document,
}) {
  if (!container || !clientId || !nonce?.hashed || !nonce?.raw) return false;

  const google = await loadGoogleIdentityScript(documentLike);
  if (!google?.accounts?.id) return false;

  container.replaceChildren();
  google.accounts.id.initialize({
    client_id: clientId,
    nonce: nonce.hashed,
    callback: (response) => {
      onCredential?.({
        credential: response?.credential,
        nonce: nonce.raw,
      });
    },
  });
  google.accounts.id.renderButton(container, {
    type: "standard",
    theme: "outline",
    size: "large",
    text: "signin_with",
    shape: "rectangular",
    logo_alignment: "left",
    width: Math.max(220, Math.round(container.getBoundingClientRect?.().width ?? 240)),
  });

  return true;
}
