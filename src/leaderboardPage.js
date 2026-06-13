import {
  SUPABASE_AUTH_CONFIG,
  SUPABASE_BROWSER_MODULE_URL,
  isSupabaseAuthConfigured,
} from "./authConfig.js";
import { createLeaderboardService } from "./leaderboardService.js?v=daily-v2-r1";
import { formatTimeMs } from "./timer.js";

const numberFormatter = new Intl.NumberFormat("en-US");
const monthFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  timeZone: "UTC",
});

const statusElement = document.querySelector("#leaderboard-page-status");
const bodyElement = document.querySelector("#leaderboard-page-body");
const emptyElement = document.querySelector("#leaderboard-empty-state");
const backLinks = document.querySelectorAll(".leaderboard-back-link");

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

function formatDifficulty(difficulty) {
  if (typeof difficulty !== "string" || difficulty.length === 0) return "-";
  return `${difficulty.slice(0, 1).toUpperCase()}${difficulty.slice(1)}`;
}

function formatInteger(value) {
  return Number.isInteger(value) ? numberFormatter.format(value) : "-";
}

function createCell(text, className = "") {
  const cell = document.createElement("td");
  cell.textContent = text;
  if (className) cell.className = className;
  return cell;
}

function createRow(row) {
  const tr = document.createElement("tr");

  tr.append(
    createCell(row.rankPosition == null ? "-" : String(row.rankPosition), "rank-cell"),
    createCell(row.nickname ?? "Unknown", "player-cell"),
    createCell(formatDate(row.puzzleKey), "date-cell"),
    createCell(formatGrid(row.gridSize), "grid-cell"),
    createCell(formatDifficulty(row.difficulty), "difficulty-cell"),
    createCell(formatInteger(row.moves), "moves-cell"),
    createCell(Number.isInteger(row.timeMs) ? formatTimeMs(row.timeMs) : "-", "time-cell"),
    createCell(formatInteger(row.score), "score-cell"),
  );

  return tr;
}

function renderRows(rows) {
  bodyElement?.replaceChildren();
  rows.forEach((row) => {
    bodyElement?.appendChild(createRow(row));
  });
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
  setStatus("Loading rankings.");
  setEmptyState(false);

  try {
    const client = await createPublicClient();
    const service = createLeaderboardService({
      getClient: () => client,
    });
    const result = await service.loadGlobalLeaderboard({ limit: 100 });

    if (!result.ok) {
      renderRows([]);
      setStatus(result.error ?? "Global Leaderboard could not load.");
      return;
    }

    renderRows(result.rows);
    setStatus(result.rows.length > 0
      ? `${result.rows.length} official ${result.rows.length === 1 ? "score" : "scores"}.`
      : "");
    setEmptyState(result.rows.length === 0);
  } catch {
    renderRows([]);
    setStatus("Global Leaderboard could not load. Refresh this page in a moment.");
  }
}

function wireBackButtons() {
  backLinks.forEach((link) => {
    link.addEventListener("click", (event) => {
      if (window.history.length <= 1) return;
      event.preventDefault();
      window.history.back();
    });
  });
}

wireBackButtons();
void loadLeaderboard();
