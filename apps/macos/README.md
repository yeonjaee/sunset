# Sunset for Mac

Get a reminder before a model you use retires, even when Sunset is closed.

[Open Sunset Status](https://sunset-models.steve112531.chatgpt.site/) · [한국어](README.ko.md) · [日本語 · 简体中文 · Français](INSTALL.txt)

## Install Sunset

macOS 13 or later · Apple silicon and Intel

**Apple has not notarized Sunset.** The app uses an ad hoc signature. macOS may block it because Apple cannot verify the developer or check this copy for malicious software. If you’re unsure, use [Sunset Status](https://sunset-models.steve112531.chatgpt.site/) in your browser.

1. Find the version you want on [Sunset’s official releases page](https://github.com/yeonjaee/sunset/releases). Download **Sunset.dmg**. If there’s no installer yet, use the web version.
2. In Terminal, type `shasum -a 256` followed by a space. Drag the downloaded DMG into the window and press Return. Compare all 64 characters with the SHA-256 on that release. Stop if the value is missing or differs. A matching hash alone cannot establish that software is safe.
3. Open the DMG. Quit any running copy of Sunset, drag **Sunset** into **Applications**, then eject the disk image. Open Sunset from **Applications**.

### If macOS blocks the app

**Unknown developer or Apple can’t check for malicious software** · Dismiss the alert. Only if you trust the source and have verified this copy, open **System Settings → Privacy & Security**. Find the message for **Sunset**, click **Open Anyway**, then confirm **Open**. Authenticate if prompted.

**Damaged app, malware detected or a warning that the app will harm your Mac** · Stop. Do not open it or override the warning. Remove the download and [report the issue](https://github.com/yeonjaee/sunset/issues).

If the button is missing or your organization restricts installations, use the web version. Keep macOS security protections enabled. [Apple’s guide to opening apps safely](https://support.apple.com/en-us/102445)

**Switching from 0.2.4 or 0.2.5** · The private previews require GitHub access. Once the public release is available, replace the app manually once using the steps above. Keep the same macOS account and check your followed models, notifications and background sync after opening the new app.

## Follow your first model

1. Press **⌘F** to find a model by name or API ID.
2. Click the star next to the model. You’ll find it under **Following**.

Select a row to see the original notice and any suggested replacement. Open **Status ⓘ** for a guide to each label.

## Choose when to hear from Sunset

In **Settings**, turn on **Notify me about models I follow** and allow macOS notifications. Choose how many days in advance to receive reminders and what time they should arrive.

Turn on **Sync in the background** to keep checking after you quit. If macOS asks, allow Sunset in **Login Items**.

Sunset checks at login and once an hour while you’re signed in. If a provider moves or cancels a retirement, Sunset updates your reminders at the next sync.

If a check fails, you can still browse the last saved schedule.

## Update Sunset

A dot next to **Settings** means a new version is available. Compare versions, read the release notes and choose **Update** when you’re ready to restart. Sunset verifies the download and keeps your preferences and followed models.

Public releases check for updates without a GitHub sign-in. Keep Sunset in **Applications**. If background sync needs approval after an update, **Settings** will point you to **Login Items**.

## Source and license

Choose **Sunset → About Sunset** for the [AGPL-3.0-only license](../../LICENSE), notices and source link. For a public release, download **Sunset-source.zip** from the matching version’s [release page](https://github.com/yeonjaee/sunset/releases). Sunset comes without warranty.

[How we verify dates](../../docs/maintenance.md) · [Report a correction](../../CONTRIBUTING.md)

## Coding assistants

[Connect Sunset to Codex or Claude Code](MCP/README.md) to check model IDs and estimate when to start testing replacements. The local helper is available from version 0.4.0.
