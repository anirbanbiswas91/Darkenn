// Start revealing the dialog while the bloom is still spreading. The board
// has already settled, and the same backdrop stays mounted until dismissal.
const MODAL_DELAY_MS = 280;
let timer = null;
let active = false;

export function playInkTransition(onComplete, delayMs = 0) {
  if (active) return;
  active = true;
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

  function reveal() {
    timer = null;
    onComplete?.();
  }

  function start() {
    const overlay = document.querySelector("#ink-overlay");
    overlay?.classList.add("is-active");
    if (!overlay || motion.matches) reveal();
    else timer = setTimeout(reveal, MODAL_DELAY_MS);
  }

  if (delayMs > 0 && !motion.matches) timer = setTimeout(start, Math.ceil(delayMs));
  else start();
}

export function resetInkTransition() {
  clearTimeout(timer);
  timer = null;
  active = false;
  document.querySelector("#ink-overlay")?.classList.remove("is-active");
}
