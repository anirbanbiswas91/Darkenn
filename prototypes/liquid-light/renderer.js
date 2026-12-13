import { position, VARIANTS, routeTap, foldedWave, sampleField, startField, neckStrength, smooth } from "./field.js?v=final-r4";
import { connections, drawConnections } from "./connections.js?v=edges-r1";

const material = new Map();
const stops = [
  [0.06, 255, 255, 255], [0.14, 255, 246, 207], [0.34, 255, 224, 159],
  [0.64, 244, 186, 98], [0.90, 196, 122, 36], [1, 154, 90, 22],
];

// One small reusable texture per sample size. Only alpha and the thin moving
// rim change. Canvas never needs to read the board's pixels back.
function texture(n) {
  if (material.has(n)) return material.get(n);
  const canvas = document.createElement("canvas");
  // Batch all moving bulbs of this diameter into one vertical texture.
  // Uploading after each bulb would force the browser to copy its source
  // dozens of times per frame during rapid double-folded taps.
  canvas.width = n;
  canvas.height = n * 64;
  const ctx = canvas.getContext("2d");
  const pixels = ctx.createImageData(n, canvas.height);
  const base = new Uint8ClampedArray(4 * n * n);
  for (let i = 0; i < n * n; i++) {
    const x = (i % n + 0.5) / n;
    const y = (Math.floor(i / n) + 0.5) / n;
    const d = Math.hypot(x - 0.36, y - 0.27) / 0.971;
    let j = 1;
    while (j < stops.length - 1 && d > stops[j][0]) j++;
    const a = stops[j - 1], b = stops[j];
    const u = Math.max(0, (d - a[0]) / (b[0] - a[0]));
    const rim = smooth(0.40, 0.51, Math.hypot(x - 0.5, y - 0.5)) * 0.45 * 1.08;
    for (let c = 0; c < 3; c++) {
      const gold = a[c + 1] * (1 - u) + b[c + 1] * u;
      base[4 * i + c] = gold + (255 - gold) * rim;
    }
    base[4 * i + 3] = 255 * ((0.5 - Math.hypot(x - 0.5, y - 0.5)) * n + 0.5);
  }
  const aura = document.createElement("canvas");
  aura.width = aura.height = n * 2;
  const glow = aura.getContext("2d");
  const gradient = glow.createRadialGradient(n, n, 0, n, n, n);
  gradient.addColorStop(0, "#ffbf5a24");
  gradient.addColorStop(0.48, "#ffc36385");
  gradient.addColorStop(0.62, "#ffb8523a");
  gradient.addColorStop(1, "#ffb85000");
  glow.fillStyle = gradient;
  glow.fillRect(0, 0, 2 * n, 2 * n);
  const brush = { canvas, ctx, pixels, aura, base, points: [], opacity: new Float32Array(64) };
  material.set(n, brush);
  return brush;
}

function queueBulb(field, point) {
  const { light, accent, n } = field;
  const brush = texture(n);
  const { data } = brush.pixels;
  const offset = brush.points.length * brush.base.length;
  let sum = 0;
  for (let i = 0; i < light.length; i++) {
    const j = 4 * i;
    sum += light[i];
    data[offset + j] = brush.base[j];
    data[offset + j + 1] = brush.base[j + 1] + accent[i] * 230;
    data[offset + j + 2] = brush.base[j + 2] + accent[i] * 255;
    data[offset + j + 3] = brush.base[j + 3] * light[i];
  }
  if (sum === 0) return;
  brush.opacity[brush.points.length] = sum / light.length;
  brush.points.push(point);
}

function drawBulbs(ctx) {
  for (const [n, brush] of material) {
    const count = brush.points.length;
    if (!count) continue;
    brush.ctx.putImageData(brush.pixels, 0, 0, 0, 0, n, n * count);
    for (let i = 0; i < count; i++) {
      const { x, y, r } = brush.points[i];
      ctx.globalAlpha = brush.opacity[i];
      ctx.drawImage(brush.aura, x - 2 * r, y - 2 * r, 4 * r, 4 * r);
      ctx.globalAlpha = 1;
      ctx.drawImage(brush.canvas, 0, n * i, n, n, x - r, y - r, 2 * r, 2 * r);
    }
    brush.points.length = 0;
  }
}

