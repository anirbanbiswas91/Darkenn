const FOLD_DURATION_MS = 200;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

export function createFoldAnimation(board) {
  let active = null;

  function cancel() {
    if (!active) return;
    const { animation, cleanUp } = active;
    cleanUp();
    animation.cancel();
  }

  function capture(size, axis, side = axis === "vertical" ? "left" : "top") {
    if (!board?.animate || board.ownerDocument.defaultView.matchMedia(REDUCED_MOTION).matches) return null;

    const track = axis === "vertical" ? "gridColumnStart" : "gridRowStart";
    // Grid tracks are one-based. A track on the hinge of an odd board stays put.
    const hinge = (size + 1) / 2;
    const fromEnd = side === "right" || side === "bottom";
    const moving = [...board.children].filter((cell) => {
      if (!cell.classList.contains("board-cell")) return false;
      const position = Number(cell.style[track]);
      return fromEnd ? position > hinge : position < hinge;
    });
    if (!moving.length) return null;

    const flap = board.ownerDocument.createElement("div");
    flap.className = "fold-flap";
    flap.setAttribute("aria-hidden", "true");
    flap.inert = true;
    flap.append(...moving.map((cell) => {
      const clone = cell.cloneNode(true);
      clone.classList.remove("is-hinted");
      return clone;
    }));
    return { flap, moving, side };
  }

  function play(snapshot, axis, folding) {
    if (!snapshot) return null;

    const { flap, moving, side } = snapshot;
    const vertical = axis === "vertical";
    // Opposite sides turn in opposite directions so each flap rises toward the player.
    const turn = side === "left" || side === "bottom" ? 180 : -180;
    const rotate = (angle) => `perspective(950px) rotate${vertical ? "Y" : "X"}(${angle}deg)`;
    const keyframes = folding
      ? [
        { transform: rotate(0), opacity: 1 },
        { transform: rotate(turn * 0.48), opacity: 1, offset: 0.46 },
        { transform: rotate(turn * 0.52), opacity: 0, offset: 0.52 },
        { transform: rotate(turn), opacity: 0 },
      ]
      : [
        { transform: rotate(turn), opacity: 0 },
        { transform: rotate(turn * 0.52), opacity: 0, offset: 0.46 },
        { transform: rotate(turn * 0.48), opacity: 1, offset: 0.52 },
        { transform: rotate(0), opacity: 1 },
      ];

    // On unfold, show the moving tiles in the flap until it reaches their new slots.
    if (!folding) moving.forEach((cell) => { cell.dataset.foldFlapHidden = ""; });
    board.append(flap);
    const animation = flap.animate(keyframes, {
      duration: FOLD_DURATION_MS,
      easing: "cubic-bezier(.3, .04, .25, 1)",
    });
    const cleanUp = () => {
      if (active?.animation !== animation) return;
      active = null;
      flap.remove();
      if (!folding) moving.forEach((cell) => { delete cell.dataset.foldFlapHidden; });
    };
    active = { animation, cleanUp };
    return animation.finished.then(cleanUp, cleanUp);
  }

  return { cancel, capture, play };
}
