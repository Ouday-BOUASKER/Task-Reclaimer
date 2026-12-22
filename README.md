# Task-Reclaimer
The following is an application built to efficiently optimize our workflow. Its use case of practice is suitable for everyone: from regular people to professionals. Through the app, you'll be able to introduce your tasks, add new ones, set up their allocated time, manage their status, and wrap up by a synthesis on a daily and weekly basis.

Set a time budget for each recurring task, run a timer while you work, and see where your hours go.

Task Reclaimer compares **planned** time with **actual** time. Tasks that run over show up as *leaked* time. Tasks you finish under budget show up as *reclaimed* time. A weekly view ranks your tasks so you can see which ones keep running over.

## Features

- Recurring tasks with a minute budget and chosen weekdays
- One-click timer with a progress ring against the budget (survives a page reload)
- Manual +5 / −5 minute corrections and a Done toggle
- Daily summary: budgeted, spent, leaked, reclaimed
- Weekly view: budget vs. actual chart, biggest leak, per-task table
- Light and dark themes (follows your system setting)
- No build step, no dependencies, no account. Data stays in your browser (`localStorage`).

## Run it locally

Open `index.html` in a browser. Or serve the folder:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Deploy on GitHub Pages

1. Push this repository to GitHub.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **GitHub Actions**.
4. Push to `main`. The workflow in `.github/workflows/pages.yml` publishes the site.

## Project structure

```
index.html            page markup
css/styles.css        design tokens, layout, light and dark themes
js/app.js             state, timer, storage, views
.github/workflows/    GitHub Pages deployment
CHANGELOG.md          release history
```

## Data and privacy

Everything is stored in your browser's `localStorage` under the keys `tr.data` (tasks and history) and `tr.running` (the active timer). Clearing site data deletes it. There is no export yet; see the roadmap.

## Roadmap

- [ ] CSV export
- [ ] Reorder tasks
- [ ] Alert when a task reaches its budget
- [ ] Monthly trend view
- [ ] JSON backup and restore

## License

MIT. See [LICENSE](LICENSE).
