import { position, recycleField, routeTap, sampleField, smooth, startField } from "./liquidField.js?v=polish-feedback-r1";
import { createLiquidBrush } from "./liquidBrush.js?v=polish-feedback-r1";

const DURATION_MS = 450;
const WIN_LEAD_MS = 180;
const referenceTime = (ms) => ms * 500 / DURATION_MS;

// Only an accepted, matching local tap can produce motion. Equal snapshots
// include hints and server acknowledgments, while corrections settle at once.
function matches(before, after, changed = []) {
  return before.length === after.length && before.every((layers, slot) => {
    const flip = changed.includes(slot);
    return layers.length === after[slot].length
      && layers.every((value, i) => after[slot][i] === (flip ? 1 - value : value));
  });
}

export function createLiquidLight(board) {
  const doc = board.ownerDocument;
  const host = doc.defaultView;
  const motion = host.matchMedia("(prefers-reduced-motion: reduce)");
  const brush = createLiquidBrush(doc);
  const fields = new Map();
  const slotWaveState = new Map();
  let current = null, geometry = null, canvas = null, ctx = null;
  let frame = null, revision = 0, flows = [], leadUntil = 0;
  let disposed = false, maxSamples = 64, slowFrames = 0;

  function invalidateLayout() {
    geometry = null;
  }

  function measure() {
    const width = board.getBoundingClientRect().width;
    if (!width) return false;
    const { size, columns, rows, values, columnOffset, rowOffset } = current;
    const layout = { size, columns, rows, stacks: values, columnOffset, rowOffset };
    const cell = width / size;
    const pixels = Math.round(width * Math.min(host.devicePixelRatio || 1, 2));
    if (canvas.width !== pixels || canvas.height !== pixels) {
      canvas.width = canvas.height = pixels;
    }
    ctx.setTransform(pixels / width, 0, 0, pixels / width, 0, 0);
    const points = values.map((stack, slot) => stack.map((_, layer) => {
      const { row, col, x, y, r } = position(slot, layer, layout);
      const cx = cell * (col + 0.5), cy = cell * (row + 0.5);
      return { cx, cy, x: cx + x * (cell - 2), y: cy + y * (cell - 2), r: r * (cell - 2) };
    }));
    geometry = { cell, points };
    return true;
  }

  function release(slot) {
    slotWaveState.delete(slot);
    const tile = current?.tiles?.[slot];
    if (!tile) return;
    tile.removeAttribute("data-wave");
    tile.style.removeProperty("--wave-settle");
    tile.style.removeProperty("--wave-drain");
  }

  function settle() {
    revision++;
    if (frame !== null) host.cancelAnimationFrame(frame);
    frame = null;
    leadUntil = 0;
    for (const field of fields.values()) {
      if (!field.bulb.layer) release(field.bulb.slot);
      recycleField(field);
    }
    slotWaveState.clear();
    fields.clear();
    flows = [];
    if (canvas) {
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      canvas.hidden = true;
    }
  }

  function cancel() {
    settle();
    current = null;
    invalidateLayout();
  }

  function unavailable() {
    // The DOM always holds the actual board, including when a browser cannot
    // allocate a 2D surface or loses it during a transition.
    settle();
    brush.clear();
    canvas?.remove?.();
    canvas = ctx = null;
    invalidateLayout();
  }

  function prepare() {
    if (!canvas) {
      canvas = doc.createElement("canvas");
      canvas.className = "liquid-light";
      canvas.setAttribute("aria-hidden", "true");
      ctx = canvas.getContext("2d");
      if (!ctx) return false;
    }
    if (!geometry && !measure()) return false;
    canvas.hidden = false;
    if (!canvas.parentNode) board.append(canvas);
    return true;
  }

  function paint() {
    const began = host.performance.now();
    const now = referenceTime(began);
    if (!geometry && !measure()) return settle();
    const { points, cell } = geometry;
    // Include expiring tiles in the dirty region to erase their last halos.
    for (const { bulb } of fields.values()) {
      if (bulb.layer) continue;
      const { cx, cy } = points[bulb.slot][0];
      ctx.clearRect(cx - cell, cy - cell, 2 * cell, 2 * cell);
    }
    for (const [key, field] of fields) {
      const { slot, layer } = field.bulb;
      const elapsed = now - field.start;
      if (elapsed >= 500) {
        if (!layer) release(slot);
        fields.delete(key);
        recycleField(field);
        continue;
      }
      if (!layer) {
        const wave = slotWaveState.get(slot);
        const nowLit = current.values[slot].some(Boolean);
        if (nowLit) {
          const level = wave?.wasLit
            ? 1
            : smooth(Math.max(180, (wave?.end ?? 450) - 90), wave?.end ?? 450, elapsed);
          current.tiles[slot].style.setProperty("--wave-settle", level.toFixed(3));
        } else if (wave?.wasLit) {
          const drain = 1 - smooth(wave.begin, wave.end, elapsed);
          current.tiles[slot].style.setProperty("--wave-drain", drain.toFixed(3));
        }
      }
      sampleField(field, elapsed);
      brush.queue(field, points[slot][layer], ctx);
    }
    if (!fields.size) return settle();
    flows = flows.filter(({ start, stop }) => now - start < 395 && (stop == null || now - stop < 60));
    brush.draw(ctx, geometry, flows, now);

    // Lower the cost of future taps on slow devices. In-flight masks keep
    // their resolution so a reversal can reuse the exact current shape.
    slowFrames = host.performance.now() - began > 4 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    if (slowFrames >= 6) {
      maxSamples = Math.max(24, maxSamples - 8);
      slowFrames = 0;
    }
    if (frame !== null) return;
    const active = revision;
    frame = host.requestAnimationFrame(() => {
      if (active !== revision) return;
      frame = null;
      try {
        paint();
      } catch {
        unavailable();
      }
    });
  }

  function transition(before, tap) {
    const accepted = host.performance.now();
    const now = referenceTime(accepted);
    const { values: after, columns, folded, tiles } = current;
    const { clickedIndex, changedIndices } = tap;
    const { bulbs, edges } = routeTap({ before, after, columns, clickedIndex, changedIndices }, folded);
    if (!bulbs.length || (!fields.size && bulbs.every((bulb) => bulb.from === bulb.to))) {
      return fields.size ? undefined : unavailable();
    }
    if (!prepare()) return unavailable();
    for (const flow of flows) {
      if (flow.stop == null && flow.slots.some((slot) => changedIndices.includes(slot))) flow.stop = now;
    }
    flows.push({ links: edges, slots: changedIndices, start: now });
    for (const bulb of bulbs) {
      const { slot, layer } = bulb;
      const key = slot * 4 + layer;
      const previous = fields.get(key);
      const point = geometry.points[slot][layer];
      const n = previous?.n ?? Math.min(maxSamples, Math.max(16, Math.ceil(point.r / 4) * 8));
      const light = previous && now - previous.start < 500 ? sampleField(previous, now - previous.start) : null;
      const field = startField(bulb, n, light);
      field.start = now;
      fields.set(key, field);
      if (previous) recycleField(previous);
      if (!layer) {
        const wasLit = before[slot].some(Boolean);
        const nowLit = after[slot].some(Boolean);
        slotWaveState.set(slot, { wasLit, begin: field.begin, end: field.end });
        tiles[slot].setAttribute("data-wave", "");
        if (wasLit && nowLit) {
          tiles[slot].style.setProperty("--wave-settle", "1");
          tiles[slot].style.removeProperty("--wave-drain");
        } else if (wasLit && !nowLit) {
          tiles[slot].style.setProperty("--wave-drain", "1");
          tiles[slot].style.removeProperty("--wave-settle");
        } else if (nowLit) {
          tiles[slot].style.setProperty("--wave-settle", "0");
          tiles[slot].style.removeProperty("--wave-drain");
        }
      }
    }
    leadUntil = accepted + WIN_LEAD_MS;
    paint();
  }

  function reconcile(next, tap = null) {
    if (disposed) return;
    if (!next?.values.length) return cancel();
    const previous = current;
    if (!previous || previous.tiles !== next.tiles || previous.size !== next.size
      || previous.half !== next.half || previous.columns !== next.columns || previous.rows !== next.rows
      || previous.rowOffset !== next.rowOffset || previous.columnOffset !== next.columnOffset) {
      cancel();
      current = next;
      return;
    }
    current = next;
    if (motion.matches || doc.hidden) return settle();
    if (matches(previous.values, next.values)) return;
    if (!tap?.changedIndices?.includes(tap.clickedIndex)
      || !matches(previous.values, next.values, tap.changedIndices)) return settle();
    try {
      transition(previous.values, tap);
    } catch {
      unavailable();
    }
  }

  function getWinLeadTime() {
    return motion.matches || doc.hidden ? 0 : Math.max(0, leadUntil - host.performance.now());
  }

  const resize = host.ResizeObserver && new host.ResizeObserver(invalidateLayout);
  resize?.observe(board);
  if (!resize) host.addEventListener("resize", invalidateLayout);
  host.addEventListener("pagehide", settle);
  doc.addEventListener("visibilitychange", settle);
  motion.addEventListener?.("change", settle);

  function dispose() {
    disposed = true;
    cancel();
    brush.clear();
    canvas?.remove?.();
    canvas = ctx = null;
    resize?.disconnect();
    if (!resize) host.removeEventListener("resize", invalidateLayout);
    host.removeEventListener("pagehide", settle);
    doc.removeEventListener("visibilitychange", settle);
    motion.removeEventListener?.("change", settle);
  }

  return { reconcile, getWinLeadTime, invalidateLayout, cancel, dispose };
}
