// Darkenn sound module — centralises all audio logic.
// All paths, volumes, and the localStorage key live here; no audio code elsewhere.

const SOUND_KEY = "darkenn:sound:v1";
const TILE_POOL_SIZE = 4;

const SOUNDS = {
  tile:   { src: "/assets/theme-zen/audio/darkenn-tile-toggle.mp3",               volume: 0.20 },
  solved: { src: "/assets/theme-zen/audio/darkenn-puzzle-solved-dark-wave-calm.mp3", volume: 0.32 },
  start:  { src: "/assets/theme-zen/audio/darkenn-start-calm-cave-wind-v2.mp3",   volume: 0.28 },
};

// Lazily-warmed elements + pre-allocated circular pool for rapid tile/fold taps.
const _base = {};
const _tilePool = [];
let _tilePoolCursor = 0;
let _soundEnabled = readStoredPreference();

function readStoredPreference() {
  try {
    return globalThis.localStorage?.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

function createAudio(src, volume) {
  if (typeof Audio !== "function") return null;
  const audio = new Audio(src);
  audio.volume = volume;
  audio.preload = "auto";
  return audio;
}

function _getBase(name) {
  if (!_base[name]) {
    const cfg = SOUNDS[name];
    if (!cfg) return null;
    const audio = createAudio(cfg.src, cfg.volume);
    if (!audio) return null;
    _base[name] = audio;
  }
  return _base[name];
}

function _nextTileAudio(volume) {
  if (_tilePool.length < TILE_POOL_SIZE) {
    const created = createAudio(SOUNDS.tile.src, volume);
    if (!created) return null;
    _tilePool.push(created);
    return created;
  }
  const pooled = _tilePool[_tilePoolCursor];
  _tilePoolCursor = (_tilePoolCursor + 1) % _tilePool.length;
  pooled.volume = volume;
  pooled.currentTime = 0;
  return pooled;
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
  try {
    if (name === "tile" || name === "fold") {
      const audio = _nextTileAudio(name === "fold" ? 0.085 : SOUNDS.tile.volume);
      audio?.play().catch(() => {});
      return;
    }
    const cfg = SOUNDS[name];
    if (!cfg) return;
    const audio = _getBase(name);
    if (!audio) return;
    audio.currentTime = 0;
    audio.play().catch(() => {});
  } catch {
    /* fail silently — never crash the game */
  }
}

// ── Preload ──────────────────────────────────────────────────────────────────

// Call once on capture-phase user interaction to warm up every element and pool slot.
export function initSounds() {
  Object.keys(SOUNDS).forEach((name) => _getBase(name));
  while (_tilePool.length < TILE_POOL_SIZE) {
    const slot = createAudio(SOUNDS.tile.src, SOUNDS.tile.volume);
    if (!slot) break;
    _tilePool.push(slot);
  }
}
