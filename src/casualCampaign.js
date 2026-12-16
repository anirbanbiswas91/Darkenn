export const CAMPAIGN_STAGE_COUNT = 60;
export const CAMPAIGN_SIZE_MILESTONE = 12;
export const CAMPAIGN_PAGE_SIZE = 12;

const PRELAUNCH_KEYS = new Set([
  "darkenn_best_moves", "darkenn_best_times", "darkenn_total_solved",
  "darkenn:fold-progress:v1", "darkenn:fold-best-times:v1",
]);

function storageKey(style) {
  return `darkenn:campaign:${style}:v1`;
}

function localStorageIfAvailable() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export function discardPrelaunchProgress(storage = localStorageIfAvailable()) {
  if (!storage) return;
  try {
    const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
    for (const key of keys) {
      if (PRELAUNCH_KEYS.has(key) || /^darkenn:daily:v[12]:/.test(key ?? "")) storage.removeItem(key);
    }
  } catch {
    // The new namespaces are independent even when the browser blocks storage access.
  }
}

export function getCampaignSizeStatus(stages, progress, size) {
  const first = stages.findIndex((stage) => stage.size === size);
  if (first === -1) return null;

  let end = first;
  let cleared = 0;
  while (stages[end]?.size === size) {
    if (Object.hasOwn(progress, stages[end].id)) cleared++;
    end++;
  }

  const previousSize = stages[first - 1]?.size ?? null;
  const previous = previousSize === null ? null : getCampaignSizeStatus(stages, progress, previousSize);
  const remaining = previous ? Math.max(0, CAMPAIGN_SIZE_MILESTONE - previous.cleared) : 0;
  return { first, end, cleared, previousSize, remaining, unlocked: remaining === 0 && (previous?.unlocked ?? true) };
}

export function canSelectCampaignStage(stages, progress, index, previewAll = false) {
  if (!Number.isInteger(index) || !stages[index]) return false;
  if (previewAll) return true;

  const status = getCampaignSizeStatus(stages, progress, stages[index].size);
  if (!status.unlocked) return false;
  return index === status.first || Object.hasOwn(progress, stages[index - 1].id);
}

export function getCampaignResumeIndex(stages, save, previewAll = false) {
  const active = stages.findIndex(({ id }) => id === save.activeId);
  if (canSelectCampaignStage(stages, save.progress, active, previewAll)) return active;
  const next = stages.findIndex(({ id }, index) =>
    !Object.hasOwn(save.progress, id) && canSelectCampaignStage(stages, save.progress, index));
  return next === -1 ? stages.length - 1 : next;
}

export function getCampaignUnlock(stages, after, before, index) {
  const size = stages[index].size;
  const status = getCampaignSizeStatus(stages, after, size);
  const previous = getCampaignSizeStatus(stages, before, size);
  const nextSize = stages[status.end]?.size;
  if (previous.cleared < CAMPAIGN_SIZE_MILESTONE && status.cleared === CAMPAIGN_SIZE_MILESTONE && nextSize) {
    return `${nextSize}×${nextSize} unlocked.`;
  }
  if (status.cleared === CAMPAIGN_STAGE_COUNT && previous.cleared < CAMPAIGN_STAGE_COUNT) {
    const allComplete = Object.keys(after).length === stages.length;
    return allComplete ? `All ${stages.length} stages complete.` : `${size}×${size} complete.`;
  }
  return "";
}

export function recordCampaignClear(
  stages,
  save,
  index,
  { moves, timeMs, usedHint = false, previewAll = false, allowAnyStage = false },
) {
  const stageAllowed = allowAnyStage
    ? Number.isInteger(index) && index >= 0 && index < stages.length
    : canSelectCampaignStage(stages, save.progress, index);
  if (previewAll || !stageAllowed || !Number.isSafeInteger(moves) || moves < 1) {
    return save;
  }

  const { id } = stages[index];
  const progress = { ...save.progress, [id]: Math.min(moves, save.progress[id] ?? moves) };
  const roundedTimeMs = Number.isFinite(timeMs) ? Math.round(timeMs) : NaN;
  const validTime = !usedHint && Number.isSafeInteger(roundedTimeMs) && roundedTimeMs >= 0;
  const bestTimes = validTime
    ? { ...save.bestTimes, [id]: Math.min(roundedTimeMs, save.bestTimes[id] ?? roundedTimeMs) }
    : save.bestTimes;
  return { activeId: id, progress, bestTimes };
}

function parseSave(stages, value) {
  const progress = {};
  const bestTimes = {};
  for (const { id } of stages) {
    const moves = value?.progress?.[id];
    if (!Number.isSafeInteger(moves) || moves < 1) continue;
    progress[id] = moves;

    const time = value.bestTimes?.[id];
    if (Number.isSafeInteger(time) && time >= 0) bestTimes[id] = time;
  }
  const activeId = stages.some(({ id }) => id === value?.activeId) ? value.activeId : null;
  return { activeId, progress, bestTimes };
}

export function loadCampaignSave(style, stages, storage = localStorageIfAvailable()) {
  try {
    return parseSave(stages, JSON.parse(storage?.getItem(storageKey(style)) ?? "null"));
  } catch {
    return parseSave(stages, null);
  }
}

function mergeBests(target, values) {
  for (const [id, value] of Object.entries(values)) target[id] = Math.min(target[id] ?? value, value);
}

export function saveCampaign(style, stages, value, storage = localStorageIfAvailable()) {
  const previous = loadCampaignSave(style, stages, storage);
  const current = parseSave(stages, value);
  mergeBests(previous.progress, current.progress);
  mergeBests(previous.bestTimes, current.bestTimes);
  previous.activeId = current.activeId ?? previous.activeId;
  try {
    storage?.setItem(storageKey(style), JSON.stringify(previous));
  } catch {
    // Keep the merged state when storage is unavailable.
  }
  return previous;
}
