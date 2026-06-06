// Ink win transition: a Grimstroke-style multi-layer watercolor bloom floods the
// screen from center. The win modal appears at 500ms while the ink is still
// spreading, then the fully-expanded ink stays as the backdrop. Three stacked
// ink layers (outer bleed / mid wash / dense core) at different opacities,
// displacements and blurs mimic the Photoshop layered-wash technique.
// Purely decorative — never gates game state.

const EXPANSION_MS = 2500; // ink expansion duration (slow, deliberate watercolor bloom)
const MODAL_FIRE_MS = 500; // modal appears at this point while ink is still spreading
const COVERAGE = 0.65;     // solid core radius (frac of diagonal); >0.5 ensures full-screen coverage
                           // even with the heavy watercolor displacement on outer layers

// NOTE: svg/layers are queried INSIDE each function (not at module level) so that
// stale-cache scenarios (old index.html without #ink-overlay) don't produce a null
// constant that causes playInkTransition to silently skip the ink.
let _modalTimer = null; // module-level so resetInkTransition() can cancel it

export function playInkTransition(onComplete) {
  const svg = document.querySelector("#ink-overlay");
  const layers = svg ? [...svg.querySelectorAll(".ink-layer")] : [];

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !svg || layers.length === 0 || typeof layers[0]?.animate !== "function") {
    onComplete?.();
    return;
  }

  const diag = Math.hypot(window.innerWidth, window.innerHeight);
  svg.style.visibility = "visible";
  svg.style.opacity = "1";

  // Start all layer animations — they run independently for EXPANSION_MS
  layers.forEach((layer) => {
    const mult = parseFloat(layer.dataset.mult || "1");
    const target = diag * COVERAGE * mult; // outer layers reach further → they lead the bleed
    const anim = layer.animate(
      [{ r: "0px" }, { r: `${target}px` }],
      { duration: EXPANSION_MS, easing: "cubic-bezier(0.22, 0.61, 0.36, 1)", fill: "forwards" },
    );
    // Persist radius attribute once animation ends (prevents snap-back if fill is cleared)
    anim.finished.then(() => layer.setAttribute("r", String(target))).catch(() => {});
  });

  // Fire modal callback at 500ms — ink continues spreading behind it as backdrop
  _modalTimer = setTimeout(() => {
    _modalTimer = null;
    onComplete?.();
  }, MODAL_FIRE_MS);

  // Ink stays after expansion (fill:"forwards" holds layers at target radius).
  // No fade-out — the spread ink IS the win screen backdrop.
  // resetInkTransition() handles full cleanup when New Puzzle / Reset is triggered.
}

export function resetInkTransition() {
  clearTimeout(_modalTimer);
  _modalTimer = null;
  const svg = document.querySelector("#ink-overlay");
  if (!svg) return;
  const layers = [...svg.querySelectorAll(".ink-layer")];
  svg.getAnimations?.().forEach((a) => a.cancel());
  layers.forEach((layer) => {
    layer.getAnimations?.().forEach((a) => a.cancel());
    layer.setAttribute("r", "0");
  });
  svg.style.opacity = "";
  svg.style.visibility = "hidden";
}