// A curved waist with a travelling highlight. Folded arms terminate at a
// common junction on each side, leaving just one crossing at the seam.
function stream(ctx, a, b, width, strength, variant, t, trunk = false) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length < 0.01 || strength <= 0) return;
  const style = VARIANTS[variant];
  const waist = width * (0.35 + 0.65 * strength);
  const flare = trunk ? 1 : variant === 1 ? 1.65 : 2.25;
  if (width < 1.3) {
    // At phone scale a split branch can be narrower than a pixel.
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = "rgba(255,218,142," + (strength * style.opacity) + ")";
    ctx.lineWidth = 2 * waist;
    ctx.lineCap = "round";
    ctx.stroke();
    return;
  }
  const middle = Math.min(0.91, Math.max(0.09, smooth(75, 340, t)));
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(Math.atan2(dy, dx));
  const gradient = ctx.createLinearGradient(0, 0, length, 0);
  gradient.addColorStop(0, "#f5bb60");
  gradient.addColorStop(middle, "#fff6c7");
  gradient.addColorStop(1, "#ffd98c");
  ctx.fillStyle = gradient;
  function ribbon(w, alpha) {
    ctx.globalAlpha = alpha * strength * style.opacity;
    const end = flare * w;
    ctx.beginPath();
    ctx.moveTo(0, -end);
    ctx.bezierCurveTo(length * 0.32, -w * 0.46, length * 0.68, -w * 0.46, length, -end);
    ctx.bezierCurveTo(length + 1.35 * end, -end, length + 1.35 * end, end, length, end);
    ctx.bezierCurveTo(length * 0.68, w * 0.46, length * 0.32, w * 0.46, 0, end);
    ctx.bezierCurveTo(-1.35 * end, end, -1.35 * end, -end, 0, -end);
    ctx.fill();
  }
  if (width > 1.5) ribbon(waist * (variant === 2 ? 3.3 : 1.4), 0.13);
  ribbon(waist, 1);
  ctx.restore();
}

function drawRoute(view, flow, time) {
  const { ctx, cell, variant } = view;
  const { edges, local, start, stop } = flow;
  const t = time - start;
  const strength = neckStrength(t) * (stop == null ? 1 : 1 - smooth(stop, stop + 60, time));
  if (strength <= 0) return;
  const point = (bulb) => view.points[bulb.slot][bulb.layer];
  const width = Math.max(0.8, cell * VARIANTS[variant].neck * 0.43);
  function lip(p, target, depth) {
    const k = p.r * depth / Math.hypot(target.x - p.x, target.y - p.y);
    return { x: p.x + (target.x - p.x) * k, y: p.y + (target.y - p.y) * k };
  }
  for (const edge of edges) {
    const { dx, dy, inward, origin, neighbor } = edge;
    const center = point(origin[0]);
    const seam = { x: center.cx + dx * cell / 2, y: center.cy + dy * cell / 2 };
    ctx.save();
    ctx.beginPath();
    ctx.rect(center.cx - cell / 2 + Math.min(dx, 0) * cell,
      center.cy - cell / 2 + Math.min(dy, 0) * cell, (1 + Math.abs(dx)) * cell, (1 + Math.abs(dy)) * cell);
    ctx.clip();
    if (center.single && point(neighbor[0]).single) {
      const outer = point(neighbor[0]);
      const depth = variant === 1 ? 0.85 : 0.93;
      const a = lip(center, seam, depth), b = lip(outer, seam, depth);
      stream(ctx, inward ? b : a, inward ? a : b, width, strength, variant, t);
    } else {
      const junction = (k) => ({ x: seam.x + dx * cell * k, y: seam.y + dy * cell * k });
      const near = junction(-0.065), far = junction(0.065);
      function arms(layers, joint, outgoing) {
        for (const bulb of layers) {
          const p = point(bulb);
          const tip = lip(p, joint, 0.83);
          stream(ctx, outgoing ? tip : joint, outgoing ? joint : tip, width * 0.42, strength, variant, t, true);
        }
      }
      arms(origin, near, !inward);
      arms(neighbor, far, inward);
      stream(ctx, inward ? far : near, inward ? near : far, width * 0.62, strength, variant, t, true);
    }
    ctx.restore();
  }
  for (const { a, b } of local) {
    const p = point(a), q = point(b);
    stream(ctx, lip(p, q, 0.75), lip(q, p, 0.75), width * 0.42, strength, variant, t, true);
  }
}

