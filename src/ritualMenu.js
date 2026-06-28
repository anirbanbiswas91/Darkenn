const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

export function createRitualMenu({
  isLocked,
  getAuthState,
  onReplayFirstLight,
  onContinueWithGoogle,
  onSignOut,
  onAuthUnavailable,
  onBlocked,
}) {
  const trigger = document.querySelector("#ritual-menu-button");
  const popover = document.querySelector("#ritual-menu-popover");
  const actions = Array.from(document.querySelectorAll("[data-ritual-action]"));
  const links = Array.from(popover?.querySelectorAll("a[href]") ?? []);
  const accountStatus = document.querySelector("#ritual-account-status");
  const accountAction = document.querySelector('[data-ritual-action="account"]');
  const aboutModal = document.querySelector("#about-darkenn-modal");
  const aboutDialog = aboutModal?.querySelector(".about-darkenn-dialog");
  const aboutClose = document.querySelector("#about-darkenn-close");
  const pageRoots = [
    document.querySelector("main"),
    document.querySelector(".footer-band"),
    document.querySelector(".corner-tools"),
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
      const disabled = menuLocked || authUnavailable;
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
  }

  function openMenu() {
    if (!trigger || !popover) return;
    sync();
    popover.hidden = false;
    isMenuOpen = true;
    trigger.setAttribute("aria-expanded", "true");
    trigger.setAttribute("aria-label", "Close Darkenn menu");
    requestAnimationFrame(() => actions[0]?.focus());
  }

  function closeMenu({ restoreFocus = false } = {}) {
    if (!trigger || !popover) return;
    popover.hidden = true;
    isMenuOpen = false;
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-label", "Open Darkenn menu");
    if (restoreFocus) trigger.focus();
  }

  function openAbout() {
    if (!aboutModal) return;
    returnFocusElement = trigger;
    closeMenu();
    aboutModal.hidden = false;
    aboutModal.setAttribute("aria-hidden", "false");
    pageRoots.forEach((root) => {
      root.inert = true;
    });
    document.body.classList.add("is-about-open");
    isAboutOpen = true;
    requestAnimationFrame(() => aboutClose?.focus());
  }

  function closeAbout() {
    if (!aboutModal || !isAboutOpen) return;
    aboutModal.setAttribute("aria-hidden", "true");
    aboutModal.hidden = true;
    pageRoots.forEach((root) => {
      root.inert = false;
    });
    document.body.classList.remove("is-about-open");
    isAboutOpen = false;
    returnFocusElement?.focus();
    returnFocusElement = null;
  }

  function handleAction(action) {
    closeMenu();

    if (locked()) {
      onBlocked?.();
      trigger?.focus();
      return;
    }

    if (action === "about") {
      openAbout();
      return;
    }

    if (action === "first-light") {
      onReplayFirstLight?.();
      return;
    }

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
    sync,
  };
}
