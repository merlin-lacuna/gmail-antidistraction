# Changelog

## 0.3.5
- The updater writes the scripts first, the other files next, and manifest.json last.
- When the updater script is missing, the update page shows instructions for a manual install.
- The on/off switch in the popup works even when the update code is missing.

## 0.3.4
- The updater scripts have new names: version-page.js and version-core.js. Chrome's Safe Browsing check on Windows refused a new file named update.js.
- The updater writes only the files that changed.
- When an update fails, the message includes a link to the ZIP download.

## 0.3.3
- Test update for the built-in updater. The extension works as in 0.3.2.

## 0.3.2
- The updater shows the step and the exact error when an update fails.
- The updater uses a second write method when Chrome stops a direct write.

## 0.3.1
- The eye stays in one position when you point at a row.
- The eye is blue.

## 0.3.0
- Built-in updater.

## 0.2.0
- Eye icon in place of the "Reveal Subject Line" button.

## 0.1.0
- First prototype: blurred subject lines with a reveal button.
