import { SCENARIOS, createExample, stressSlot, tapExample } from "./examples.js?v=fold-unlock-r1";
import { VARIANTS } from "./field.js?v=final-r4";
import { View } from "./renderer.js?v=edges-r1";
import { FOLDED_STYLES } from "./connections.js?v=edges-r1";

const $ = (id) => document.getElementById(id);
const phone = matchMedia("(max-width: 760px)");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const query = new URLSearchParams(location.search);
const folded = query.get("study") === "folded";
const finalDemo = query.get("study") === "final";
const styles = finalDemo ? [{ id: "combined", name: "Luminous Wave" }] : folded ? FOLDED_STYLES : VARIANTS;
const scenarios = folded || finalDemo ? [{ id: "corner", label: "Corner" }, ...SCENARIOS] : SCENARIOS;
const columns = finalDemo ? [0] : folded ? [0, 1, 3] : [0, 1, 2];
const wave = VARIANTS.findIndex((v) => v.name === "Luminous Wave");
const durations = [350, 400, 450, 500, 550, 600];
let duration = finalDemo ? 450 : 500, speed = 1, variant = folded ? 1 : 0;
let scenario = scenarios.find(({ id }) => id === query.get("scenario"))?.id ?? scenarios[0].id;
let initial, model, last, views = [], stills = [];
let time = 0, started = 0, wall = 0, playing = false, frame;
let run, previousFrame, stats;
let zoom = finalDemo && query.get("zoom") !== "0";
let shared = null;

if (finalDemo) {
  document.body.classList.add("candidate");
  document.title = "Luminous Wave · Darkenn";
  document.querySelector("h1").textContent = "Luminous Wave";
  $("otherStudy").textContent = "Compare styles";
  $("layout").value = "both";
  $("zoom").setAttribute("aria-pressed", String(zoom));
  $("boards").setAttribute("aria-label", "Luminous Wave preview");
  const setup = document.querySelector(".setup");
  setup.prepend(setup.querySelector(".selectors"));
  document.querySelector(".panel").prepend(setup);
} else {
  const link = document.createElement("a");
  link.href = "?study=final";
  link.textContent = "Final demo";
  document.querySelector("footer").append(" · ", link);
}

if (folded) {
  document.body.classList.add("folded");
  document.title = "Folded Light · Darkenn";
  document.querySelector("h1").textContent = "Folded Light";
  $("otherStudy").textContent = "Liquid Light";
  $("otherStudy").href = "./";
  $("layout").replaceChildren(new Option("Left fold", "vertical"), new Option("Top fold", "horizontal"),
    new Option("Double fold", "both"));
  $("layout").value = "both";
  const pair = query.get("pair");
  if (pair === "ab") columns[2] = 2;
  if (pair === "bc") columns[1] = 2;
  variant = columns[1];
}

function buttons(id, choices, select) {
  for (const [value, label] of choices) {
    const button = document.createElement("button");
    button.textContent = label;
    button.dataset.value = value;
    button.onclick = () => select(value);
    $(id).append(button);
  }
}
function select(id, value) {
  for (const button of $(id).children) button.setAttribute("aria-pressed", String(button.dataset.value === String(value)));
}

function grid(parent, name) {
  const frame = document.createElement("div");
  frame.className = "board-frame";
  const board = document.createElement("div");
  board.className = "board-grid";
  if (name) {
    board.setAttribute("role", "group");
    board.setAttribute("aria-label", name);
  } else {
    board.setAttribute("aria-hidden", "true");
  }
  frame.append(board);
  parent.append(frame);
  return board;
}

function resetStats() {
  stats = { work: styles.map(() => []), total: [], gaps: [] };
  previousFrame = null;
  $("results").textContent = "";
  $("report").textContent = "";
  if (!run) $("count").textContent = "";
}
function report() {
  const p95 = (data) => data.length ? data.slice().sort((a, b) => a - b)[Math.ceil(data.length * 0.95) - 1].toFixed(2) + " ms" : "—";
  const missed = stats.gaps.reduce((sum, delta) => sum + Math.max(0, Math.round(delta * 60 / 1000) - 1), 0);
  const fps = stats.gaps.length ? Math.round(1000 * stats.gaps.length / stats.gaps.reduce((a, b) => a + b, 0)) : 0;
  $("report").textContent = stats.total.length ? stats.total.length + " frames · " + fps + " fps" : "";
  $("results").replaceChildren();
  if (!stats.total.length) return;
  for (const value of [
    "95th percentile · " + views.map((v) => styles[v.styleIndex].name + " " + p95(stats.work[v.styleIndex])).join("  /  "),
    "Combined work " + p95(stats.total) + " · Frame interval " + p95(stats.gaps) + " · Estimated missed frames " + missed,
  ]) {
    const p = document.createElement("div");
    p.textContent = value;
    $("results").append(p);
  }
}

