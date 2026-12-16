const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

export function createRitualMenu({
  isLocked,
  getAuthState,
  getRuleset,
  onReplayFirstLight,
  onContinueWithGoogle,
  onSignOut,
  onAuthUnavailable,
  onBlocked,
  onAboutClose,
}) {
  const trigger = document.querySelector("#ritual-menu-button");
  const popover = document.querySelector("#ritual-menu-popover");
  const getMenuItems = () => Array.from(popover?.querySelectorAll(".ritual-menu-action") ?? [])
    .filter((item) => !item.hidden);
  const actions = Array.from(document.querySelectorAll("[data-ritual-action]"));
  const links = Array.from(popover?.querySelectorAll("[data-ritual-link]") ?? []);
  const leaderboardLink = popover?.querySelector('[data-ritual-link="leaderboard"]');
  const accountStatus = document.querySelector("#ritual-account-status");
  const accountAction = document.querySelector('[data-ritual-action="account"]');
  const aboutModal = document.querySelector("#about-darkenn-modal");
  const aboutDialog = aboutModal?.querySelector(".about-darkenn-dialog");
  const aboutClose = document.querySelector("#about-darkenn-close");
  const pageRoots = [
    document.querySelector(".page-header") ?? document.querySelector(".corner-tools"),
    document.querySelector("main"),
    document.querySelector(".footer-band"),
  ].filter(Boolean);

  let isMenuOpen = false;
  let isAboutOpen = false;
  let returnFocusElement = null;

  function locked() {
    return Boolean(isLocked?.());
  }

  function sync() {
    const menuLocked = locked();
    actions.forEach((action) => {
      const authStatus = getAuthState?.().status ?? "unavailable";
      const authUnavailable =
        action === accountAction &&
        (authStatus === "loading" || authStatus === "unavailable");
      const disabled = action === "about" ? false : (menuLocked || authUnavailable);
      action.classList.toggle("is-disabled", disabled);
      action.setAttribute("aria-disabled", String(disabled));
    });

    const authState = getAuthState?.() ?? { status: "unavailable" };
    if (accountStatus) {
      accountStatus.textContent = {
        "signed-in": "Account connected",
        "signed-out": "No account connected",
        error: "Account sign-in needs attention",
        loading: "Checking account",
        unavailable: "Account sign-in unavailable",
      }[authState.status] ?? "Account sign-in unavailable";
    }
    if (accountAction) {
      accountAction.textContent = authState.status === "signed-in"
        ? "Sign out"
        : authState.status === "loading"
          ? "Checking account"
          : "Sign in from Daily";
    }
    if (leaderboardLink) {
      const linkParams = new URLSearchParams({
        ruleset: getRuleset?.() === "half-light" ? "half-light" : "full-light",
      });
      if (new URLSearchParams(window.location.search).get("preview") === "off") {
        linkParams.set("preview", "off");
      }
      leaderboardLink.setAttribute("href", `leaderboard.html?${linkParams}`);
    }
  }

  const exitTimers = new WeakMap();

  function revealLayer(el) {
    const timer = exitTimers.get(el);
    if (timer) {
      clearTimeout(timer);
      exitTimers.delete(el);
    }
    el.classList.remove("is-leaving");
    el.hidden = false;
    void el.offsetWidth;
    el.classList.add("is-open");
  }

  function concealLayer(el, durationMs) {
    el.classList.remove("is-open");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.classList.remove("is-leaving");
      el.hidden = true;
      return;
    }
    const prev = exitTimers.get(el);
    if (prev) clearTimeout(prev);
    el.classList.add("is-leaving");
    exitTimers.set(el, window.setTimeout(() => {
      exitTimers.delete(el);
      if (el.classList.contains("is-leaving")) {
        el.classList.remove("is-leaving");
        el.hidden = true;
      }
    }, durationMs));
  }

  function openMenu() {
    if (!trigger || !popover) return;
    sync();
    revealLayer(popover);
    isMenuOpen = true;
    trigger.setAttribute("aria-expanded", "true");
    trigger.setAttribute("aria-label", "Close Darkenn menu");
    requestAnimationFrame(() => getMenuItems()[0]?.focus());
  }

  function closeMenu({ restoreFocus = false } = {}) {
    if (!trigger || !popover) return;
    concealLayer(popover, 140);
    isMenuOpen = false;
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-label", "Open Darkenn menu");
    if (restoreFocus) trigger.focus();
  }

  function openAbout() {
    if (!aboutModal) return;
    returnFocusElement = trigger;
    closeMenu();
    revealLayer(aboutModal);
    aboutModal.setAttribute("aria-hidden", "false");
    pageRoots.forEach((root) => {
      root.inert = true;
    });
    document.documentElement.classList.add("is-about-open");
    document.body.classList.add("is-about-open");
    isAboutOpen = true;
    requestAnimationFrame(() => aboutClose?.focus());
  }

  function closeAbout() {
    if (!aboutModal || !isAboutOpen) return;
    aboutModal.setAttribute("aria-hidden", "true");
    concealLayer(aboutModal, 180);
    const modalStillOpen = Boolean(document.querySelector(".modal-overlay.is-visible"));
    pageRoots.forEach((root) => {
      root.inert = modalStillOpen;
    });
    document.documentElement.classList.remove("is-about-open");
    document.body.classList.remove("is-about-open");
    isAboutOpen = false;
    returnFocusElement?.focus();
    returnFocusElement = null;
    onAboutClose?.();
  }

  function handleAction(action) {
    if (action === "about") {
      closeMenu();
      openAbout();
      return;
    }

    if (locked()) {
      closeMenu({ restoreFocus: true });
      onBlocked?.();
      return;
    }

    if (action === "first-light") {
      closeMenu();
      onReplayFirstLight?.();
      return;
    }

    closeMenu({ restoreFocus: true });
    if (action === "account") {
      const authState = getAuthState?.() ?? { status: "unavailable" };
      if (authState.status === "signed-in") {
        onSignOut?.();
      } else if (authState.status === "signed-out" || authState.status === "error") {
        onContinueWithGoogle?.();
      } else {
        onAuthUnavailable?.();
      }
    }
  }

  function trapAboutFocus(event) {
    if (!isAboutOpen || event.key !== "Tab" || !aboutDialog) return;
    const focusable = Array.from(aboutDialog.querySelectorAll(FOCUSABLE_SELECTOR))
      .filter((element) => !element.hidden && element.getAttribute("aria-hidden") !== "true");
    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!aboutDialog.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  trigger?.addEventListener("click", () => {
    if (isMenuOpen) closeMenu({ restoreFocus: true });
    else openMenu();
  });

  actions.forEach((action) => {
    action.addEventListener("click", () => handleAction(action.dataset.ritualAction));
  });
  links.forEach((link) => {
    link.addEventListener("click", () => closeMenu());
  });
  aboutClose?.addEventListener("click", closeAbout);
  aboutModal?.addEventListener("pointerdown", (event) => {
    if (event.target === aboutModal) closeAbout();
  });

  popover?.addEventListener("keydown", (event) => {
    if (!isMenuOpen) return;
    const items = getMenuItems();
    if (items.length === 0) return;
    const idx = items.indexOf(document.activeElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(idx + 1) % items.length].focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[(idx - 1 + items.length) % items.length].focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0].focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items[items.length - 1].focus();
    }
  });

  document.addEventListener("pointerdown", (event) => {
    if (!isMenuOpen || event.target.closest(".ritual-menu")) return;
    closeMenu();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (isAboutOpen) {
        event.preventDefault();
        closeAbout();
      } else if (isMenuOpen) {
        event.preventDefault();
        closeMenu({ restoreFocus: true });
      }
      return;
    }

    trapAboutFocus(event);
  });

  sync();

  return {
    close: closeMenu,
    closeAbout,
    isAboutOpen: () => isAboutOpen,
    sync,
  };
}
