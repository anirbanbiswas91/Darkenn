export const VARIANTS = [
  { name: "Liquid Transfer", curve: 0.32, merge: 0.20, soft: 0.065, neck: 0.080, opacity: 0.94 },
  { name: "Metaball Fluid", curve: 0.58, merge: 0.48, soft: 0.075, neck: 0.165, opacity: 1 },
  { name: "Luminous Wave", curve: 0.20, merge: 0.28, soft: 0.225, neck: 0.046, opacity: 0.58 },
];

// Coordinates follow the stacking order of Darkenn's .fold-bulb elements.
const LAYERS = {
  1: [[0, 0, 0.43]],
  2: [[0.16, 0.15, 0.22], [-0.16, -0.15, 0.22]],
  4: [[0.225, 0.225, 0.185], [-0.225, 0.225, 0.185],
    [0.225, -0.225, 0.185], [-0.225, -0.225, 0.185]],
};

export function position(slot, layer, layout) {
  const { size, columns, rows, stacks } = layout;
  const [x, y, r] = LAYERS[stacks[slot].length][layer];
  return { x, y, r, col: size - columns + slot % columns, row: size - rows + Math.floor(slot / columns) };
}

const unit = (x, y) => {
  const length = Math.hypot(x, y);
  return [x / length, y / length];
};

// Pair local opposites first. Unpaired light travels through the shared port.
// A balanced stack still has one trunk, never one per physical layer.
export function stackPorts(values) {
  const remaining = values.map((_, i) => i);
  const pairs = [];
  const offsets = LAYERS[values.length];
  for (const a of values.keys()) {
    if (!values[a] || !remaining.includes(a)) continue;
    let closest = Infinity;
    let b;
    for (const i of remaining) {
      if (values[i]) continue;
      const distance = Math.hypot(offsets[a][0] - offsets[i][0], offsets[a][1] - offsets[i][1]);
      if (distance < closest) {
        closest = distance;
        b = i;
      }
    }
    if (b === undefined) break;
    pairs.push([a, b]);
    remaining.splice(remaining.indexOf(a), 1);
    remaining.splice(remaining.indexOf(b), 1);
  }
  return { remaining, pairs };
}

export function routeTap({ before, after, clickedIndex: center, changedIndices, columns }) {
  const groups = new Map();
  const edges = [];
  const local = [];
  const bulbs = [];
  for (const slot of changedIndices) {
    const values = before[slot];
    const { remaining, pairs } = stackPorts(values);
    const layers = values.map((from, layer) => ({
      slot, layer, from, to: after[slot][layer], ports: [], center: slot === center,
      offset: LAYERS[values.length][layer], kind: "flow",
    }));
    groups.set(slot, { layers, remaining });
    bulbs.push(...layers);
    for (const [a, b] of pairs) {
      const p = layers[a], q = layers[b];
      const [x, y] = unit(q.offset[0] - p.offset[0], q.offset[1] - p.offset[1]);
      p.ports.push([x, y]);
      q.ports.push([-x, -y]);
      local.push({ a: p, b: q });
    }
  }
  const hub = groups.get(center);
  if (!hub) return { bulbs: [], edges, local };
  const uniform = bulbs.every((bulb) => bulb.from === bulbs[0].from);
  for (const [slot, neighbor] of groups) {
    if (slot === center) continue;
    const dx = slot % columns - center % columns;
    const dy = Math.floor(slot / columns) - Math.floor(center / columns);
    if (Math.abs(dx) + Math.abs(dy) !== 1) continue;
    const inward = neighbor.remaining.length
      ? !!neighbor.layers[neighbor.remaining[0]].from
      : !hub.layers[hub.remaining[0] ?? 0].from;
    function branch(group, outgoing, x, y) {
      const candidates = group.remaining.map((i) => group.layers[i]);
      const matching = candidates.filter(({ from }) => !!from === outgoing);
      let arms = matching.length ? matching : candidates;
      if (!arms.length) {
        // A balanced stack already transfers between its paired bulbs.
        // Use just its nearest matching bulb as the shared connection.
        const facing = group.layers.filter(({ from }) => !!from === outgoing);
        const dot = ({ offset }) => x * offset[0] + y * offset[1];
        arms = [facing.reduce((a, b) => dot(a) >= dot(b) ? a : b)];
      }
      for (const bulb of arms) {
        if (!!bulb.from === outgoing || group !== hub) {
          bulb.ports.push(unit(x * 0.5 - bulb.offset[0], y * 0.5 - bulb.offset[1]));
        }
      }
      return arms;
    }
    edges.push({
      center, slot, dx, dy, inward,
      origin: branch(hub, !inward, dx, dy),
      neighbor: branch(neighbor, inward, -dx, -dy),
    });
  }
  for (const bulb of bulbs) {
    if ((bulb.center && uniform) || !bulb.ports.length) bulb.kind = bulb.from ? "sink" : "birth";
  }
  return { bulbs, edges, local };
}

