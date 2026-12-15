import {
  SUPABASE_AUTH_CONFIG,
  SUPABASE_BROWSER_MODULE_URL,
  isSupabaseAuthConfigured,
} from "./authConfig.js?v=release-origin-r1";
import { createLeaderboardService } from "./leaderboardService.js?v=global-score-r1";
import { getDemoLeaderboard } from "./demoLeaderboard.js?v=global-score-r1";
import { FULL_LIGHT, HALF_LIGHT, rankedGridSizes, rulesetLabel } from "./rankedDaily.js?v=launch-r3";
import { isValidPuzzleKey } from "./share.js?v=polish-r2";
import { formatTimeMs } from "./timer.js?v=polish-r2";

const numberFormatter = new Intl.NumberFormat("en-US");

const statusElement = document.querySelector("#leaderboard-page-status");
const bodyElement = document.querySelector("#leaderboard-page-body");
const emptyElement = document.querySelector("#leaderboard-empty-state");
const backLink = document.querySelector("#leaderboard-back");
const table = document.querySelector("#leaderboard-table");
const subtitle = document.querySelector("#leaderboard-page-subtitle");
const rulesetSelector = document.querySelector("#leaderboard-ruleset");
const params = new URLSearchParams(window.location.search);
const linkedDate = isValidPuzzleKey(params.get("date")) ? params.get("date") : null;
const linkedSize = Number(params.get("size"));
const previewOff = params.get("preview") === "off";
let ruleset = params.get("ruleset") === HALF_LIGHT ? HALF_LIGHT : FULL_LIGHT;
let requestVersion = 0;
let publicClient;

function setStatus(text) {
  if (statusElement) statusElement.textContent = text;
}

function setEmptyState(visible) {
  if (emptyElement) emptyElement.hidden = !visible;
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
  setEmptyState(false);

  const demoRows = getDemoLeaderboard(window.location, { ruleset: selectedRuleset });
  if (demoRows) {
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
    const result = await service.loadRankedLeaderboard({ ruleset: selectedRuleset, limit: 100 });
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

function renderFilters() {
  rulesetSelector.dataset.selected = ruleset === HALF_LIGHT ? "right" : "left";
  rulesetSelector.querySelectorAll("[data-rank-ruleset]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.rankRuleset === ruleset));
  });
  table.setAttribute("aria-label", `${rulesetLabel(ruleset)} Daily scores`);
  subtitle.textContent = "Daily Challenge";
  const game = new URLSearchParams({ mode: "daily", ruleset });
  if (linkedDate) game.set("date", linkedDate);
  if (rankedGridSizes(ruleset).includes(linkedSize)) game.set("size", String(linkedSize));
  if (previewOff) game.set("preview", "off");
  backLink.href = `index.html?${game}`;
}

function updateSelection() {
  renderFilters();
  const next = new URLSearchParams({ ruleset });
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
    updateSelection();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void loadLeaderboard();
  });
}

setupView();
void loadLeaderboard();
