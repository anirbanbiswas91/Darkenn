import {
  SUPABASE_AUTH_CONFIG,
  SUPABASE_BROWSER_MODULE_URL,
  isSupabaseAuthConfigured,
} from "./authConfig.js?v=release-origin-r1";
import { getPuzzleKeyUTC } from "./config.js?v=ranked-daily-r1";
import { createLeaderboardService } from "./leaderboardService.js?v=launch-r3";
import { getDemoLeaderboard } from "./demoLeaderboard.js?v=launch-r3";
import { createRankedDailyService, FULL_LIGHT, HALF_LIGHT, rankedGridSizes, rulesetLabel } from "./rankedDaily.js?v=launch-r3";
import { isValidPuzzleKey } from "./share.js?v=launch-r3";
import { formatTimeMs } from "./timer.js";

const numberFormatter = new Intl.NumberFormat("en-US");
const monthFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  timeZone: "UTC",
});

const statusElement = document.querySelector("#leaderboard-page-status");
const bodyElement = document.querySelector("#leaderboard-page-body");
const emptyElement = document.querySelector("#leaderboard-empty-state");
const backLink = document.querySelector("#leaderboard-back");
const table = document.querySelector("#leaderboard-table");
const subtitle = document.querySelector("#leaderboard-page-subtitle");
const rulesetSelector = document.querySelector("#leaderboard-ruleset");
const sizePicker = document.querySelector("#leaderboard-size-picker");
const sizeButtons = sizePicker.querySelectorAll("[data-rank-size]");
const params = new URLSearchParams(window.location.search);
const linkedDate = isValidPuzzleKey(params.get("date")) ? params.get("date") : null;
const previewOff = params.get("preview") === "off";
let ruleset = params.get("ruleset") === HALF_LIGHT ? HALF_LIGHT : FULL_LIGHT;
const linkedSize = Number(params.get("size"));
let gridSize = rankedGridSizes(ruleset).includes(linkedSize) ? linkedSize : 4;
let resolvedDate = linkedDate;
let availableSizes = null;
let requestVersion = 0;
let publicClient;
let rolloverTimer;

function setStatus(text) {
  if (statusElement) statusElement.textContent = text;
}

function setEmptyState(visible) {
  if (emptyElement) emptyElement.hidden = !visible;
}

function formatDate(value) {
  if (typeof value !== "string" || value.length === 0) return "-";
  const dateValue = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? `${value}T00:00:00Z`
    : value;
  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) return value;
  return `${date.getUTCDate()} ${monthFormatter.format(date)}, ${date.getUTCFullYear()}`;
}

function formatGrid(gridSize) {
  return Number.isInteger(gridSize) ? `${gridSize}\u00d7${gridSize}` : "-";
}

function formatInteger(value) {
  return Number.isInteger(value) ? numberFormatter.format(value) : "-";
}

const identityColumns = [
  ["Rank", "rank-cell", (row) => formatInteger(row.rankPosition)],
  ["Player", "player-cell", (row) => row.nickname ?? "Unknown"],
];
const dailyColumns = [
  ...identityColumns,
  ["Score", "score-cell", (row) => formatInteger(row.score)],
  ["Grid", "grid-cell", (row) => formatGrid(row.gridSize)],
  ["Taps", "moves-cell", (row) => formatInteger(row.moves)],
  ["Par", "moves-cell", (row) => formatInteger(row.par)],
  ["Ranked time", "time-cell", (row) => Number.isInteger(row.timeMs) ? formatTimeMs(row.timeMs) : "-"],
];

function createCell(tag, text, className = "") {
  const cell = document.createElement(tag);
  cell.textContent = text;
  if (className) cell.className = className;
  if (tag === "th") cell.scope = "col";
  return cell;
}

function renderRows(rows) {
  bodyElement.replaceChildren(...rows.map((row) => {
    const tr = document.createElement("tr");
    tr.append(...dailyColumns.map(([, className, read]) => createCell("td", read(row), className)));
    return tr;
  }));
}

async function createPublicClient() {
  if (!isSupabaseAuthConfigured()) return null;

  const { createClient } = await import(SUPABASE_BROWSER_MODULE_URL);
  return createClient(
    SUPABASE_AUTH_CONFIG.url,
    SUPABASE_AUTH_CONFIG.publishableKey,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    },
  );
}