// The final folded effect has one broad wave per edge. Give every layer the
// same edge normal instead of aiming at a local partner or a point on the seam.
export function foldedWave({ before, after, clickedIndex }, links) {
  const bulbs = [];
  const uniform = (slot) => before[slot].every((bit) => bit === before[clickedIndex][0]);
  const allSame = uniform(clickedIndex) && links.every(({ slot }) => uniform(slot));
  const centerKind = allSame ? (before[clickedIndex][0] ? "sink" : "birth") : "radial";
  function stack(slot, dx, dy) {
    const center = slot === clickedIndex;
    before[slot].forEach((from, layer) => {
      const [x, y] = LAYERS[before[slot].length][layer];
      bulbs.push({
        slot, layer, from, to: after[slot][layer], center,
        kind: center ? centerKind : "wave",
        ports: center ? [] : [[-dx, -dy]],
        // Let the front reach the near row of bulbs a little earlier.
        delay: Math.max(0, (dx * x + dy * y) * 120),
      });
    });
  }
  stack(clickedIndex, 0, 0);
  for (const { slot, dx, dy } of links) stack(slot, dx, dy);
  return bulbs;
}

export function smooth(a, b, t) {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
}

export function smin(a, b, k) {
  const d = Math.max(k - Math.abs(a - b), 0);
  return Math.min(a, b) - d * d / (4 * k);
}

const maps = new Map();
export function arrival(bulb, n, variant) {
  const { curve, merge } = VARIANTS[variant];
  const key = [n, variant, bulb.kind, bulb.to, ...bulb.ports.flat()].join("/");
  if (maps.has(key)) return maps.get(key);
  const field = new Float32Array(n * n);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < field.length; i++) {
    const x = 2 * (i % n + 0.5) / n - 1;
    const y = 2 * (Math.floor(i / n) + 0.5) / n - 1;
    const r = Math.hypot(x, y);
    let d = Infinity;
    for (const [dx, dy] of bulb.ports) {
      const u = 1 - x * dx - y * dy;
      const v = x * dy - y * dx;
      // A circular front just outside the glass curves gently as it sweeps across.
      const distance = bulb.kind === "wave" ? Math.hypot(u + 0.28, v)
        : variant === 1 ? Math.hypot(u, 1.26 * v) : u + curve * v * v;
      d = smin(d, distance, merge);
    }
    if (bulb.kind === "radial") {
      // Exchange equal lit areas in mixed stacks. The area of a disk grows as r².
      d = r * r;
    } else if (bulb.kind === "birth" || bulb.kind === "sink") {
      // A central nucleus grows small lobes in the directions of the active ports.
      d = r * (1 - (variant === 1 ? 0.25 : 0.12) * Math.max(0, 1 - d));
    }
    field[i] = d;
    if (r <= 1) {
      lo = Math.min(lo, d);
      hi = Math.max(hi, d);
    }
  }
  for (let i = 0; i < field.length; i++) {
    const value = Math.min(1, Math.max(0, (field[i] - lo) / (hi - lo || 1)));
    field[i] = bulb.to ? value : 1 - value;
  }
  if (maps.size >= 256) maps.delete(maps.keys().next().value);
  maps.set(key, field);
  return field;
}

export function startField(bulb, n, variant, previous) {
  const map = arrival(bulb, n, variant);
  const initial = previous ? previous.slice() : new Float32Array(n * n).fill(bulb.from);
  let min = 1, max = 0;
  if (previous) {
    for (let i = 0; i < map.length; i++) {
      if (Math.abs(initial[i] - bulb.to) < 0.003) continue;
      min = Math.min(min, map[i]);
      max = Math.max(max, map[i]);
    }
  }
  let [begin, end] = bulb.to ? [120, 450] : [40, 355];
  if (bulb.kind === "birth") [begin, end] = [0, 260];
  if (bulb.kind === "sink") [begin, end] = [165, 465];
  if (bulb.kind === "radial") [begin, end] = [20, 350];
  if (bulb.kind === "wave") [begin, end] = bulb.to ? [90, 420] : [60, 385];
  return {
    bulb, map, n, variant, initial, light: initial.slice(), accent: new Float32Array(n * n),
    min: previous && min <= max ? min : 0, max: previous && min <= max ? max : 1,
    begin: previous ? 0 : begin + (bulb.delay ?? 0), end,
  };
}

// Time uses the design's 500 ms reference clock, including when scrubbing.
export function sampleField(field, time) {
  const { begin, end, map, initial, light, accent, min, max, variant, bulb } = field;
  const w = VARIANTS[variant].soft * Math.max(0.25, max - min);
  const front = min - w + (max - min + 2 * w) * smooth(begin, end, time);
  const contact = bulb.center ? 0.04 * (1 - smooth(0, 50, time)) : 0;
  const intensity = variant === 2 ? 0.025 : 0.06;
  for (let i = 0; i < light.length; i++) {
    const m = time <= begin ? 0 : time >= end ? 1 : smooth(map[i] - w, map[i] + w, front);
    light[i] = initial[i] + (bulb.to - initial[i]) * m;
    accent[i] = intensity * 4 * m * (1 - m) * Math.abs(bulb.to - initial[i]) + contact;
  }
  return light;
}

export function neckStrength(t) {
  return smooth(40, 150, t) * (1 - smooth(280, 395, t));
}
