// Darkenn sound module — centralises all audio logic.
// All paths, volumes, and the localStorage key live here; no audio code elsewhere.

const SOUND_KEY = "darkenn:sound:v1";

const SOUNDS = {
  tile:   { src: "/assets/theme-zen/audio/darkenn-tile-toggle.mp3",               volume: 0.20 },
  solved: { src: "/assets/theme-zen/audio/darkenn-puzzle-solved-dark-wave-calm.mp3", volume: 0.32 },
  start:  { src: "/assets/theme-zen/audio/darkenn-start-calm-cave-wind-v2.mp3",   volume: 0.28 },
};

// Lazily-created base HTMLAudioElement for each sound.
// Created on first call to _getBase() — i.e. after the first user gesture.
const _base = {};
let _soundEnabled = readStoredPreference();

function readStoredPreference() {
  try {
    return globalThis.localStorage?.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

function _getBase(name) {
  if (!_base[name]) {
    const cfg = SOUNDS[name];
    if (!cfg) return null;
    const a = new Audio(cfg.src);
    a.volume = cfg.volume;
    a.preload = "auto";
    _base[name] = a;
  }
  return _base[name];
}

// ── Preference ──────────────────────────────────────────────────────────────

export function isSoundEnabled() {
  // Default ON: treat missing or unavailable storage as enabled.
  try {
    if (globalThis.localStorage) {
      _soundEnabled = globalThis.localStorage.getItem(SOUND_KEY) !== "off";
    }
  } catch {
    // Keep in-memory preference when browser storage is blocked.
  }
  return _soundEnabled;
}

export function setSoundEnabled(enabled) {
  _soundEnabled = Boolean(enabled);
  try {
    globalThis.localStorage?.setItem(SOUND_KEY, _soundEnabled ? "on" : "off");
  } catch {
    // Keep in-memory preference when browser storage is blocked.
  }
}

export function toggleSound() {
  setSoundEnabled(!isSoundEnabled());
  return isSoundEnabled();
}

// ── Playback ─────────────────────────────────────────────────────────────────

export function playSound(name) {
  if (!isSoundEnabled()) return;
  const cfg = SOUNDS[name];
  if (!cfg) return;
  try {
    if (name === "tile") {
      // Clone the base element so rapid taps replay without waiting for the
      // previous instance to finish. The clone is GC'd after it ends.
      const clone = _getBase("tile")?.cloneNode();
      if (!clone) return;
      clone.volume = cfg.volume;
      clone.play().catch(() => {});
    } else {
      const audio = _getBase(name);
      if (!audio) return;
      audio.currentTime = 0;
      audio.play().catch(() => {});
    }
  } catch {
    /* fail silently — never crash the game */
  }
}

// ── Preload ──────────────────────────────────────────────────────────────────

// Call once after any user gesture (click/tap) to warm up all audio elements.
// Browsers unlock the audio context on first interaction; preloading here
// avoids a perceptible delay on the very first sound.
export function initSounds() {
  Object.keys(SOUNDS).forEach(name => _getBase(name));
}
