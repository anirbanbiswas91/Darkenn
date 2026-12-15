import { formatTimeMs } from "./timer.js?v=polish-feedback-r1";
import { HALF_LIGHT, rankedGridSizes, isRankedRuleset, rulesetLabel } from "./rankedDaily.js?v=polish-feedback-r1";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function createUrl(origin, pathname) {
  return new URL(pathname, origin);
}

export function isValidPuzzleKey(value) {
  if (!DATE_PATTERN.test(String(value))) return false;
  const [year, month, day] = String(value).split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function buildCampaignSharePayload({ origin, pathname, ruleset, stage, moves }) {
  const url = createUrl(origin, pathname);
  if (ruleset === HALF_LIGHT) url.searchParams.set("mode", "fold");
  url.searchParams.set("stage", stage.id);
  const title = `Darkenn · ${rulesetLabel(ruleset)}`;
  const text = `I cleared a ${stage.size}×${stage.size} ${rulesetLabel(ruleset)} puzzle in ${moves} ${moves === 1 ? "move" : "moves"}.`;
  return { title, text, url: url.toString(), clipboardText: `${text}\n${url.toString()}` };
}

export function buildRankedDailySharePayload({ origin, pathname, challenge, result, practiceResult = null }) {
  const url = createUrl(origin, pathname);
  url.searchParams.set("mode", "daily");
  url.searchParams.set("ruleset", challenge.ruleset);
  url.searchParams.set("date", challenge.date);
  const hasSize = rankedGridSizes(challenge.ruleset).includes(challenge.size);
  if (hasSize) url.searchParams.set("size", String(challenge.size));
  const sizeLabel = hasSize ? ` ${challenge.size}×${challenge.size}` : "";
  const title = `Darkenn Daily · ${rulesetLabel(challenge.ruleset)}${sizeLabel}`;
  const text = result
    ? `${title} ${challenge.date}\n${result.moves} taps · Par ${result.par} · ${formatTimeMs(result.elapsedMs)} · Score ${result.score}`
    : practiceResult
      ? `${title} ${challenge.date} (Practice)\n${practiceResult.moves} ${practiceResult.moves === 1 ? "tap" : "taps"} · ${formatTimeMs(practiceResult.elapsedMs)}`
      : `${title} ${challenge.date}`;
  return { title, text, url: url.toString(), clipboardText: `${text}\n${url.toString()}` };
}

export function parseRankedDailyLink(params) {
  if (params.get("mode") !== "daily") return null;
  const ruleset = params.get("ruleset");
  const date = params.get("date");
  if (!isRankedRuleset(ruleset) || (date !== null && !isValidPuzzleKey(date))) return null;
  const size = params.get("size");
  const gridSize = /^\d$/.test(size ?? "") ? Number(size) : null;
  return rankedGridSizes(ruleset).includes(gridSize)
    ? { ruleset, date, gridSize }
    : { ruleset, date };
}