// Only projected, visible bulb values enter the view. The prototype's single
// clock owns scheduling so each variant can also be sampled at an exact time.
export class View {
  constructor(grid, layout, variant, still = false, connection = null, zoom = false) {
    this.grid = grid;
    const { size, rows, columns, stacks } = layout;
    this.layout = { size, rows, columns, stacks };
    this.variant = variant;
    this.connection = connection;
    this.fields = new Map();
    this.flows = [];
    this.canvas = document.createElement("canvas");
    this.canvas.setAttribute("aria-hidden", "true");
    this.ctx = this.canvas.getContext("2d");
    grid.dataset.fold = layout.orientation;
    this.sheetSize = size;
    this.half = layout.half;
    this.tiles = layout.stacks.map((stack, slot) => {
      const tile = document.createElement(still ? "div" : "button");
      tile.className = "board-cell" + (stack.length > 1 ? " fold-stack" : "");
      tile.dataset.slot = slot;
      tile.dataset.layers = stack.length;
      if (stack.length > 1) {
        for (let i = 0; i < stack.length; i++) {
          const bulb = document.createElement("span");
          bulb.className = "fold-bulb";
          tile.append(bulb);
        }
      }
      return tile;
    });
    grid.replaceChildren(...this.tiles, this.canvas);
    this.setZoom(zoom);
  }

  // The double fold's visible quadrant is square, including on odd boards.
  // Fit it to the frame without changing the stack indices or animation clock.
  setZoom(zoom) {
    const enlarge = zoom && this.grid.dataset.fold === "both";
    this.layout.size = enlarge ? this.layout.columns : this.sheetSize;
    this.grid.style.setProperty("--grid-size", this.layout.size);
    this.grid.classList.toggle("half", this.half && !enlarge);
    this.grid.classList.toggle("odd", !!(this.sheetSize % 2));
    this.tiles.forEach((tile, slot) => {
      const { row, col } = position(slot, 0, this.layout);
      tile.style.gridArea = (row + 1) + " / " + (col + 1);
    });
    this.invalidateLayout();
  }

  invalidateLayout() {
    const width = this.grid.getBoundingClientRect().width;
    if (!width || !this.ctx) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = this.canvas.height = Math.round(width * ratio);
    const scale = this.canvas.width / width;
    this.ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const cell = this.cell = width / this.layout.size;
    this.points = this.layout.stacks.map((stack, slot) => stack.map((_, layer) => {
      const { row, col, x, y, r } = position(slot, layer, this.layout);
      const cx = cell * (col + 0.5), cy = cell * (row + 0.5);
      return { x: cx + x * (cell - 2), y: cy + y * (cell - 2), r: r * (cell - 2), cx, cy, single: stack.length === 1 };
    }));
  }

  show(slot, values, animating = false) {
    const tile = this.tiles[slot];
    const on = values.some(Boolean);
    if (!animating) {
      tile.style.removeProperty("--settle");
      tile.classList.remove("settling");
      tile.classList.toggle("is-on", on);
      if (values.length > 1) {
        values.forEach((value, i) => {
          tile.children[i].dataset.lit = String(!!value);
        });
      }
    }
    const count = values.filter(Boolean).length;
    tile.setAttribute("aria-pressed", count && count < values.length ? "mixed" : String(on));
    const cols = this.layout.columns;
    tile.setAttribute("aria-label", "Row " + (1 + Math.floor(slot / cols)) + ", column " + (1 + slot % cols)
      + ", " + count + " of " + values.length + " lit");
  }

  cancel(values = this.values) {
    this.fields.clear();
    this.flows = [];
    this.values = values;
    this.ctx?.clearRect(0, 0, this.canvas.width, this.canvas.height);
    values.forEach((stack, slot) => this.show(slot, stack));
  }

