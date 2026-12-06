# Gmail Anti-Distraction

A Chrome extension that blurs the subject lines in your Gmail inbox, so that you can sort email by sender and not get distracted by interesting subject lines.

## What it does

- Blurs the subject line and the preview text of every email in the Gmail list. The sender name stays visible.
- Puts an eye icon at the right end of each subject, next to the date. Click the open eye (tooltip: "Reveal subject line") to show the subject of that one email. All other subjects stay blurred, and the email stays closed. Click the closed eye (tooltip: "Hide subject line") to blur the subject again.
- Keeps the eye clear of Gmail's labels and quick action buttons. When you point at a row and Gmail shows Archive, Delete and the other quick actions, the eye moves to their left.
- Keeps a revealed subject visible while Gmail redraws the list. When you reload Gmail, all subjects are blurred again.
- Has an on/off switch: click the extension icon in the Chrome toolbar and use **Blur subject lines**. When you turn blurring on again, all subjects are blurred again.

The extension reads nothing from your email and sends no data anywhere. Its only permission is `storage`, which it uses to save the on/off setting.

## Install (developer mode)

1. Download this repository (**Code > Download ZIP**) and unzip it, or clone it with git.
2. In Chrome, go to `chrome://extensions`.
3. Turn on **Developer mode** (top-right corner).
4. Click **Load unpacked** and select the `extension` folder of this repository.
5. Open or reload https://mail.google.com.

To install a new version, replace the files, then click the reload icon on the extension's card in `chrome://extensions` and reload Gmail.

## Known limits of this prototype

- Gmail uses short internal class names (`tr.zA` for a list row, `.y6` for the subject, `.y2` for the preview text). If Google changes these names, the blur stops working until the extension is updated.
- When you open an email, Gmail shows its subject at the top of the email. The extension blurs only the list.
