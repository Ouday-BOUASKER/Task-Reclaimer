# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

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
