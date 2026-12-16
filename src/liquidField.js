// Luminous Wave in cell units. Layer order matches the absolutely positioned
// .fold-bulb elements, including the fixed center lines of an odd sheet.
const LAYERS = {
  1: [[0, 0, 0.43]],
  2: [[0.16, 0.15, 0.22], [-0.16, -0.15, 0.22]],
  4: [
    [0.225, 0.225, 0.185], [-0.225, 0.225, 0.185],
    [0.225, -0.225, 0.185], [-0.225, -0.225, 0.185],
  ],
};

export function position(slot, layer, { size, columns, rows, stacks, rowOffset = size - rows, columnOffset = size - columns }) {
  const [x, y, r] = LAYERS[stacks[slot].length][layer];
  return { x, y, r, col: columnOffset + slot % columns, row: rowOffset + Math.floor(slot / columns) };
}

// Keep the merge order stable whether the engine supplied a board diff or a
// list of affected stacks. Only the visible, changed neighbors can carry light.
const DIRECTIONS = [[0, -1], [0, 1], [-1, 0], [1, 0]];

export function routeTap({ before, after, clickedIndex: center, changedIndices, columns }, folded) {
  const bulbs = [], edges = [];
  if (!before[center] || !after[center] || !changedIndices.includes(center)) return { bulbs, edges };
  const first = before[center][0];
  const ports = [];
  let uniform = before[center].every((value) => value === first);
  for (const [dx, dy] of DIRECTIONS) {
    const column = center % columns + dx;
    if (column < 0 || column >= columns) continue;
    const slot = center + dy * columns + dx;
    if (!changedIndices.includes(slot) || !before[slot] || !after[slot]) continue;
    // The neighbor's net change sets the flow, even when individual layers
    // flip in opposite directions. A balanced stack shimmers in place.
    const change = after[slot].reduce((sum, light, i) => sum + light - before[slot][i], 0);
    edges.push({ center, slot, dx, dy, direction: Math.sign(change) });
    if (!before[slot].every((value) => value === first)) uniform = false;
    if (!folded && before[slot][0] !== first) ports.push([dx, dy]);
  }

  // Flat neighbors can drain into the center from several directions. In a
  // fold the tapped layers change radially and share one flow per edge.
  const centerKind = uniform ? (first ? "sink" : "birth") : (folded ? "radial" : "flow");
  function append(slot, kind, directions, dx, dy) {
    const offsets = LAYERS[before[slot].length];
    before[slot].forEach((from, layer) => {
      const [x, y] = offsets[layer];
      bulbs.push({
        slot, layer, from, to: after[slot][layer], center: slot === center, kind, ports: directions,
        delay: Math.max(0, (dx * x + dy * y) * 120),
      });
    });
  }
  append(center, centerKind, ports, 0, 0);
  for (const { slot, dx, dy } of edges) {
    append(slot, folded ? "wave" : "flow", [[-dx, -dy]], dx, dy);
  }
  return { bulbs, edges };
}

export function smooth(a, b, t) {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
}

// Blend the nearest wavefronts over 0.28 radii to round their intersection.
function merge(a, b) {
  const k = 0.28;
  const d = Math.max(k - Math.abs(a - b), 0);
  return Math.min(a, b) - d * d / (4 * k);
}

// Maps are independent of the puzzle, its position and any interrupted frame.
// Keeping only a bounded set lets equal bulbs share their spatial samples.
const maps = new Map();
function arrival({ kind, ports, to }, n) {
  const key = [n, kind, to, ...ports].join("/");
  if (maps.has(key)) return maps.get(key);
  const field = new Float32Array(n * n);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < field.length; i++) {
    const x = 2 * (i % n + 0.5) / n - 1;
    const y = 2 * (Math.floor(i / n) + 0.5) / n - 1;
    const r = Math.hypot(x, y);
    // Equal areas change together in a mixed stack, where disk area scales as r².
    let distance = kind === "radial" ? r * r : r;
    if (ports.length) {
      distance = Infinity;
      for (const [dx, dy] of ports) {
        const u = 1 - x * dx - y * dy;
        const v = x * dy - y * dx;
        const front = kind === "wave" ? Math.hypot(u + 0.28, v) : u + 0.20 * v * v;
        distance = merge(distance, front);
      }
    }
    field[i] = distance;
    if (r <= 1) {
      lo = Math.min(lo, distance);
      hi = Math.max(hi, distance);
    }
  }
  for (let i = 0; i < field.length; i++) {
    const value = Math.min(1, Math.max(0, (field[i] - lo) / (hi - lo || 1)));
    field[i] = to ? value : 1 - value;
  }
  if (maps.size >= 256) maps.delete(maps.keys().next().value);
  maps.set(key, field);
  return field;
}

// The renderer scales the approved 500 ms reference clock to the actual duration.
const TIMING = { birth: [0, 260], sink: [165, 465], radial: [20, 350] };
const BUFFER_POOL = new Map();

function takeBuffer(length) {
  const bucket = BUFFER_POOL.get(length);
  return bucket?.length ? bucket.pop() : new Float32Array(length);
}

export function recycleField(field) {
  if (!field) return;
  const length = field.n * field.n;
  let bucket = BUFFER_POOL.get(length);
  if (!bucket) {
    bucket = [];
    BUFFER_POOL.set(length, bucket);
  }
  for (const buf of [field.initial, field.light, field.accent]) {
    if (buf && bucket.length < 192) bucket.push(buf);
  }
}

export function startField(bulb, n, previous) {
  const map = arrival(bulb, n);
  const length = n * n;
  const initial = takeBuffer(length);
  if (previous) initial.set(previous);
  else initial.fill(bulb.from);
  let min = 1, max = 0;
  // Retarget the actual shape. Restrict the new front to pixels that still
  // need to change so a quick reversal starts moving immediately.
  if (previous) {
    for (let i = 0; i < map.length; i++) {
      if (Math.abs(initial[i] - bulb.to) < 0.003) continue;
      min = Math.min(min, map[i]);
      max = Math.max(max, map[i]);
    }
  }
  if (min > max) {
    min = 0;
    max = 1;
  }
  const [begin, end] = TIMING[bulb.kind] ?? (bulb.kind === "wave"
    ? (bulb.to ? [90, 420] : [60, 385])
    : (bulb.to ? [120, 450] : [40, 355]));
  const light = takeBuffer(length);
  light.set(initial);
  const accent = takeBuffer(length);
  accent.fill(0);
  return {
    bulb, map, n, initial, light, accent,
    min, max, begin: previous ? 0 : begin + bulb.delay, end,
  };
}

export function sampleField(field, time) {
  const { begin, end, map, initial, light, accent, min, max, bulb } = field;
  const w = 0.225 * Math.max(0.25, max - min);
  const front = min - w + (max - min + 2 * w) * smooth(begin, end, time);
  const contact = bulb.center ? 0.04 * (1 - smooth(0, 50, time)) : 0;
  for (let i = 0; i < light.length; i++) {
    const m = time <= begin ? 0 : time >= end ? 1 : smooth(map[i] - w, map[i] + w, front);
    light[i] = initial[i] + (bulb.to - initial[i]) * m;
    accent[i] = 0.1 * m * (1 - m) * Math.abs(bulb.to - initial[i]) + contact;
  }
  return light;
}
