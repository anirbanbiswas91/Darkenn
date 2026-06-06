// Ink win transition: a Grimstroke-style multi-layer watercolor bloom floods the
// screen from center, then the win card is revealed "through" the ink. Three
// stacked ink layers (outer bleed / mid wash / dense core) at different opacities,
// displacements and blurs mimic the Photoshop layered-wash technique. Replaces the
// confetti celebration. Purely decorative — never gates game state.

const EXPANSION_MS = 2500; // ink expansion duration (slow, deliberate watercolor bloom)
const FADE_MS = 150; // quick recede that reveals the modal "through" the ink
const COVERAGE = 0.46; // solid core radius (frac of diagonal); edges left to the patchy, holey layers

const svg = document.querySelector("#ink-overlay");
const layers = svg ? [...svg.querySelectorAll(".ink-layer")] : [];
const core = document.querySelector("#ink-circle");

export function playInkTransition(onComplete) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !svg || !core || layers.length === 0 || typeof core.animate !== "function") {
    onComplete?.();
    return;
  }

  const diag = Math.hypot(window.innerWidth, window.innerHeight);
  svg.style.visibility = "visible";
  svg.style.opacity = "1";

  let coreGrow = null;
  layers.forEach((layer) => {
    const mult = parseFloat(layer.dataset.mult || "1");
    const target = diag * COVERAGE * mult; // outer layers reach further → they lead the bleed
    const anim = layer.animate(
      [{ r: "0px" }, { r: `${target}px` }],
      { duration: EXPANSION_MS, easing: "cubic-bezier(0.22, 0.61, 0.36, 1)", fill: "forwards" },
    );
    if (layer === core) coreGrow = anim;
    anim.finished.then(() => layer.setAttribute("r", String(target))).catch(() => {});
  });

  (coreGrow ? coreGrow.finished : Promise.resolve())
    .then(() => {
      onComplete?.();
      const fade = svg.animate(
        [{ opacity: 1 }, { opacity: 0 }],
        { duration: FADE_MS, easing: "ease-out", fill: "forwards" },
      );
      return fade.finished;
    })
    .then(() => {
      svg.style.visibility = "hidden";
      svg.style.opacity = "";
    })
    .catch(() => {}); // swallow if cancelled by resetInkTransition
}

export function resetInkTransition() {
  if (!svg) return;
  svg.getAnimations?.().forEach((a) => a.cancel());
  layers.forEach((layer) => {
    layer.getAnimations?.().forEach((a) => a.cancel());
    layer.setAttribute("r", "0");
  });
  svg.style.opacity = "";
  svg.style.visibility = "hidden";
}
