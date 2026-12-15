import { isFoldAxisActive } from "./foldGeometry.js?v=polish-feedback-r1";

const SWIPE_DISTANCE = 32;
const SWIPE_RATIO = 1.4;

function swipeOrigin(axis, dx, dy) {
  if (axis === "vertical") return dx > 0 ? "left" : "right";
  return dy > 0 ? "top" : "bottom";
}

function activeSide(orientation, axis, sides) {
  if (!isFoldAxisActive(orientation, axis)) return null;
  return sides?.[axis] ?? (axis === "vertical" ? "left" : "top");
}

function getMinSwipeDistance(board) {
  const width = board?.getBoundingClientRect?.().width ?? 0;
  return width > 0 ? Math.max(24, width * 0.08) : SWIPE_DISTANCE;
}

export function getFoldSwipeAxis(
  orientation,
  dx,
  dy,
  canStackFolds = false,
  sides = {},
  minDistance = SWIPE_DISTANCE,
) {
  const xDistance = Math.abs(dx);
  const yDistance = Math.abs(dy);
  const major = Math.max(xDistance, yDistance);
  const minor = Math.min(xDistance, yDistance);
  if (major < minDistance || major < minor * SWIPE_RATIO) return null;

  const axis = xDistance > yDistance ? "vertical" : "horizontal";
  const side = activeSide(orientation, axis, sides);
  // A folded flap can only travel back towards its original edge.
  if (side) return swipeOrigin(axis, dx, dy) === side ? null : axis;
  return orientation === "none" || canStackFolds ? axis : null;
}

export function wireFoldGestures({ board, getOrientation, getFoldSides = () => ({}), canStackFolds, onFold }) {
  let start = null;
  let suppressClick = false;
  let suppressRaf = 0;

  const clearSuppressTimer = () => {
    if (suppressRaf && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(suppressRaf);
    }
    suppressRaf = 0;
  };

  const scheduleSuppressReset = () => {
    clearSuppressTimer();
    if (typeof requestAnimationFrame === "function") {
      suppressRaf = requestAnimationFrame(() => {
        suppressClick = false;
        suppressRaf = 0;
      });
    }
  };

  const cancel = () => {
    start = null;
    suppressClick = false;
    clearSuppressTimer();
  };

  if (!board) return cancel;
  const releaseTarget = board.ownerDocument?.defaultView ?? board;

  board.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    cancel();
    if (getOrientation() === null) return;
    start = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });

  releaseTarget.addEventListener("pointercancel", (event) => {
    if (start?.id === event.pointerId) cancel();
  });

  releaseTarget.addEventListener("pointerup", (event) => {
    if (start?.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    cancel();
    const orientation = getOrientation();
    const minDistance = getMinSwipeDistance(board);
    if (orientation === null || Math.max(Math.abs(dx), Math.abs(dy)) < minDistance) return;
    // Always consume any trailing click from an intentional swipe drag, then clear asynchronously.
    suppressClick = true;
    scheduleSuppressReset();
    const sides = getFoldSides();
    const axis = getFoldSwipeAxis(orientation, dx, dy, canStackFolds(), sides, minDistance);
    if (axis) onFold(axis, activeSide(orientation, axis, sides) ?? swipeOrigin(axis, dx, dy));
  });

  board.addEventListener("click", (event) => {
    if (!suppressClick || event.detail === 0) return;
    suppressClick = false;
    clearSuppressTimer();
    event.preventDefault();
    event.stopImmediatePropagation();
  }, { capture: true });

  return cancel;
}
