const DEFAULT_COLORS = ["#ffd27a", "#e8b95d", "#fff5c7", "#c69bff"];
const DEFAULT_DURATION_MS = 3200;
const DEFAULT_MAX_PARTICLES = 90;

// Visual-only celebration layer. This module does not know about game state.

export function shouldReduceMotion() {
  const mediaQuery = globalThis.window?.matchMedia ?? globalThis.matchMedia;

  if (typeof mediaQuery !== "function") return false;

  try {
    return mediaQuery.call(globalThis.window ?? globalThis, "(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export function createConfettiController(options = {}) {
  const canvas = options.canvas ?? getDefaultCanvas();
  const durationMs = options.durationMs ?? DEFAULT_DURATION_MS;
  const maxParticles = options.maxParticles ?? DEFAULT_MAX_PARTICLES;
  const colors = options.colors ?? DEFAULT_COLORS;
  let context = null;
  let frameId = null;
  let particles = [];
  let running = false;
  let startTime = 0;
  let lastFrameTime = 0;

  function start() {
    if (running || shouldReduceMotion()) return;
    if (!canvas || !hasAnimationFrame()) return;

    context = canvas.getContext?.("2d") ?? null;
    if (!context) return;

    running = true;
    startTime = getNow();
    lastFrameTime = startTime;
    resizeCanvas(canvas);
    particles = createParticles(canvas.width, canvas.height, maxParticles, colors);
    canvas.classList?.add("is-active");
    frameId = requestAnimationFrame(drawFrame);
  }

  function stop() {
    if (frameId !== null && hasCancelAnimationFrame()) {
      cancelAnimationFrame(frameId);
    }

    frameId = null;
    running = false;
    particles = [];

    if (context && canvas) {
      context.clearRect(0, 0, canvas.width, canvas.height);
    }

    canvas?.classList?.remove("is-active");
  }

  function reset() {
    stop();
  }

  function isRunning() {
    return running;
  }

  function drawFrame(timestamp) {
    if (!running || !context) return;

    const elapsed = timestamp - startTime;
    if (elapsed >= durationMs) {
      stop();
      return;
    }

    const delta = Math.min(2, Math.max(0.5, (timestamp - lastFrameTime) / 16.67));
    const fade = getFadeAmount(elapsed, durationMs);
    lastFrameTime = timestamp;
    context.clearRect(0, 0, canvas.width, canvas.height);

    particles.forEach((particle) => {
      updateParticle(particle, delta, canvas.width, canvas.height);
      drawParticle(context, particle, fade);
    });

    frameId = requestAnimationFrame(drawFrame);
  }

  return {
    start,
    stop,
    reset,
    isRunning,
  };
}

function getDefaultCanvas() {
  return globalThis.document?.querySelector?.("#confettiCanvas") ?? null;
}

function hasAnimationFrame() {
  return typeof globalThis.requestAnimationFrame === "function";
}

function hasCancelAnimationFrame() {
  return typeof globalThis.cancelAnimationFrame === "function";
}

function getNow() {
  return globalThis.performance?.now?.() ?? Date.now();
}

function resizeCanvas(canvas) {
  const pixelRatio = Math.min(globalThis.devicePixelRatio || 1, 2);
  const width = Math.max(1, globalThis.innerWidth || canvas.clientWidth || 1);
  const height = Math.max(1, globalThis.innerHeight || canvas.clientHeight || 1);

  canvas.width = Math.floor(width * pixelRatio);
  canvas.height = Math.floor(height * pixelRatio);
}

function createParticles(width, height, maxParticles, colors) {
  return Array.from({ length: maxParticles }, () => ({
    x: randomRange(0, width),
    y: randomRange(-height * 0.35, -12),
    width: randomRange(5, 10),
    height: randomRange(8, 16),
    velocityX: randomRange(-1.2, 1.2),
    velocityY: randomRange(2.4, 5.8),
    rotation: randomRange(0, Math.PI * 2),
    spin: randomRange(-0.18, 0.18),
    color: colors[Math.floor(Math.random() * colors.length)],
  }));
}

function updateParticle(particle, delta, width, height) {
  particle.x += particle.velocityX * delta;
  particle.y += particle.velocityY * delta;
  particle.rotation += particle.spin * delta;

  if (particle.y > height + 20) {
    particle.y = -20;
    particle.x = randomRange(0, width);
  }
}

function drawParticle(context, particle, fade) {
  context.save();
  context.globalAlpha = fade;
  context.translate(particle.x, particle.y);
  context.rotate(particle.rotation);
  context.fillStyle = particle.color;
  context.fillRect(
    -particle.width / 2,
    -particle.height / 2,
    particle.width,
    particle.height,
  );
  context.restore();
}

function getFadeAmount(elapsed, durationMs) {
  const remaining = durationMs - elapsed;

  if (remaining > 800) return 0.9;

  return Math.max(0, remaining / 800) * 0.9;
}

function randomRange(min, max) {
  return min + Math.random() * (max - min);
}
