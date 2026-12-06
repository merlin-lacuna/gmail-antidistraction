const checkbox = document.getElementById("enabled");
const updateText = document.getElementById("update-text");
const updateBtn = document.getElementById("update-btn");

chrome.storage.sync.get({ enabled: true }, ({ enabled }) => {
  checkbox.checked = enabled;
});

checkbox.addEventListener("change", () => {
  chrome.storage.sync.set({ enabled: checkbox.checked });
});

// ---- Updates ----
// The update code loads separately, so that the on/off switch works even
// when security software blocks or removes an update file.

const version = chrome.runtime.getManifest().version;
updateText.textContent = `Version ${version}`;

import("./version-core.js")
  .then(({ checkForUpdate, compareVersions }) => {
    function show(info) {
      if (info && info.available) {
        updateText.textContent = `Version ${version}. Version ${info.version} is available.`;
        updateBtn.textContent = "Update now";
        updateBtn.className = "";
      } else {
        updateText.textContent = `Version ${version}${info ? " (newest)" : ""}`;
        updateBtn.textContent = "Check for updates";
        updateBtn.className = "secondary";
      }
    }

    chrome.storage.local.get({ update: null }, ({ update }) => {
      // Compare again: the saved result can be from before the last update.
      if (update && update.version) {
        show({
          ...update,
          available: compareVersions(update.version, version) > 0,
        });
      } else {
        show(null);
      }
    });

    updateBtn.addEventListener("click", async () => {
      if (updateBtn.textContent === "Update now") {
        // The folder dialog closes this popup, so the updater opens in a tab.
        chrome.tabs.create({ url: chrome.runtime.getURL("update.html") });
        window.close();
        return;
      }
      updateBtn.disabled = true;
      updateText.textContent = "Checking GitHub…";
      try {
        show(await checkForUpdate());
      } catch {
        updateText.textContent = "The check on GitHub failed. Try again later.";
      }
      updateBtn.disabled = false;
    });
  })
  .catch(() => {
    updateText.textContent =
      `Version ${version}. The update code failed to load. ` +
      "Install the newest version manually from GitHub.";
    updateBtn.hidden = true;
  });