function makeView(board, i, still = false) {
  const useWave = folded || finalDemo;
  const connection = useWave ? styles[i].id : null;
  const view = new View(board, model, useWave ? wave : i, still, connection, useWave && (still || zoom));
  view.styleIndex = i;
  return view;
}

function chooseStyle(column, index) {
  if (phone.matches) {
    variant = index;
    select("switcher", variant);
  } else {
    // Selecting the other column's style swaps the pair instead of duplicating it.
    const other = columns.indexOf(index);
    if (other > 0) columns[other] = columns[column];
    columns[column] = index;
  }
  for (const [position, view] of views.entries()) {
    const i = phone.matches ? variant : columns[position];
    const style = styles[i];
    view.styleIndex = i;
    view.connection = style.id;
    view.grid.setAttribute("aria-label", style.name);
    if (position > 0) {
      const heading = view.grid.closest("article").querySelector("h2");
      heading.querySelector("span").textContent = style.label;
      heading.querySelector("select").value = i;
    }
    view.paint(time);
  }
  resetStats();
}

function buildViews() {
  $("boards").replaceChildren();
  shared = null;
  if (folded && !phone.matches) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (ctx) shared = { canvas, ctx };
  }
  $("zoom").hidden = !(folded || finalDemo) || model.orientation !== "both";
  $("frameNote").textContent = finalDemo ? "Seven moments from the last tap." : $("zoom").hidden
    ? "Seven stills of the last tap, sampled at the same instant in each variation."
    : "The folded quarter is enlarged to show the same tap in all four styles.";
  views = [];
  const visible = phone.matches ? [variant] : columns;
  for (const [position, i] of visible.entries()) {
    const style = styles[i];
    const article = document.createElement("article");
    const heading = document.createElement("h2");
    const badge = document.createElement("span");
    if (folded && position === 0) {
      heading.textContent = style.name;
    } else if (folded) {
      badge.textContent = style.label;
      const picker = document.createElement("select");
      picker.setAttribute("aria-label", position === 1 ? "Middle animation" : "Right animation");
      styles.slice(1).forEach(({ name }, j) => picker.add(new Option(name, String(j + 1))));
      picker.value = i;
      picker.onchange = () => chooseStyle(position, Number(picker.value));
      heading.append(badge, picker);
    } else {
      badge.textContent = "ABC"[i];
      heading.append(badge, style.name);
    }
    if (!finalDemo) article.append(heading);
    $("boards").append(article);
    const board = grid(article, style.name);
    views.push(makeView(board, i));
  }
  if (finalDemo) {
    $("intro").textContent = model.orientation === "none" ? "Tap a light or replay the last move."
      : "Tap a stack or replay the flow and glow.";
  } else if (folded) {
    $("intro").textContent = phone.matches ? "Tap a stack, then switch styles to compare the same move."
      : "Tap any stack to play in sync. Use the board titles to switch styles.";
  } else {
    $("intro").textContent = phone.matches ? "Tap a bulb. Switch styles to compare the same move." : "Tap any board to play all three in sync.";
  }
  select("switcher", variant);
}

