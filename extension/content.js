(() => {
  "use strict";

  const BUTTON_CLASS = "gad-reveal-btn";
  const BUTTON_LABEL = "Reveal Subject Line";
  const root = document.documentElement;

  // Thread IDs of the emails whose subject the user revealed. Gmail redraws
  // and reuses list rows, so the reveal is stored per thread, not per row.
  // The list is cleared when the page reloads.
  const revealed = new Set();

  // ---- On/off setting (changed from the toolbar popup) ----

  function applyEnabled(enabled) {
    root.classList.toggle("gad-off", !enabled);
    if (enabled) {
      // Turning the extension on again blurs every subject again.
      revealed.clear();
      document
        .querySelectorAll("tr.zA.gad-revealed")
        .forEach((row) => row.classList.remove("gad-revealed"));
    }
  }

  chrome.storage.sync.get({ enabled: true }, ({ enabled }) => {
    root.classList.toggle("gad-off", !enabled);
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "sync" && changes.enabled) {
      applyEnabled(changes.enabled.newValue !== false);
    }
  });

  // ---- Rows ----

  function threadId(row) {
    const el = row.querySelector("[data-thread-id], [data-legacy-thread-id]");
    if (!el) return null;
    return (
      el.getAttribute("data-thread-id") ||
      el.getAttribute("data-legacy-thread-id")
    );
  }

  function processRow(row) {
    const subject = row.querySelector(".y6");
    if (!subject) return;

    // Gmail reuses a row for a different email when the list changes, so
    // check the reveal state again each time.
    const id = threadId(row);
    if (id) row.classList.toggle("gad-revealed", revealed.has(id));

    const cell = subject.closest("td");
    if (!cell || cell.querySelector(`:scope > .${BUTTON_CLASS}`)) return;

    cell.classList.add("gad-cell");
    const button = document.createElement("button");
    button.type = "button";
    button.className = BUTTON_CLASS;
    button.textContent = BUTTON_LABEL;
    button.title = "Show the subject line of this email only";
    cell.appendChild(button);
  }

  function reveal(button) {
    const row = button.closest("tr.zA");
    if (!row) return;
    const id = threadId(row);
    if (id) revealed.add(id);
    row.classList.add("gad-revealed");
  }

  function scan() {
    document.querySelectorAll("tr.zA").forEach(processRow);
  }

  // ---- Button events ----
  // A click on a list row opens the email. These listeners run on window in
  // the capture phase, which is before any Gmail listener, and they stop the
  // event so that a click on the button reveals the subject and does not
  // open the email.

  const BLOCKED_EVENTS = [
    "pointerdown",
    "pointerup",
    "mousedown",
    "mouseup",
    "click",
    "dblclick",
    "keydown",
    "keyup",
    "keypress",
  ];

  for (const type of BLOCKED_EVENTS) {
    window.addEventListener(
      type,
      (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const button = target.closest(`.${BUTTON_CLASS}`);
        if (!button) return;
        event.stopImmediatePropagation();
        if (type === "click") {
          event.preventDefault();
          reveal(button);
        }
      },
      true
    );
  }

  // ---- Watch Gmail for new and redrawn rows ----

  let scheduled = false;
  function scheduleScan() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      scan();
    });
  }

  function start() {
    scan();
    new MutationObserver(scheduleScan).observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  if (document.body) {
    start();
  } else {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  }
})();