  transition(change, now) {
    if (!this.points) return this.cancel(change.after);
    const affected = new Set(change.changedIndices);
    for (const flow of this.flows) {
      if (flow.stop == null && flow.slots.some((s) => affected.has(s))) flow.stop = now;
    }
    // Keep the net direction even while showing the original. Switching styles
    // mid-tap can then redraw the exact same fields, including interrupted taps.
    const links = this.connection ? connections(change, "flow") : null;
    const useFoldedBulbs = this.connection === "combined" && this.grid.dataset.fold !== "none";
    const { bulbs, edges, local } = useFoldedBulbs
      ? { bulbs: foldedWave(change, links), edges: [], local: [] }
      : routeTap(change);
    this.flows.push({ edges, local, links, start: now, slots: change.changedIndices });
    this.values = change.after;
    for (const slot of affected) this.show(slot, this.values[slot], true);
    for (const bulb of bulbs) {
      const key = bulb.slot * 4 + bulb.layer;
      const previous = this.fields.get(key);
      const point = this.points[bulb.slot][bulb.layer];
      const n = previous?.n ?? Math.max(16, Math.min(64, Math.ceil(point.r / 4) * 8));
      const light = previous && now - previous.start < 500 ? sampleField(previous, now - previous.start) : null;
      this.fields.set(key, { ...startField(bulb, n, this.variant, light), start: now, pending: true });
    }
  }

  paint(now, shared = null) {
    if (!this.fields.size || !this.points) return;
    const dirty = new Set();
    for (const { bulb } of this.fields.values()) dirty.add(bulb.slot);
    for (const { slots } of this.flows) for (const slot of slots) dirty.add(slot);
    // The diffuse rim extends beyond its tile. Erase it before drawing any
    // independent regions, including on the last frame of an interrupted tap.
    for (const slot of dirty) {
      const { cx, cy } = this.points[slot][0];
      this.ctx.clearRect(cx - this.cell, cy - this.cell, this.cell * 2, this.cell * 2);
    }
    this.flows = this.flows.filter(({ start, stop }) => now - start < 395 && (stop == null || now - stop < 60));
    const refined = this.connection && this.connection !== "original";
    if (!refined) {
      for (const flow of this.flows) drawRoute(this, flow, now);
    }
    // Only the connections differ in the folded comparison. Rasterize the
    // common bulbs once for the three aligned canvases, keeping independent
    // fields for retargeting or inspecting a paused frame.
    const reuse = shared?.ready;
    for (const [key, field] of this.fields) {
      const { slot, layer } = field.bulb;
      const time = now - field.start;
      if (time >= 500) {
        if (!layer) this.show(slot, this.values[slot]);
        this.fields.delete(key);
        continue;
      }
      // Leave the previous painted tile intact until the first canvas frame.
      // Blend its native halo back in as the moving boundary settles.
      const tile = this.tiles[slot];
      if (field.pending) {
        if (!layer) {
          tile.classList.remove("settling");
          tile.classList.remove("is-on");
          tile.style.removeProperty("--settle");
        }
        const bulb = tile.children[layer];
        if (bulb && bulb.dataset.lit !== "false") bulb.dataset.lit = "false";
        field.pending = false;
      }
      if (layer === 0 && time > 420 && this.values[slot].some(Boolean)) {
        tile.classList.add("settling");
        tile.style.setProperty("--settle", smooth(420, 500, time).toFixed(3));
      }
      if (!reuse) {
        sampleField(field, time);
        queueBulb(field, this.points[slot][layer]);
      }
    }
    if (shared) {
      const width = this.cell * this.layout.size;
      if (!reuse) {
        const scale = this.canvas.width / width;
        shared.ctx.setTransform(scale, 0, 0, scale, 0, 0);
        shared.ctx.clearRect(0, 0, width, width);
        drawBulbs(shared.ctx);
        shared.ready = true;
      }
      this.ctx.drawImage(shared.canvas, 0, 0, width, width);
    } else {
      drawBulbs(this.ctx);
    }
    if (refined) {
      for (const flow of this.flows) drawConnections(this, flow, now);
    }
  }
}
