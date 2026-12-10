# Contributing to Focus Flow

## Run the app locally

Use Node.js 26.13.0 and npm 12.2.2, as specified by [`.node-version`](.node-version)
and [`package.json`](package.json).

```sh
npm ci
npm run dev
```

The timer runs locally without Firebase. For cloud-related changes, use
[`.env.example`](.env.example) and a test project; never commit credentials or
personal backups.

For desktop work, install the [pinned Rust toolchain](rust-toolchain.toml) and the
[Tauri prerequisites](https://v2.tauri.app/start/prerequisites/). Use
`npm run desktop:dev` to run the native app and `npm run desktop:build` to build
installers. `npm run build:desktop` builds the frontend only.

## Find the right code

| Path | What belongs there |
| --- | --- |
| [`src/app/`](src/app/) | App shell, navigation, onboarding and app-wide dialogs |
| [`src/views/`](src/views/) | Timer, statistics and guide screens |
| [`src/features/`](src/features/) | Feature components and hooks, grouped by function |
| [`src/domain/`](src/domain/) | Domain logic, such as calendar and session statistics |
| [`src/lib/`](src/lib/) | Shared logic, platform integrations and localization |
| [`src/ui/`](src/ui/) and [`src/design/`](src/design/) | UI primitives, motion and design tokens |
| [`src-tauri/`](src-tauri/) | Rust code, native configuration and packaging |
| [`scripts/`](scripts/) and [`.github/workflows/`](.github/workflows/) | Validation scripts and CI workflows |

## Check your change

```sh
npm run typecheck
npm run lint
npm run test:run
npm run build
```

Add the checks that fit your change: `test:ui-interactions` and `test:a11y` for
interactive UI, `test:web-offline` for PWA changes, and `test:rules` for Firestore
rules. See [the workflow files](.github/workflows/) for CI setup and browser or
emulator prerequisites.

In your pull request, say what changed, how you verified it, and what you could
not verify. For changes to sync, storage or backups, explain how existing data
and older backups are handled. Report vulnerabilities privately as described in
[SECURITY.md](SECURITY.md).

Use English for project material. Preserve the supported UI languages and see
[the project instructions](AGENTS.md) for copy and localization conventions.
