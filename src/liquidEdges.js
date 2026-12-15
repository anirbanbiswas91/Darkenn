import { smooth } from "./liquidField.js?v=polish-feedback-r1";

// A soft skirt and a narrow moving highlight form a single continuous mark.
export function ribbon(ctx, length, width, peak, strength) {
  const gradient = ctx.createLinearGradient(-length, 0, length, 0);
  gradient.addColorStop(0, "rgba(255,185,80,0)");
  gradient.addColorStop(peak * 0.67, "rgba(255,188,82,0.8)");
  gradient.addColorStop(peak, "#fffbe0");
  gradient.addColorStop(peak + (1 - peak) * 0.33, "rgba(255,188,82,0.8)");
  gradient.addColorStop(1, "rgba(255,185,80,0)");
  ctx.strokeStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(-length, 0);
  ctx.lineTo(length, 0);
  for (const [scale, opacity] of [[4.5, 0.11], [2.3, 0.26], [1, 1]]) {
    ctx.globalAlpha = strength * opacity;
    ctx.lineWidth = width * scale;
    ctx.stroke();
  }
}

export const edgeWidth = (cell) => Math.min(3.5, Math.max(1.45, cell * 0.053));

// The local x axis runs from the tapped stack toward its neighbor, with the
// shared edge at zero. Keep the glow centered when the highlight travels.
export function drawDirectionalFlow(ctx, cell, t, strength, direction) {
  const width = edgeWidth(cell);
  if (!direction) {
    const shimmer = 0.74 + 0.18 * Math.cos((t - 135) * Math.PI / 70);
    ribbon(ctx, cell * 0.23, width, 0.5, strength * shimmer);
    return;
  }
  const travel = direction * (smooth(60, 325, t) - 0.5);
  ctx.save();
  ctx.translate(cell * 0.23 * travel, 0);
  ribbon(ctx, cell * 0.34, width, 0.5 + 0.73 * travel, strength);
  ctx.restore();
}

function drawSharedEdge(ctx, cell, t, strength) {
  const spread = smooth(122, 218, t);
  if (!spread) return;
  ctx.rotate(Math.PI / 2);
  const span = 0.10 + 0.29 * smooth(122, 266, t);
  // Widen the glow at contact so the two highlights blend into one pool.
  const band = 1.22 + 1.3 * (1 - smooth(180, 275, t));
  const intensity = 0.57 + 0.23 * smooth(180, 298, t);
  ribbon(ctx, cell * span, edgeWidth(cell) * band, 0.5, strength * spread * intensity);
}

// Every layout uses the same cell-relative mark above the bulbs. Freeze a
// superseded connector at its current position while it fades out.
export function drawWaveConnections(ctx, { cell, points }, { start, stop, links }, now) {
  const t = (stop ?? now) - start;
  const fade = stop == null ? 1 : 1 - smooth(stop, stop + 60, now);
  const strength = fade * smooth(35, 135, t) * (1 - smooth(255, 395, t));
  if (strength <= 0) return;
  for (const { center, dx, dy, direction } of links) {
    const { cx, cy } = points[center][0];
    ctx.save();
    ctx.translate(cx + dx * cell / 2, cy + dy * cell / 2);
    ctx.rotate(Math.atan2(dy, dx));
    drawDirectionalFlow(ctx, cell, t, strength, direction);
    drawSharedEdge(ctx, cell, t, strength);
    ctx.restore();
  }
}
