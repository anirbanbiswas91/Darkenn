// DOM-free timer controller for Darkenn puzzle sessions.

export function createTimer(options = {}) {
  const now = options.now ?? (() => performance.now());
  const scheduleInterval = options.setIntervalFn ?? setInterval;
  const cancelInterval = options.clearIntervalFn ?? clearInterval;
  const tickIntervalMs = options.tickIntervalMs ?? 1000;
  let startMs = null;
  let frozenMs = 0;
  let intervalId = null;
  let running = false;

  function stopTimer() {
    if (!running) return frozenMs;

    frozenMs = Math.max(0, now() - startMs);
    cancelInterval(intervalId);
    intervalId = null;
    running = false;
    return frozenMs;
  }

  return {
    start(onTick, elapsedMs = 0) {
      if (running) return false;

      startMs = now() - elapsedMs;
      frozenMs = elapsedMs;
      running = true;
      intervalId = scheduleInterval(() => {
        onTick?.();
      }, tickIntervalMs);
      return true;
    },

    stop() {
      return stopTimer();
    },

    reset() {
      stopTimer();
      startMs = null;
      frozenMs = 0;
      return frozenMs;
    },

    restore(elapsedMs) {
      stopTimer();
      frozenMs = elapsedMs;
    },

    getMs() {
      if (running) return Math.max(0, now() - startMs);
      return frozenMs;
    },

    getSeconds() {
      return Math.floor(this.getMs() / 1000);
    },

    isRunning() {
      return running;
    },
  };
}

export function formatTime(totalSeconds) {
  const clamped = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function formatTimeMs(ms) {
  const clamped = Number.isFinite(ms) ? Math.max(0, ms) : 0;
  return `${(clamped / 1000).toFixed(2)}s`;
}
