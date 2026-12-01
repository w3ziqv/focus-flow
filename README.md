<div align="center">

# Focus Flow

**A Pomodoro timer for focused work and study.**

Set a timer, give the session a task, and take a break when it ends. Focus Flow runs in your browser and as a desktop app.

[Open Focus Flow](https://focusflow.ink) · [Install](#installation) · [Screenshots](#screenshots) · [Releases](https://github.com/w3ziqv/focus-flow/releases)

</div>

## Features

- **Focus sessions.** Set your focus time, short and long breaks, and daily goal. Save task presets and add a short checklist for the current session.
- **Sound and appearance.** Play rain, ocean recordings or generated noise. Choose a theme, turn on spoken cues or use reduced motion.
- **History and statistics.** Search past sessions, track your daily focus time and export your data. Use JSON for a full backup, or export to CSV, Markdown, iCalendar or PNG.
- **Study guides.** Read 48 practical guides with research references and notes on their limits. The app and guides are available in English, Polish, Spanish and Simplified Chinese.
- **Desktop controls.** Use the system tray and floating timer, or add your own local audio recordings.

## Screenshots

| Desktop | Mobile |
| --- | --- |
| ![Focus Flow timer on desktop](.github/assets/desktop.png) | ![Focus Flow timer on mobile](.github/assets/mobile.png) |

## Installation

**Web.** Open [focusflow.ink](https://focusflow.ink). To install it as an app, use your browser's install option where available. Once loaded, the web app can also run offline.

**Desktop.** Download an installer and `SHA256SUMS.txt` from the same [GitHub release](https://github.com/w3ziqv/focus-flow/releases/latest).

| Platform | Installer |
| --- | --- |
| Linux x86-64 | `.deb` or `.AppImage` |
| Windows x64 | `.exe` |
| macOS on Apple Silicon | `.dmg` (experimental) |

The installers are unsigned. Before updating, export a full JSON backup and copy your desktop data directory. See the [installation, backup and rollback guide](docs/INSTALL-UPDATE.md) for platform steps and checksum verification.

## Data and sync

The timer, history and settings work locally without an account. If you enable Google sync, it shares completed sessions, settings and goals across devices. The sync settings let you hide task names and checklists from the cloud. Running timers and custom recordings stay on each device. Direct device pairing is experimental. See [data protection](docs/SECURITY.md) for details.

## Development

Use Node.js 26.13.0 and npm 12.2.2. Firebase is optional for local development. See [`.env.example`](.env.example) for the available settings.

```sh
npm ci
npm run dev
```

```sh
npm run typecheck
npm run lint
npm run test:run
npm run build
```

For desktop development, install the pinned Rust toolchain from [`rust-toolchain.toml`](rust-toolchain.toml) and the [Tauri system prerequisites](https://v2.tauri.app/start/prerequisites/). Use `npm run desktop:dev` to run the app or `npm run desktop:build` to build installers.

[Roadmap](docs/ROADMAP.md) · [Guide sources](docs/GUIDE-CONTENT.md) · [Interface motion](docs/MOTION.md) · [Audio credits](public/sounds/SOUNDS.md) · [Report a vulnerability](SECURITY.md)

Focus Flow is maintained by [Mateusz Szostak](https://github.com/w3ziqv) and released under the [MIT license](LICENSE).
