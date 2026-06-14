import { getNeighbourIndexes, isBoardSolved, toggleCellAndNeighbours } from "./board.js";
import { playSound } from "./sound.js";

// First-time onboarding that lives entirely inside the board frame. It owns its
// own DOM (#onboarding-root) and its own tiny 3x3 puzzle state, and never touches
// the real game state, timer, stats, confetti or win modal.

const ONBOARDING_KEY = "darkenn:onboarding:v1";
const TUTORIAL_GRID_SIZE = 3;

// A calm three-move lesson using the anti-diagonal lights shown in the approved
// First Light composition. Each highlighted target is lit when pressed, and the
// sequence clears the board exactly on the third move.
const TUTORIAL_PUZZLE = Object.freeze([0, 0, 1, 0, 1, 0, 1, 0, 0]);
const TUTORIAL_STEPS = Object.freeze([
  Object.freeze({
    targetIndex: 4,
    heading: "First Light",
    subheading: "Watch one move. Then tap the highlighted light.",
  }),
  Object.freeze({
    targetIndex: 2,
    heading: "Nearby lights changed.",
    subheading: "Now tap the highlighted corner.",
  }),
  Object.freeze({
    targetIndex: 6,
    heading: "One final move.",
    subheading: "Tap the last highlighted light.",
  }),
]);

function getLocalStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function hasSeenOnboarding() {
  const storage = getLocalStorage();
  if (!storage) return false;
  try {
    return storage.getItem(ONBOARDING_KEY) === "complete";
  } catch {
    return false;
  }
}