function playback() {
  $("play").title = playing ? "Pause" : "Play";
  $("play").setAttribute("aria-label", $("play").title);
  $("playIcon").setAttribute("d", playing ? "M7 5v14M17 5v14" : "M6 4v16l13-8z");
}
function readout() {
  const ms = Math.round((time - started) * duration / 500);
  $("timeline").value = ms;
  $("elapsed").textContent = ms + " ms";
}
function paint(measure) {
  const start = performance.now();
  if (shared) {
    const width = views[0].canvas.width;
    if (shared.canvas.width !== width || shared.canvas.height !== width) {
      shared.canvas.width = shared.canvas.height = width;
    }
    shared.ready = false;
  }
  for (const view of views) {
    const before = performance.now();
    view.paint(time, shared);
    if (measure) stats.work[view.styleIndex].push(performance.now() - before);
  }
  if (measure) {
    stats.total.push(performance.now() - start);
    if (previousFrame != null) stats.gaps.push(start - previousFrame);
    previousFrame = start;
  }
  readout();
}
function stop() {
  cancelAnimationFrame(frame);
  if (run) clearTimeout(run.timer);
  run = null;
  playing = false;
  previousFrame = null;
  $("stress").textContent = "Run 100 taps";
  playback();
}
function advance(now) {
  const delta = Math.max(0, now - wall);
  time = Math.min(started + 500, time + delta * speed * 500 / duration);
  wall = Math.max(wall, now);
}
function tick() {
  advance(performance.now());
  paint(true);
  if (time >= started + 500) {
    // An interval can be longer than the selected animation. Let the input
    // timer wake us up again without polling or ending the test early.
    if (run && run.n < 100) {
      playing = false;
      previousFrame = null;
      return;
    }
    stop();
    report();
    frameStudy();
  } else {
    frame = requestAnimationFrame(tick);
  }
}
function play() {
  if (playing || reduced.matches) return;
  if (!run) resetStats();
  wall = performance.now();
  playing = true;
  playback();
  frame = requestAnimationFrame(tick);
}

// Recreate just the last move for deterministic comparisons. A live tap
// instead keeps the active fields and the current virtual clock.
function seek(offset) {
  const wasPlaying = playing;
  stop();
  started = 0;
  time = Math.min(500, Math.max(0, offset));
  for (const view of views) {
    view.cancel(time === 500 ? last.after : last.before);
    if (time > 0 && time < 500) {
      view.transition(last, 0);
      view.paint(time);
    }
  }
  model = time === 0 ? { ...last.next, board: last.source } : last.next;
  readout();
  if (wasPlaying) frameStudy();
}
function replay() {
  if (reduced.matches) return seek(500);
  seek(0);
  accept(last.clickedIndex);
}
function accept(index) {
  const change = tapExample(model, index);
  if (!change) return;
  last = { ...change, source: model.board };
  model = change.next;
  if (reduced.matches) {
    seek(500);
    frameStudy();
    return;
  }
  if (playing) advance(performance.now());
  started = time;
  for (const view of views) view.transition(change, time);
  clearStudy();
  play();
  readout();
}

function clearStudy() {
  stills = [];
  $("sheet").replaceChildren();
}
function frameStudy() {
  if (!$("frames").open || playing) return;
  clearStudy();
  const sheet = $("sheet");
  for (const text of finalDemo ? [] : ["Time", ...styles.map((v) => v.name)]) {
    const title = document.createElement("span");
    title.textContent = text;
    sheet.append(title);
  }
  const times = finalDemo ? [0, 70, 130, 185, 240, 310, 500] : [0, 50, 100, 200, 300, 400, 500];
  for (const t of times) {
    const label = document.createElement("span");
    label.className = "time-label";
    label.textContent = Math.round(t * duration / 500) + " ms";
    if (!finalDemo) sheet.append(label);
    for (const i of styles.keys()) {
      const board = grid(sheet);
      if (finalDemo) board.parentElement.append(label);
      board.parentElement.dataset.name = styles[i].name;
      stills.push({ board, i, t });
    }
  }
  for (const { board, i, t } of stills) {
    const view = makeView(board, i, true);
    view.cancel(t === 500 ? last.after : last.before);
    if (t !== 0 && t !== 500) {
      view.transition(last, 0);
      view.paint(t);
    }
  }
}

function load(preview = false, animate = false) {
  stop();
  resetStats();
  const layout = $("layout").value;
  const half = layout !== "full";
  const sizes = Array.from({ length: 5 }, (_, i) => (half ? 4 : 3) + i);
  const requested = Number($("size").value);
  const size = Number.isInteger(requested) ? Math.min(sizes.at(-1), Math.max(sizes[0], requested)) : sizes[0];
  $("size").replaceChildren(...sizes.map((s) => new Option(s + "×" + s, String(s))));
  $("size").value = size;
  initial = model = createExample({ scenario, layout, size });
  last = { ...tapExample(initial, initial.slot), source: initial.board };
  $("fixture").textContent = initial.stage ? "Stage " + initial.stage + " · " + size + "×" + size : "Practice · " + size + "×" + size;
  buildViews();
  select("scenarios", scenario);
  // Compare the same point in the flow across all five layouts.
  const previewTime = finalDemo ? 185 : 220;
  seek(preview && !reduced.matches ? previewTime : 0);
  if (animate) accept(initial.slot);
  else frameStudy();
}
function swap() {
  const resume = playing;
  stop();
  buildViews();
  seek(time - started);
  resetStats();
  if (resume && !reduced.matches) play();
}

