import { checkForUpdate } from "./version-core.js";

const ALARM = "check-for-update";

// Check for a new version on GitHub when the extension starts and then
// every 6 hours.
chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create(ALARM, { delayInMinutes: 1, periodInMinutes: 360 });
  checkForUpdate().catch(() => {});
});

chrome.runtime.onStartup.addListener(() => {
  checkForUpdate().catch(() => {});
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM) checkForUpdate().catch(() => {});
});

// After the updater installs new files, it sets this flag and reloads the
// extension. The new version then reloads the open Gmail tabs, so that they
// use the new version at once.
chrome.storage.local.get({ reloadGmailAfterUpdate: false }, async (items) => {
  if (!items.reloadGmailAfterUpdate) return;
  await chrome.storage.local.set({ reloadGmailAfterUpdate: false });
  const tabs = await chrome.tabs.query({ url: "https://mail.google.com/*" });
  for (const tab of tabs) chrome.tabs.reload(tab.id);
  checkForUpdate().catch(() => {});
});
