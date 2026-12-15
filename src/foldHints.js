import { getFoldSessionPuzzle } from "./foldGame.js?v=polish-feedback-r1";
import { BOARD_SIZE, getAffectedStacks, getFoldLayouts, getLayout, isFoldAxisActive } from "./foldGeometry.js?v=polish-feedback-r1";

const ruleCache = new Map();

function getTapActions(size, layouts) {
  return layouts.flatMap((layout) => {
    const { stacks } = getLayout(layout, size);
    return stacks.map((_, index) => {
      const cells = getAffectedStacks(index, layout, size).flatMap((neighbor) => stacks[neighbor]);
      const effect = cells.reduce((mask, cell) => mask | (1n << BigInt(cell)), 0n);
      return { layout, index, key: `${layout}:${index}`, effect };
    });
  });
}

function buildDistanceTable(actions) {
  const boardCount = 1 << (BOARD_SIZE * BOARD_SIZE);
  const effects = actions.map(({ effect }) => Number(effect));
  const distances = new Int8Array(boardCount).fill(-1);
  const pending = new Uint16Array(boardCount);
  let tail = 1;
  distances[0] = 0;

  // Reversible taps let a search from darkness find exact 4×4 distances.
  for (let head = 0; head < tail; head += 1) {
    const current = pending[head];
    for (const effect of effects) {
      const next = current ^ effect;
      if (distances[next] !== -1) continue;
      distances[next] = distances[current] + 1;
      pending[tail] = next;
      tail += 1;
    }
  }
  return distances;
}

function buildBasis(actions, cellCount) {
  const basis = new Array(cellCount);
  const masks = Array.from({ length: cellCount }, (_, index) => 1n << BigInt(index));
  actions.forEach((action, index) => {
    let effect = action.effect;
    let taps = 1n << BigInt(index);
    for (let cell = cellCount - 1; cell >= 0 && effect; cell -= 1) {
      if ((effect & masks[cell]) === 0n) continue;
      const pivot = basis[cell];
      if (!pivot) {
        basis[cell] = { effect, taps };
        break;
      }
      effect ^= pivot.effect;
      taps ^= pivot.taps;
    }
  });
  return { basis, masks };
}

function getRules(size, layouts) {
  const key = `${size}:${layouts.join(",")}`;
  if (!ruleCache.has(key)) {
    const actions = getTapActions(size, layouts);
    const rules = size === BOARD_SIZE
      ? { actions, distances: buildDistanceTable(actions) }
      : { actions, ...buildBasis(actions, size * size) };
    ruleCache.set(key, rules);
  }
  return ruleCache.get(key);
}

function routeFromBasis({ actions, basis, masks }, board) {
  let remaining = board;
  let taps = 0n;
  for (let cell = basis.length - 1; cell >= 0; cell -= 1) {
    if ((remaining & masks[cell]) === 0n) continue;
    const pivot = basis[cell];
    if (!pivot) return null;
    remaining ^= pivot.effect;
    taps ^= pivot.taps;
  }
  return actions.filter((_, index) => (taps & (1n << BigInt(index))) !== 0n);
}

function routeFromWitness(actions, board, solution, tapParity) {
  if (!solution) return null;

  // A tap cancels itself. The witness XOR player taps clears the live board.
  const pending = new Set(solution.map(([layout, index]) => `${layout}:${index}`));
  for (const key of tapParity) {
    if (!pending.delete(key)) pending.add(key);
  }
  const route = actions.filter(({ key }) => pending.has(key));
  const effect = route.reduce((mask, action) => mask ^ action.effect, 0n);
  return effect === board ? route : null;
}

function nextFoldAction(active, target, axes) {
  const remove = axes.find((axis) => isFoldAxisActive(active, axis) && !isFoldAxisActive(target, axis));
  if (remove) return { action: "unfold", axis: remove };
  const add = axes.find((axis) => !isFoldAxisActive(active, axis) && isFoldAxisActive(target, axis));
  return add ? { action: "fold", axis: add } : null;
}

function findHint(board, orientation, { axes, allowDoubleFold, solution }, tapParity = []) {
  const current = board.reduce((mask, light, index) => light ? mask | (1n << BigInt(index)) : mask, 0n);
  if (current === 0n) return nextFoldAction(orientation, "none", axes);

  const size = Math.sqrt(board.length);
  const rules = getRules(size, getFoldLayouts(axes, allowDoubleFold));
  let route;
  if (rules.distances) {
    const mask = Number(current);
    const steps = rules.distances[mask];
    if (steps < 1) return null;
    route = rules.actions.filter(({ effect }) => rules.distances[mask ^ Number(effect)] === steps - 1);
  } else {
    const basis = routeFromBasis(rules, current);
    const witness = routeFromWitness(rules.actions, current, solution, tapParity);
    // Keep this choice independent of the fold position so a hint never cycles between folds.
    route = witness && (!basis || witness.length <= basis.length) ? witness : basis;
  }

  const tap = route?.find(({ layout }) => layout === orientation);
  if (tap) return { action: "tap", index: tap.index };
  const next = route?.[0];
  return next ? nextFoldAction(orientation, next.layout, axes) : null;
}

export function getHint(board, orientation, axes) {
  const hint = findHint(board, orientation, { axes, allowDoubleFold: false });
  return hint?.action === "unfold" ? { action: "unfold" } : hint;
}

export function getSessionHint(game) {
  return findHint(game.board, game.orientation, getFoldSessionPuzzle(game), game.tapParity);
}
