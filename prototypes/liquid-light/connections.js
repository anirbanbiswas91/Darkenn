import { smooth } from "./field.js?v=final-r4";
import { drawDirectionalFlow, drawWaveConnections, edgeWidth, ribbon } from "../../src/liquidEdges.js?v=edges-r1";

export const FOLDED_STYLES = [
  { id: "original", name: "Original", label: "Luminous Wave" },
  { id: "pulse", name: "Outward Pulse", label: "A" },
  { id: "flow", name: "Directional Flow", label: "B" },
  { id: "glow", name: "Shared Edge Glow", label: "C" },
];

const count = (stack) => stack.reduce((sum, bit) => sum + Number(bit), 0);

// A stack is one neighbor even when four different bulbs change underneath it.
export function connections({ clickedIndex: center, columns, before, after, changedIndices }, style) {
  const edges = [];
  if (!before[center] || !changedIndices.includes(center)) return edges;
  for (const slot of new Set(changedIndices)) {
    if (!before[slot] || !after[slot]) continue;
    const dx = slot % columns - center % columns;
    const dy = Math.floor(slot / columns) - Math.floor(center / columns);
    if (Math.abs(dx) + Math.abs(dy) !== 1) continue;
    const balance = count(after[slot]) - count(before[slot]);
    const direction = style === "pulse" ? 1 : style === "glow" ? 0 : Math.sign(balance);
    edges.push({ center, slot, dx, dy, direction });
  }
  return edges;
}

export function drawConnections(view, flow, time) {
  const { ctx, cell, points, connection } = view;
  if (connection === "combined") return drawWaveConnections(ctx, view, flow, time);
  const t = (flow.stop ?? time) - flow.start;
  const fade = flow.stop == null ? 1 : 1 - smooth(flow.stop, flow.stop + 60, time);
  const glow = connection === "glow";
  const strength = fade * smooth(35, 135, t) * (1 - smooth(255, 395, t));
  if (strength <= 0) return;
  for (const { center, dx, dy, direction } of flow.links) {
    const { cx, cy } = points[center][0];
    ctx.save();
    ctx.translate(cx + dx * cell / 2, cy + dy * cell / 2);
    ctx.rotate(Math.atan2(dy, dx) + (glow ? Math.PI / 2 : 0));
    if (glow) {
      // Expand along the common border, stopping short of the corners.
      const span = 0.10 + 0.34 * smooth(35, 215, t);
      ribbon(ctx, cell * span, edgeWidth(cell) * 1.16, 0.5, strength * 0.95);
    } else {
      drawDirectionalFlow(ctx, cell, t, strength, connection === "pulse" ? 1 : direction);
    }
    ctx.restore();
  }
}
