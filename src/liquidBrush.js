import { smooth } from "./liquidField.js?v=polish-feedback-r1";
import { drawWaveConnections } from "./liquidEdges.js?v=polish-feedback-r1";

const stops = [
  [0.06, 255, 255, 255], [0.14, 255, 246, 207], [0.34, 255, 224, 159],
  [0.64, 244, 186, 98], [0.90, 196, 122, 36], [1, 154, 90, 22],
];

// One small reusable texture per sample size. Only alpha and the thin moving
// rim change. Canvas never needs to read the board's pixels back.
function texture(document, material, n) {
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
    // Match the board's 8% stronger glass relief during the handoff to CSS.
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

function drawBatch(ctx, n, brush) {
  const count = brush.points.length;
  if (!count) return;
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

function queueBulb(document, material, field, point, ctx = null) {
  const { light, accent, n } = field;
  const brush = texture(document, material, n);
  if (brush.points.length >= 64) {
    if (ctx) drawBatch(ctx, n, brush);
    else return;
  }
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

function drawBulbs(ctx, material) {
  for (const [n, brush] of material) drawBatch(ctx, n, brush);
}

export function createLiquidBrush(document) {
  const material = new Map();
  return {
    queue: (field, point, ctx = null) => queueBulb(document, material, field, point, ctx),
    draw(ctx, geometry, flows, now) {
      drawBulbs(ctx, material);
      for (const flow of flows) drawWaveConnections(ctx, geometry, flow, now);
    },
    clear: () => material.clear(),
  };
}
