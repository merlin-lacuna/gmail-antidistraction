(() => {
  "use strict";

  const BUTTON_CLASS = "gad-eye";
  const LABEL_REVEAL = "Reveal subject line";
  const LABEL_HIDE = "Hide subject line";
  const SVG_NS = "http://www.w3.org/2000/svg";

  // Material Design "visibility" and "visibility_off" icons.
  const ICON_OPEN =
    "M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z";
  const ICON_CLOSED =
    "M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78l3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z";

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
      document.querySelectorAll("tr.zA").forEach(updateRow);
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

  function subjectCell(row) {
    const subject = row.querySelector(".y6");
    return subject ? subject.closest("td") : null;
  }

  function makeIcon(path, className) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("class", className);
    const p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", path);
    svg.appendChild(p);
    return svg;
  }

  function makeButton() {
    const button = document.createElement("button");
    button.type = "button";
    button.className = BUTTON_CLASS;
    button.appendChild(makeIcon(ICON_OPEN, "gad-icon-open"));
    button.appendChild(makeIcon(ICON_CLOSED, "gad-icon-closed"));
    return button;
  }

  // Sets the tooltip and the screen-reader label to match the row state.
  function updateButton(row) {
    const button = row.querySelector(`.${BUTTON_CLASS}`);
    if (!button) return;
    const label = row.classList.contains("gad-revealed")
      ? LABEL_HIDE
      : LABEL_REVEAL;
    if (button.title !== label) {
      button.title = label;
      button.setAttribute("aria-label", label);
    }
  }

  function updateRow(row) {
    // Gmail reuses a row for a different email when the list changes, so
    // check the reveal state again each time.
    const id = threadId(row);
    if (id) row.classList.toggle("gad-revealed", revealed.has(id));
    updateButton(row);
  }

  function processRow(row) {
    const cell = subjectCell(row);
    if (!cell) return;
    if (!cell.querySelector(`:scope > .${BUTTON_CLASS}`)) {
      cell.classList.add("gad-cell");
      cell.appendChild(makeButton());
    }
    updateRow(row);
  }

  function toggle(button) {
    const row = button.closest("tr.zA");
    if (!row) return;
    const show = !row.classList.contains("gad-revealed");
    const id = threadId(row);
    if (id) {
      if (show) revealed.add(id);
      else revealed.delete(id);
    }
    row.classList.toggle("gad-revealed", show);
    updateButton(row);
  }

  function scan() {
    document.querySelectorAll("tr.zA").forEach(processRow);
  }

  // ---- Keep the eye clear of Gmail's quick action buttons ----
  // When the pointer is over a row, Gmail shows buttons such as Archive and
  // Delete where the date was, and makes the subject cell narrower. The eye
  // is positioned relative to the whole row (see content.css), always just
  // to the left of those buttons, so that it does not move on hover. The
  // distance is measured when the pointer is over a row and saved for the
  // next visit. Only positions on screen are used, so this keeps working
  // if Gmail renames its internal classes.

  const OFFSET_KEY = "eyeOffset2";
  const DEFAULT_OFFSET = 180;
  const EYE_WIDTH = 28;
  let eyeOffset = null;
  let cellPad = null;

  function setEyeOffset(px) {
    eyeOffset = px;
    root.style.setProperty("--gad-eye-right", `${px}px`);
    updateCellPad();
  }

  chrome.storage.local.get({ [OFFSET_KEY]: null }, (items) => {
    const saved = items[OFFSET_KEY];
    if (typeof saved === "number" && eyeOffset === null) setEyeOffset(saved);
  });

  // Space at the right end of the subject cell, so that a revealed subject
  // ends before the eye. Calculated from a row that the pointer is not over.
  function updateCellPad() {
    const row = [...document.querySelectorAll("tr.zA")].find(
      (r) => r !== hoveredRow && subjectCell(r)
    );
    if (!row) return;
    const rowRight = row.getBoundingClientRect().right;
    const cellRight = subjectCell(row).getBoundingClientRect().right;
    const offset = eyeOffset === null ? DEFAULT_OFFSET : eyeOffset;
    const pad = Math.max(8, Math.round(offset + EYE_WIDTH + 6 - (rowRight - cellRight)));
    if (pad !== cellPad) {
      cellPad = pad;
      root.style.setProperty("--gad-cell-pad", `${pad}px`);
    }
  }

  // Finds the left end of Gmail's quick action buttons in a row that the
  // pointer is over, and places the eye 4 pixels to the left of it.
  function measure(row) {
    const cell = subjectCell(row);
    if (!cell) return;
    const rowRect = row.getBoundingClientRect();
    let left = Infinity;
    let count = 0;
    for (let td = cell.nextElementSibling; td; td = td.nextElementSibling) {
      for (const el of td.querySelectorAll("li, [role='button'], [data-tooltip]")) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (getComputedStyle(el).visibility === "hidden") continue;
        // Only count elements on the same line as the subject.
        if (r.bottom <= rowRect.top || r.top >= rowRect.bottom) continue;
        left = Math.min(left, r.left);
        count++;
      }
    }
    // No quick action buttons found: keep the current value.
    if (count === 0) return;
    const offset = Math.round(rowRect.right - left + 4);
    if (eyeOffset === null || Math.abs(offset - eyeOffset) > 1) {
      setEyeOffset(offset);
      chrome.storage.local.set({ [OFFSET_KEY]: offset });
    }
  }

  let hoveredRow = null;

  document.addEventListener(
    "mouseover",
    (event) => {
      const row =
        event.target instanceof Element ? event.target.closest("tr.zA") : null;
      if (row === hoveredRow) return;
      hoveredRow = row;
      if (row) {
        // Wait one frame, so that Gmail has shown its buttons first.
        requestAnimationFrame(() => {
          if (hoveredRow === row) measure(row);
        });
      }
    },
    true
  );

  // ---- Button events ----
  // A click on a list row opens the email. These listeners run on window in
  // the capture phase, which is before any Gmail listener, and they stop the
  // event so that a click on the eye shows or hides the subject and does
  // not open the email.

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
          toggle(button);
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
      updateCellPad();
    });
  }

  function start() {
    scan();
    updateCellPad();
    window.addEventListener("resize", scheduleScan);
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