export function completeOnboarding() {
  const storage = getLocalStorage();
  if (!storage) return;
  try {
    storage.setItem(ONBOARDING_KEY, "complete");
  } catch {
    // Persistence is optional; a storage failure must never break onboarding.
  }
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

export function createOnboarding({ onExit }) {
  let rootElement = null;
  let innerElement = null;
  let skipButton = null;
  let hintElement = null;

  // Onboarding-only state — kept fully separate from the real game state.
  let phase = "intro"; // "intro" | "tutorial" | "complete"
  let tutorialStepIndex = 0;
  let tutorialBoard = [...TUTORIAL_PUZZLE];
  let tutorialCellNodes = [];

  function shouldShow() {
    return !hasSeenOnboarding();
  }

  function start() {
    if (rootElement) return;
    const frame = document.querySelector(".board-frame");
    if (!frame) return;
    const board = document.querySelector("#board");

    phase = "intro";
    tutorialStepIndex = 0;
    tutorialBoard = [...TUTORIAL_PUZZLE];

    rootElement = el("div", "onboarding");
    rootElement.id = "onboarding-root";

    skipButton = el("button", "onboarding-skip");
    skipButton.type = "button";
    skipButton.setAttribute("aria-label", "Skip tutorial");
    skipButton.textContent = "×";
    skipButton.addEventListener("click", exit);
    rootElement.appendChild(skipButton);

    innerElement = el("div", "onboarding-inner");
    rootElement.appendChild(innerElement);

    if (board) board.hidden = true;
    frame.appendChild(rootElement);
    render();
  }

  function replay() {
    if (rootElement) return;
    start();
    requestAnimationFrame(() => {
      document.querySelector("#onboarding-root .onboarding-light-button")?.focus();
    });
  }

  function isActive() {
    return rootElement !== null;
  }

  function exit() {
    rootElement = null; // mark inactive before calling onExit so isActive() returns false immediately
    completeOnboarding();
    onExit();
  }

  function setPhase(nextPhase) {
    phase = nextPhase;
    render();
  }

  function render() {
    if (!innerElement) return;
    innerElement.replaceChildren();
    tutorialCellNodes = [];
    hintElement = null;
    skipButton.hidden = phase === "complete";

    if (phase === "intro") {
      renderIntro();
    } else if (phase === "tutorial") {
      renderTutorial();
    } else if (phase === "complete") {
      renderComplete();
    }
  }

  function renderIntro() {
    const heading = el("p", "onboarding-heading");
    heading.innerHTML = "Tap a light.<br>It flips itself<br>and its four nearest neighbors:<br>Above, Below, Left, and Right.<br>Diagonal lights stay untouched.";

    const button = el("button", "onboarding-light-button", "Tap your first light");
    button.type = "button";
    button.addEventListener("click", () => playLightTap(button));

    innerElement.append(heading, button);
  }

  function playLightTap(button) {
    playSound("tile");
    button.disabled = true;

    if (prefersReducedMotion()) {
      setPhase("tutorial");
      return;
    }

    const animation = button.animate(
      [
        { transform: "scale(1)", filter: "brightness(1)" },
        { transform: "scale(1.06)", filter: "brightness(1.18)", offset: 0.4 },
        { transform: "scale(0.95)", filter: "brightness(0.55)", offset: 0.82 },
        { transform: "scale(1)", filter: "brightness(1)" },
      ],
      { duration: 460, easing: "ease-in-out" },
    );

    let advanced = false;
    const advance = () => {
      if (advanced) return;
      advanced = true;
      setPhase("tutorial");
    };
    animation.onfinish = advance;
    animation.oncancel = advance;
    // Fallback: the animation timeline pauses when the tab is backgrounded, so
    // onfinish can stall. A timer still fires, guaranteeing the tutorial opens.
    setTimeout(advance, 520);
  }

  function renderTutorial() {
    const step = TUTORIAL_STEPS[tutorialStepIndex];

    const heading = el("p", "onboarding-heading", step.heading);

    const sub = el("p", "onboarding-sub", step.subheading);
    sub.setAttribute("aria-live", "polite");

    const boardEl = el("div", "tutorial-board");
    boardEl.style.setProperty("--grid-size", String(TUTORIAL_GRID_SIZE));

    tutorialCellNodes = tutorialBoard.map((_, index) => {
      const cell = el("button", "board-cell");
      cell.type = "button";
      cell.addEventListener("click", () => handleTutorialClick(index));
      boardEl.appendChild(cell);
      return cell;
    });

    if (tutorialStepIndex === 0) {
      const plus = el("div", "teach-plus");
      plus.setAttribute("aria-hidden", "true");
      boardEl.appendChild(plus);
    }

    hintElement = el("p", "onboarding-hint");
    hintElement.setAttribute("aria-live", "polite");

    innerElement.append(heading, sub, boardEl, hintElement);
    paintTutorialCells();
    showTeachingArrows(boardEl);
    showTogglePreview(boardEl);
  }

  // Calm, looping "show me" demo layered over every guided move. The target
  // presses and dims first, followed by lit neighbours dimming and unlit
  // neighbours illuminating. Pure CSS keeps the preview independent from state;
  // pointer-events:none leaves the highlighted tile tappable throughout.
  function showTogglePreview(boardEl) {
    const target = teachTarget();
    if (target === null) return;

    boardEl.classList.add("is-preview-active");

    const preview = el("div", "tutorial-preview");
    preview.setAttribute("aria-hidden", "true");

    // The opening centre lesson gets the soft plus-shaped wash. Corner targets
    // keep the same press/flip choreography without spilling the wash off-grid.
    if (tutorialStepIndex === 0) {
      preview.appendChild(el("div", "tutorial-plus-preview"));
    }

    // Position a node at the centre of a cell, reusing the same grid-percent
    // maths the teaching arrows use.
    const place = (index, className) => {
      const row = Math.floor(index / TUTORIAL_GRID_SIZE);
      const col = index % TUTORIAL_GRID_SIZE;
      const node = el("div", className);
      node.style.left = `${col * (100 / 3) + 100 / 6}%`;
      node.style.top = `${row * (100 / 3) + 100 / 6}%`;
      preview.appendChild(node);
    };

    // Gold depress-glow on the current target so the "press" beat reads.
    place(target, "tutorial-preview-cell tutorial-preview-target");

    // Flip disc on the target + each direct neighbour. Two axes drive the CSS:
    //   colour — a lit cell dims (flip-off), an unlit cell lights up (flip-on);
    //   beat   — target dims first, then lit neighbours dim, then unlit
    //            neighbours light up. Each neighbour flip is synchronized with
    //            its arrow (see showTeachingArrows).
    const affected = [target, ...getNeighbourIndexes(target, TUTORIAL_GRID_SIZE)];
    affected.forEach((i) => {
      const lit = tutorialBoard[i] === 1;
      const colour = lit ? "tutorial-flip-off" : "tutorial-flip-on";
      const beat = i === target
        ? "tutorial-flip-target"
        : lit
          ? "tutorial-flip-lit-neighbor"
          : "tutorial-flip-unlit-neighbor";
      place(i, `tutorial-flip ${colour} ${beat}`);
    });

    // "Tap" label over the target — fades in on beat 2 as the press happens.
    const tap = el("div", "tutorial-tap-label", "Tap");
    tap.style.left = `${(target % TUTORIAL_GRID_SIZE) * (100 / 3) + 100 / 6}%`;
    tap.style.top = `${Math.floor(target / TUTORIAL_GRID_SIZE) * (100 / 3) + 100 / 6}%`;
    preview.appendChild(tap);

    boardEl.appendChild(preview);
  }

  // Subtle bounce on the tutorial cells when they toggle — the same feel the real
  // grid gives toggled lights (see src/ui.js). Skipped under reduced motion.
  function bounceTutorialCells(changedIndices, clickedIndex) {
    if (prefersReducedMotion()) return;
    changedIndices.forEach((i) => {
      const cell = tutorialCellNodes[i];
      if (!cell) return;
      const turningOn = tutorialBoard[i] === 1;
      const dist =
        Math.abs(Math.floor(i / TUTORIAL_GRID_SIZE) - Math.floor(clickedIndex / TUTORIAL_GRID_SIZE)) +
        Math.abs((i % TUTORIAL_GRID_SIZE) - (clickedIndex % TUTORIAL_GRID_SIZE));
      const frames = turningOn
        ? [{ transform: "scale(1)" }, { transform: "scale(1.06)", offset: 0.45 }, { transform: "scale(1)" }]
        : [{ transform: "scale(1)" }, { transform: "scale(0.98)", offset: 0.45 }, { transform: "scale(1)" }];
      cell.animate(frames, { duration: 260, delay: dist * 45, easing: "ease-out", fill: "none" });
    });
  }

  // Indices whose value differs between two board snapshots.
  function changedIndexes(before, after) {
    const out = [];
    for (let i = 0; i < after.length; i += 1) {
      if (before[i] !== after[i]) out.push(i);
    }
    return out;
  }

  // The tile the player should tap in the current tutorial step.
  function teachTarget() {
    return phase === "tutorial"
      ? TUTORIAL_STEPS[tutorialStepIndex]?.targetIndex ?? null
      : null;
  }

  function paintTutorialCells() {
    const target = teachTarget();
    const neighbours = target === null
      ? new Set()
      : new Set(getNeighbourIndexes(target, TUTORIAL_GRID_SIZE));

    tutorialBoard.forEach((value, index) => {
      const cell = tutorialCellNodes[index];
      if (!cell) return;
      const isOn = value === 1;
      const classes = ["board-cell", isOn ? "is-on" : "is-off"];
      // Tap target wears the hint-system highlight; its neighbours keep the
      // sage teaching pulse. The plus wash (first step only) sits underneath.
      if (index === target) classes.push("is-hinted");
      else if (neighbours.has(index)) classes.push("is-teach-neighbor");
      cell.className = classes.join(" ");
      cell.setAttribute("aria-label", `Tutorial cell ${index + 1}, ${isOn ? "on" : "off"}`);
      cell.setAttribute("aria-pressed", String(isOn));
    });
  }

  // Glowing directional arrows that demo the toggle for ~2s, then disappear.
  // Lit neighbours point toward the tapped tile; unlit neighbours point away.
  function showTeachingArrows(boardEl) {
    const target = teachTarget();
    if (target === null) return;

    const reduced = prefersReducedMotion();
    const tRow = Math.floor(target / TUTORIAL_GRID_SIZE);
    const tCol = target % TUTORIAL_GRID_SIZE;

    getNeighbourIndexes(target, TUTORIAL_GRID_SIZE).forEach((n) => {
      const nRow = Math.floor(n / TUTORIAL_GRID_SIZE);
      const nCol = n % TUTORIAL_GRID_SIZE;
      const toTarget = [tCol - nCol, tRow - nRow]; // unit vector neighbour -> target
      const isOn = tutorialBoard[n] === 1;
      const point = isOn ? toTarget : [-toTarget[0], -toTarget[1]];
      const angle = vectorToAngle(point);

      // Group ties each arrow to its cell's beat: lit cells dim on beat 1,
      // unlit cells light up on beat 3 (see the flip-disc beats + CSS).
      const group = isOn ? "teach-arrow--dim" : "teach-arrow--glow";
      const arrow = el("span", `teach-arrow ${group}`);
      arrow.setAttribute("aria-hidden", "true");
      arrow.style.left = `${nCol * (100 / 3) + 100 / 6}%`;
      arrow.style.top = `${nRow * (100 / 3) + 100 / 6}%`;
      arrow.style.transform = `translate(-50%, -50%) rotate(${angle}deg)`;

      const glyph = el("span", "teach-arrow-glyph");
      if (reduced) glyph.classList.add("is-static");
      // Chevron pointing "up" in the arrow's local frame; the wrapper rotates it.
      glyph.innerHTML =
        '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" aria-hidden="true">' +
        '<path d="M5 14 L12 6 L19 14" stroke="currentColor" stroke-width="2.4" ' +
        'stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M12 7 L12 19" stroke="currentColor" stroke-width="2.4" ' +
        'stroke-linecap="round"/></svg>';
      arrow.appendChild(glyph);
      boardEl.appendChild(arrow);
    });

    // Arrows stay until the player clicks the highlighted tile (phase change
    // triggers render() which resets innerHTML, removing them naturally).
  }

  function vectorToAngle([dx, dy]) {
    if (dy < 0) return 0;    // up
    if (dx > 0) return 90;   // right
    if (dy > 0) return 180;  // down
    return 270;              // left
  }

  function handleTutorialClick(index) {
    if (phase !== "tutorial") return;

    const target = teachTarget();
    if (index !== target) {
      showHint("Tap the highlighted light.");
      return;
    }

    playSound("tile");
    const before = [...tutorialBoard];
    tutorialBoard = toggleCellAndNeighbours(tutorialBoard, index, TUTORIAL_GRID_SIZE);

    if (isBoardSolved(tutorialBoard)) {
      setPhase("complete");
      return;
    }

    tutorialStepIndex += 1;
    render();
    bounceTutorialCells(changedIndexes(before, tutorialBoard), index);
  }

  function showHint(message) {
    if (!hintElement) return;
    hintElement.textContent = message;
    hintElement.classList.add("is-visible");
  }

  function renderComplete() {
    const heading = el("p", "onboarding-heading onboarding-heading--done", "You’re ready.");

    const button = el("button", "onboarding-light-button onboarding-start-button", "Start Darkenn");
    button.type = "button";
    button.addEventListener("click", exit);

    const tip = el("p", "onboarding-tip");
    tip.innerHTML = "For a darker challenge,<br>increase the grid size or difficulty.";

    innerElement.append(heading, button, tip);
    // Move keyboard focus onto the call-to-action for a smooth keyboard handoff.
    requestAnimationFrame(() => button.focus());
  }

  return { shouldShow, start, replay, isActive };
}