function stress() {
  if (run) {
    stop();
    report();
    frameStudy();
    return;
  }
  load();
  speed = 1;
  select("speeds", speed);
  const pattern = $("pattern").value;
  const interval = Number($("interval").value);
  run = { n: 0 };
  $("stress").textContent = "Stop";
  function press() {
    accept(stressSlot(initial, pattern, run.n));
    $("count").value = ++run.n + " / 100";
    if (run.n < 100) run.timer = setTimeout(press, interval);
  }
  press();
}

buttons("scenarios", scenarios.map(({ id, label }) => [id, label]), (id) => {
  scenario = id;
  load(false, true);
});
if (!finalDemo) buttons("switcher", styles.map(({ name }, i) => [i, name]), (i) => {
  if (folded) return chooseStyle(0, i);
  variant = i;
  swap();
});
buttons("durations", durations.map((ms) => [ms, ms]), (ms) => {
  duration = ms;
  select("durations", ms);
  $("timeline").max = ms;
  replay();
});
buttons("speeds", [1, 0.5, 0.25, 0.1].map((x) => [x, x + "×"]), (x) => {
  if (run) stop();
  if (playing) advance(performance.now());
  speed = x;
  select("speeds", x);
  if (!playing && time - started >= 500) replay();
});
select("speeds", speed);
select("durations", duration);
$("timeline").max = duration;
for (const ms of [50, 100, 150, 250, 400, 500]) $("interval").add(new Option(ms + " ms", String(ms)));
$("layout").onchange = $("size").onchange = () => load(false, true);
$("zoom").onclick = () => {
  zoom = !zoom;
  $("zoom").setAttribute("aria-pressed", String(zoom));
  for (const view of views) {
    view.setZoom(zoom);
    view.paint(time);
  }
};
$("boards").onclick = (event) => {
  const tile = event.target.closest("[data-slot]");
  if (!tile) return;
  if (run) stop();
  accept(Number(tile.dataset.slot));
};
$("reset").onclick = () => load();
$("replay").onclick = replay;
$("play").onclick = () => {
  if (playing || run) {
    stop();
    report();
    frameStudy();
  } else if (time === started || time >= started + 500) replay();
  else play();
};
$("timeline").oninput = (event) => seek(event.target.value * 500 / duration);
$("before").onclick = () => seek(0);
$("after").onclick = () => seek(500);
$("previous").onclick = () => seek(time - started - 500 * (1000 / 60) / duration);
$("next").onclick = () => seek(time - started + 500 * (1000 / 60) / duration);
$("frames").ontoggle = () => $("frames").open ? frameStudy() : clearStudy();
$("stress").onclick = stress;
phone.onchange = swap;
function preferences() {
  $("motion").hidden = !reduced.matches;
  $("play").disabled = $("stress").disabled = reduced.matches;
  if (reduced.matches) seek(time === started && !playing ? 0 : 500);
}
reduced.onchange = preferences;
document.addEventListener("visibilitychange", () => {
  if (document.hidden && (playing || run)) {
    seek(500);
    report();
  } else if (!document.hidden) frameStudy();
});
new ResizeObserver(() => {
  for (const view of views) {
    view.invalidateLayout();
    view.paint(time);
  }
  frameStudy();
}).observe($("boards"));
if ([...$("layout").options].some((o) => o.value === query.get("layout"))) $("layout").value = query.get("layout");
if (query.has("size") || folded || finalDemo) $("size").add(new Option("", query.get("size") ?? "8"));
load(true);
preferences();
function openLinkedPanel() {
  if (location.hash !== "#frames" && location.hash !== "#metrics") return;
  const panel = $(location.hash.slice(1));
  panel.open = true;
  if (panel === $("frames")) frameStudy();
  panel.scrollIntoView({ block: "start" });
}
window.addEventListener("hashchange", openLinkedPanel);
openLinkedPanel();
