<div align="center">

# Focus Flow

A Pomodoro timer for the web and desktop. Work offline, keep a checklist beside the clock and see how you spent your week. No account required.

[Open Focus Flow](https://focusflow.ink) · [Install](#installation) · [Screenshots](#screenshots) · [Run locally](#development)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/desktop-dark.webp">
  <img src=".github/assets/desktop.webp" alt="Focus Flow with a 25-minute timer above a mountain lake, a task field and controls for sound and focus mode" width="100%">
</picture>

## Your first session

1. Choose a task preset, type your own task or go straight to **Start**. You can add up to three steps to the checklist.
2. Focus for 25 minutes, then take a 5-minute break. After four rounds, take a 15-minute break. Change these defaults in **Timer settings**.
3. Open **Statistics** and select a day on the activity calendar to see its sessions.

The default shortcuts are <kbd>Space</kbd> to start or pause, <kbd>R</kbd> to reset and <kbd>F</kbd> for focus mode. The question mark in the header opens a short tour.

## What's new in 4.0

- **Timer.** The app opens on the clock. Choose a daytime or moonlit landscape, or turn the background off in **App settings → Theme**. Play rain, waves or generated noise from **Sound settings**.
- **Session history.** Compare 7 or 30 days of focus time, search the session log and preview a weekly PNG. Task names stay hidden on the image unless you include them.
- **Guides.** Search 48 articles offline, check reading times and save articles for later. The app and guides are available in English, Polish, Spanish and Simplified Chinese.
- **Session recovery.** If you pause in another tab or reload the page, the timer keeps your remaining time. A completed session counts once across tabs.

## Screenshots

| Timer in Polish | Statistics with sample sessions | Guides |
| --- | --- | --- |
| ![Timer with focus and break controls in Polish](.github/assets/mobile.webp) | ![Seven days of focus time and session totals](.github/assets/mobile-stats.webp) | ![Guide search, saved articles and topics](.github/assets/mobile-guides.webp) |

[Daytime desktop view](.github/assets/desktop.webp) · [Nighttime desktop view](.github/assets/desktop-dark.webp)

## Installation

**Web.** Open [focusflow.ink](https://focusflow.ink) online once so the app can save its offline files. Use your browser's install option if available. On iPhone or iPad, choose **Share → Add to Home Screen** in Safari.

**Desktop.** The desktop app adds a system tray, a floating timer and support for local audio files. Download the installer and `SHA256SUMS.txt` from the same [GitHub release](https://github.com/w3ziqv/focus-flow/releases/latest). Check the release version before installing. The source on `main` may be newer.

| Platform | Installer |
| --- | --- |
| Linux x86-64 | `.deb` or `.AppImage` |
| Windows x64 | `.exe` |
| macOS on Apple Silicon | `.dmg` (experimental) |

**Installers are unsigned.** Before updating, export a JSON backup and copy your desktop data directory, including any custom recordings. See the [installation and rollback guide](docs/INSTALL-UPDATE.md) for file locations and checksum verification.

## Data and sync

- **Backups.** Open **Export backup → Full JSON Backup** to save your history, settings and presets. Use **Import backup** to restore a JSON file. You can also export the session log as CSV, Markdown or iCalendar.
- **Optional sync.** Sign in with Google to sync completed sessions, settings and goals. You can exclude task names and checklists from cloud sync. Direct device pairing is experimental.
- **Local data.** Running timers and custom recordings stay on each device when you sync. Guide bookmarks stay on the device and are excluded from JSON backups. See [data protection](docs/SECURITY.md) for details.

## Development

Use Node.js 26.13.0 and npm 12.2.2. The local timer works without Firebase.

```sh
git clone https://github.com/w3ziqv/focus-flow.git
cd focus-flow
npm ci
npm run dev
```

Open the local URL printed by Vite. The [contributor guide](CONTRIBUTING.md) covers tests, desktop prerequisites and the project structure.

[Documentation](docs/README.md) · [Roadmap](docs/ROADMAP.md) · [Report a vulnerability](SECURITY.md) · [Releases](https://github.com/w3ziqv/focus-flow/releases)

Maintained by [Mateusz Szostak](https://github.com/w3ziqv) under the [MIT license](LICENSE).