async function loadLeaderboard() {
  const version = ++requestVersion;
  const selectedRuleset = ruleset;
  const size = gridSize;
  setEmptyState(false);

  const demoDate = linkedDate ?? getPuzzleKeyUTC();
  const demoRows = getDemoLeaderboard(window.location, { ruleset: selectedRuleset, date: demoDate, gridSize: size });
  if (demoRows) {
    resolvedDate = demoDate;
    renderFilters();
    renderRows(demoRows);
    setStatus(`Demo data · ${demoRows.length} sample players`);
    return;
  }

  setStatus("Loading rankings.");
  renderRows([]);

  try {
    publicClient ??= createPublicClient();
    const client = await publicClient;
    const service = createLeaderboardService({
      getClient: () => client,
    });
    const ranked = createRankedDailyService({ getClient: () => client });
    const status = await ranked("status", { ruleset: selectedRuleset, date: linkedDate ?? undefined, gridSize: size });
    if (version !== requestVersion) return;
    const date = status.challenge?.date ?? status.date;
    availableSizes = Array.isArray(status.availableSizes) ? status.availableSizes : null;
    resolvedDate = isValidPuzzleKey(date) ? date : linkedDate;
    renderFilters();
    if (!linkedDate) scheduleRollover(status);
    if (status.code === "challenge_unavailable") {
      setStatus(`${rulesetLabel(selectedRuleset)} ${formatGrid(size)} is unavailable for this date.`);
      return;
    }
    if (!status.ok || !resolvedDate) {
      setStatus(status.error || "Today’s Daily rankings are unavailable.");
      return;
    }
    const result = await service.loadRankedLeaderboard({ ruleset: selectedRuleset, date, gridSize: size, limit: 100 });
    if (version !== requestVersion) return;

    if (!result.ok) {
      setStatus(result.error ?? "Global Leaderboard could not load.");
      return;
    }

    renderRows(result.rows);
    setStatus(result.rows.length > 0
      ? `${result.rows.length} ranked ${result.rows.length === 1 ? "result" : "results"}.`
      : "");
    setEmptyState(result.rows.length === 0);
  } catch {
    if (version !== requestVersion) return;
    publicClient = null;
    setStatus("Global Leaderboard could not load. Refresh this page in a moment.");
  }
}

function scheduleRollover(status) {
  window.clearTimeout(rolloverTimer);
  const cutoff = Date.parse(status.challenge?.closesAt ?? status.closesAt);
  const serverNow = Date.parse(status.serverNow);
  if (cutoff > serverNow) rolloverTimer = window.setTimeout(loadLeaderboard, cutoff - serverNow);
}

function renderFilters() {
  rulesetSelector.dataset.selected = ruleset === HALF_LIGHT ? "right" : "left";
  rulesetSelector.querySelectorAll("[data-rank-ruleset]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.rankRuleset === ruleset));
  });
  sizePicker.hidden = false;
  sizeButtons.forEach((button) => {
    const size = Number(button.dataset.rankSize);
    button.hidden = !rankedGridSizes(ruleset).includes(size);
    button.setAttribute("aria-pressed", String(size === gridSize));
    button.disabled = availableSizes !== null && !availableSizes.includes(size);
  });
  table.setAttribute("aria-label", `${rulesetLabel(ruleset)} ${formatGrid(gridSize)} Daily scores`);
  subtitle.textContent = resolvedDate ? `Daily Challenge · ${formatDate(resolvedDate)} UTC` : "Daily Challenge";
  const game = new URLSearchParams({ mode: "daily", ruleset });
  if (resolvedDate) game.set("date", resolvedDate);
  game.set("size", String(gridSize));
  if (previewOff) game.set("preview", "off");
  backLink.href = `index.html?${game}`;
}

function updateSelection() {
  renderFilters();
  const next = new URLSearchParams({ ruleset });
  if (linkedDate) next.set("date", linkedDate);
  next.set("size", String(gridSize));
  if (previewOff) next.set("preview", "off");
  window.history.replaceState(null, "", `?${next}`);
  void loadLeaderboard();
}

function setupView() {
  renderFilters();
  rulesetSelector.addEventListener("click", (event) => {
    const button = event.target.closest("[data-rank-ruleset]");
    if (!button || ruleset === button.dataset.rankRuleset) return;
    ruleset = button.dataset.rankRuleset;
    if (!rankedGridSizes(ruleset).includes(gridSize)) gridSize = 4;
    availableSizes = null;
    updateSelection();
  });
  sizePicker.addEventListener("click", (event) => {
    const button = event.target.closest("[data-rank-size]");
    const size = Number(button?.dataset.rankSize);
    if (!rankedGridSizes(ruleset).includes(size) || button.disabled || size === gridSize) return;
    gridSize = size;
    updateSelection();
  });
  if (!linkedDate) document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void loadLeaderboard();
  });
}

setupView();
void loadLeaderboard();
