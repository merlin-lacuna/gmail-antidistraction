# Gmail Anti-Distraction

A Chrome extension that blurs the subject lines in your Gmail inbox, so that you can sort email by sender and keep your attention on sorting.

## What it does

- Blurs the subject line and the preview text of every email in the Gmail list. The sender name stays visible.
- Puts a blue eye icon near the right end of each row. Click the open eye (tooltip: "Reveal subject line") to show the subject of that one email. All other subjects stay blurred, and the email stays closed. Click the closed eye (tooltip: "Hide subject line") to blur the subject again.
- Keeps the eye clear of Gmail's labels and quick action buttons. The eye is always just to the left of the place where Gmail shows Archive, Delete and the other quick actions, so it stays in one position when you point at a row. The extension measures this place the first time that you point at an email, and saves it.
- Keeps a revealed subject visible while Gmail redraws the list. When you reload Gmail, all subjects are blurred again.
- Has an on/off switch: click the extension icon in the Chrome toolbar and use **Blur subject lines**. When you turn blurring on again, all subjects are blurred again.

The extension works only inside your browser. It connects only to GitHub, to check for and download updates. It uses `storage` to save its settings, `alarms` to check for updates, and access to `mail.google.com` to blur the subjects and to reload Gmail after an update.

## Install (developer mode)

1. Download this repository (**Code > Download ZIP**) and unzip it, or clone it with git.
2. In Chrome, go to `chrome://extensions`.
3. Turn on **Developer mode** (top-right corner).
4. Click **Load unpacked** and select the `extension` folder of this repository.
5. Open or reload https://mail.google.com.

## Update

The extension checks GitHub for a new version every 6 hours. When one is available, its toolbar icon shows **NEW**.

1. Click the extension icon, then click **Update now**. The update page opens in a new tab.
2. Click **Update now** on that page.
3. The first time only: Chrome asks you to select a folder. Select the `extension` folder that you selected with **Load unpacked**, then allow Chrome to edit it.

The updater downloads the new files from GitHub into that folder, reloads the extension, and reloads your Gmail tabs. Later updates use the same folder. Chrome can ask you again to allow the edit.

Chrome protects the files of an extension from changes by the extension itself, so the updater needs your permission to write to the folder. It writes only to the folder whose `manifest.json` is the same file that Chrome loaded. Developer mode must stay on in `chrome://extensions`.

## Known limits of this prototype

- Gmail uses short internal class names (`tr.zA` for a list row, `.y6` for the subject, `.y2` for the preview text). If Google changes these names, the blur stops working until the extension is updated.
- When you open an email, Gmail shows its subject at the top of the email. The extension blurs only the list.
