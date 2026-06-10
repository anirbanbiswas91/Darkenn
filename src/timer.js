// DOM-free timer controller for Darkenn puzzle sessions.

export function createTimer() {
  let startMs = null;
  let frozenMs = 0;
  let intervalId = null;
  let running = false;

  function stopTimer() {
    if (!running) return;

    frozenMs = performance.now() - startMs;
    clearInterval(intervalId);
    intervalId = null;
    running = false;
  }

  return {
    start(onTick) {
      if (running) return;

      startMs = performance.now();
      running = true;
      intervalId = setInterval(() => {
        onTick?.();
      }, 1000);
    },

    stop() {
      stopTimer();
    },

    reset() {
      stopTimer();
      startMs = null;
      frozenMs = 0;
    },

    getMs() {
      if (running) return performance.now() - startMs;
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
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function formatTimeMs(ms) {
  return `${(ms / 1000).toFixed(2)}s`;
}
