// Ink win transition.
//
// Desktop / fine-pointer: a Grimstroke-style multi-layer watercolor bloom floods
// the screen from center via three stacked SVG circles (outer bleed / mid wash /
// dense core) using feTurbulence + feDisplacementMap + feGaussianBlur for an
// organic ragged edge. The win modal appears at 500ms while ink still spreads.
//
// Mobile / tablet / touch: the animated SVG filters above are far too expensive to
// composite on mobile GPUs, so those devices instead get a lightweight, GPU-cheap
// CSS radial-gradient bloom (#ink-overlay-fast) that animates ONLY transform. Same
// calm charcoal "ink bloom from center" feel, no filters.
//
// Purely decorative — never gates game state.

const EXPANSION_MS = 2500; // SVG ink expansion duration (slow, deliberate watercolor bloom)
const MODAL_FIRE_MS = 500; // SVG path: modal appears while ink is still spreading
const COVERAGE = 0.65;     // solid core radius (frac of diagonal); >0.5 ensures full-screen coverage
                           // even with the heavy watercolor displacement on outer layers

const FAST_BLOOM_MS = 1152; // mobile CSS bloom duration (720ms * 1.6 — 60% slower than original)
const FAST_MODAL_MS = 576;  // mobile path: modal callback fires mid-bloom

// NOTE: svg/layers/overlay are queried INSIDE each function (not at module level)
// so that stale-cache scenarios (old index.html without the elements) don't produce
// a null constant that causes the transition to silently break.
let _inkStartTimer = null; // Remaining head start for a winning tap.
let _modalTimer = null; // SVG path modal timer
let _fastTimer = null;  // fast (mobile) path modal timer

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Mobile / tablet / touch detection. Deliberately viewport/pointer based — NOT
// navigator.hardwareConcurrency, which would misroute many 4-core desktops onto
// the lightweight path and downgrade their (good) desktop quality.
function prefersFastInk() {
  return (
    window.matchMedia("(max-width: 820px)").matches ||
    window.matchMedia("(pointer: coarse)").matches
  );
}

export function playInkTransition(onComplete, delayMs = 0) {
  // Single fire-once guard shared across every path.
  let fired = false;
  const fire = () => {
    if (fired) return;
    fired = true;
    onComplete?.();
  };

  const start = () => {
    _inkStartTimer = null;
    if (prefersReducedMotion()) fire();
    else if (prefersFastInk()) playFastInk(fire);
    else playSvgInk(fire);
  };
  clearTimeout(_inkStartTimer);
  _inkStartTimer = null;
  clearTimeout(_modalTimer);
  _modalTimer = null;
  clearTimeout(_fastTimer);
  _fastTimer = null;
  if (delayMs > 0 && !prefersReducedMotion()) {
    _inkStartTimer = setTimeout(start, Math.ceil(delayMs));
  } else start();
}

// --- Mobile / tablet: cheap CSS radial bloom (transform + opacity only) ---------
function playFastInk(fire) {
  const overlay = document.querySelector("#ink-overlay-fast");
  if (!overlay) {
    // Graceful fallback: no overlay element (stale cache) → just show the modal.
    fire();
    return;
  }

  // Dim the heavy decorative layers for the duration of the bloom (cheap repaint).
  document.body.classList.add("is-solving-transition");

  // Remove + force reflow + re-add so a second solve in the same session
  // restarts the CSS animation from scale(0).
  overlay.classList.remove("is-active");
  void overlay.offsetWidth;
  overlay.classList.add("is-active");

  _fastTimer = setTimeout(() => {
    _fastTimer = null;
    fire();
  }, FAST_MODAL_MS);
}

// --- Desktop: original multi-layer SVG watercolor bloom (unchanged) -------------
function playSvgInk(fire) {
  const svg = document.querySelector("#ink-overlay");
  const layers = svg ? [...svg.querySelectorAll(".ink-layer")] : [];

  if (!svg || layers.length === 0 || typeof layers[0]?.animate !== "function") {
    fire();
    return;
  }

  const diag = Math.hypot(window.innerWidth, window.innerHeight);
  svg.style.visibility = "visible";
  svg.style.opacity = "1";

  // Cache the filtered watercolor geometry once at full target radius and scale on the GPU.
  layers.forEach((layer) => {
    const mult = parseFloat(layer.dataset.mult || "1");
    const target = diag * COVERAGE * mult;
    layer.setAttribute("r", String(target));
    layer.animate(
      [{ transform: "scale(0)" }, { transform: "scale(1)" }],
      { duration: EXPANSION_MS, easing: "cubic-bezier(0.22, 0.61, 0.36, 1)", fill: "forwards" },
    );
  });

  // Fire modal callback at 500ms — ink continues spreading behind it as backdrop
  _modalTimer = setTimeout(() => {
    _modalTimer = null;
    fire();
  }, MODAL_FIRE_MS);

  // Ink stays after expansion (fill:"forwards" holds layers at target radius).
  // No fade-out — the spread ink IS the win screen backdrop.
  // resetInkTransition() handles full cleanup when New Puzzle / Reset is triggered.
}

export function resetInkTransition() {
  // A reset can arrive while the last bulbs are still draining.
  clearTimeout(_inkStartTimer);
  _inkStartTimer = null;
  clearTimeout(_modalTimer);
  _modalTimer = null;
  clearTimeout(_fastTimer);
  _fastTimer = null;

  // Restore decor + deactivate the fast (mobile) overlay.
  document.body.classList.remove("is-solving-transition");
  const fast = document.querySelector("#ink-overlay-fast");
  if (fast) fast.classList.remove("is-active");

  // Tear down the SVG (desktop) overlay.
  const svg = document.querySelector("#ink-overlay");
  if (!svg) return;
  const layers = [...svg.querySelectorAll(".ink-layer")];
  svg.getAnimations?.().forEach((a) => a.cancel());
  layers.forEach((layer) => {
    layer.getAnimations?.().forEach((a) => a.cancel());
    if (layer.style) layer.style.transform = "";
    layer.setAttribute("r", "0");
  });
  svg.style.opacity = "";
  svg.style.visibility = "hidden";
}
