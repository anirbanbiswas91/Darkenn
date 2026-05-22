// DOM-free timer controller for Darkenn puzzle sessions.

export function createTimer() {
  let seconds = 0;
  let intervalId = null;
  let running = false;

  function stopTimer() {
    if (!running) return;

    clearInterval(intervalId);
    intervalId = null;
    running = false;
  }

  return {
    start(onTick) {
      if (running) return;

      running = true;
      intervalId = setInterval(() => {
        seconds += 1;
        onTick?.();
      }, 1000);
    },

    stop() {
      stopTimer();
    },

    reset() {
      stopTimer();
      seconds = 0;
    },

    getSeconds() {
      return seconds;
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
