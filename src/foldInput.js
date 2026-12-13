import { isFoldAxisActive } from "./foldGeometry.js?v=fold-r1";

const SWIPE_DISTANCE = 32;

function swipeOrigin(axis, dx, dy) {
  if (axis === "vertical") return dx > 0 ? "left" : "right";
  return dy > 0 ? "top" : "bottom";
}

function activeSide(orientation, axis, sides) {
  if (!isFoldAxisActive(orientation, axis)) return null;
  return sides?.[axis] ?? (axis === "vertical" ? "left" : "top");
}

export function getFoldSwipeAxis(orientation, dx, dy, canStackFolds = false, sides = {}) {
  const xDistance = Math.abs(dx);
  const yDistance = Math.abs(dy);
  if (Math.max(xDistance, yDistance) < SWIPE_DISTANCE || xDistance === yDistance) return null;

  const axis = xDistance > yDistance ? "vertical" : "horizontal";
  const side = activeSide(orientation, axis, sides);
  // A folded flap can only travel back towards its original edge.
  if (side) return swipeOrigin(axis, dx, dy) === side ? null : axis;
  return orientation === "none" || canStackFolds ? axis : null;
}

export function wireFoldGestures({ board, getOrientation, getFoldSides = () => ({}), canStackFolds, onFold }) {
  let start = null;
  let suppressClick = false;
  const cancel = () => { start = null; };
  if (!board) return cancel;

  board.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    if (getOrientation() === null) return;
    start = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  board.addEventListener("pointercancel", (event) => {
    if (start?.id === event.pointerId) cancel();
  });
  board.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "mouse") cancel();
  });
  board.addEventListener("pointerup", (event) => {
    if (start?.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    cancel();
    const orientation = getOrientation();
    if (orientation === null || Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_DISTANCE) return;
    suppressClick = true;
    const sides = getFoldSides();
    const axis = getFoldSwipeAxis(orientation, dx, dy, canStackFolds(), sides);
    if (axis) onFold(axis, activeSide(orientation, axis, sides) ?? swipeOrigin(axis, dx, dy));
  });
  board.addEventListener("click", (event) => {
    if (!suppressClick || event.detail === 0) return;
    suppressClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, { capture: true });
  return cancel;
}
