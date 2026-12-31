# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.4.1] - 2026-12-31

### Added
- Automated tests (Node's built-in test runner, no dependencies) for time formatting, CSV building and backup validation
- `Tests` workflow that runs the tests on every pull request and on pushes to `main`
- `package.json` with an `npm test` script
- Screenshot slot in the README (`docs/screenshot.png`)

### Changed
- Pure helper code moved from `js/app.js` into `js/core.js` so it can be tested; behavior is unchanged
- GitHub Pages workflow now uses `actions/checkout@v5` and `actions/configure-pages@v6`, which run on Node 24 and clear the Node.js 20 warning

## [0.4.0] - 2026-12-28

### Added
- Download backup: saves all tasks and history as a JSON file
- Restore from file, with a choice to replace current data or merge the backup into it
- Backups are validated and cleaned before use, so a damaged or hand-edited file cannot break the app
- "Last backup" date shown in the Backup and restore panel

## [0.3.0] - 2026-12-25

### Added
- Budget alert: when a running task reaches its budget, a banner appears with Finish task, Pause and Keep going
- Optional sound (three short beeps) and optional desktop notification when the tab is in the background
- The browser tab title shows "Time's up" until the alert is dismissed
- Alert settings and a Test alert button, remembered in the browser

### Changed
- The saved running timer now stores only the task, start time and date

## [0.2.0] - 2026-12-23

### Added
- Export CSV button on the Week tab: last 7 days, one row per day and task
- Columns for budget, spent and over-budget time, in minutes and in h:mm, plus a done flag
- Separator choice (comma or semicolon), preset from the browser's regional settings, so the file opens in columns in Excel
- UTF-8 byte order mark so accented task names display correctly in Excel
- Task names that start with `=`, `+`, `-` or `@` are escaped to prevent spreadsheet formula injection

## [0.1.0] - 2026-12-22

### Added
- Recurring tasks with minute budgets and weekday schedules
- Timer with progress ring, +5/−5 minute corrections, Done toggle
- Daily summary (budgeted, spent, leaked, reclaimed)
- Weekly chart and per-task leak table
- Light and dark themes
- Browser `localStorage` persistence
