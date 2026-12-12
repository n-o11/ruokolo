# Ruokolo — Eat. Feel. Discover.

**Understand how you eat, live and feel.**

Ruokolo is a personal food, habits and wellbeing journal for people who want to record daily routines and explore how they vary together. No calorie counting. No accounts. No cloud.

- Start with a few trackers and add food, meals, symptoms, sleep, activities or custom trackers as needed.
- Log plants, set personal challenges and review your journal in monthly or annual calendars.
- Use Insights to review tracker summaries and trends. Patterns compare same-day or delayed associations.
- Use the journal offline after the app finishes caching. Export JSON backups to move or recover your journal.

## Screenshots

<img src="docs/screenshots/onboarding.png" alt="Choose interests on first launch" width="230"> <img src="docs/screenshots/today.png" alt="Log daily food habits on Today" width="230"> <img src="docs/screenshots/insights.png" alt="Insights shows recorded days and distinguishes missing entries" width="230">

[Calendar](docs/screenshots/calendar.png) · [Patterns](docs/screenshots/patterns.png) · [Dark mode](docs/screenshots/dark.png)

The screenshots use synthetic journal data.

## Install and use

Open the app over HTTPS or run it locally using the commands below. In **Settings → Install**, check the offline status and follow your browser's installation instructions. Once the app is cached, you can reopen it offline in the same browser profile.

Choose your interests or skip to start with four trackers. Add or edit trackers as your journal grows. Use **Review day** to leave a note or mark the day reviewed. Confirm absence explicitly when you want to record it.

For **Water intake**, tap **Complete goal** on Today or use the tile menu to record an amount. A check-off leaves the quantity blank and does not count toward a measured minimum.

Open **Challenges** from Settings to choose a template or create a goal. **Snack-free days** starts with seven consecutive days. Choose a calendar schedule to reset progress each week, month or year, or choose an ongoing habit to keep tracking without a reset. You can complete or undo simple daily challenges on Today or Challenges. Linked challenges share journal entries, even if the tracker is disabled.

When an update is ready, save any open edits, then choose **Review update** and **Reload and update**. Keep using the same browser profile and site address to access your existing journal.

## Local development

Use Node.js 22.12 or newer and npm.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. To run the checks and build the static application:

```sh
npm run check
npm test
npx playwright install chromium
npm run test:e2e
npm run build
npm run preview
```

The build writes to `build/`. Serve it over HTTP for local testing. For hosting under a subpath, set `BASE_PATH` to that path before building. Use a dedicated origin for the journal where possible.

## Privacy and backups

Journal records stay in your browser's IndexedDB. Browser storage can be cleared or evicted, and the same journal can be accessible to scripts on the same origin. Back up regularly from **Settings → Data**. JSON restore previews the backup and replaces the journal only after confirmation. Export JSON to move between profiles, origins or devices. Treat JSON and CSV exports as private records. [Privacy](docs/privacy.md) · [Backup format](docs/backup-format.md)

## Interpretation

Ruokolo is a journal for personal reflection. It is not a medical diagnostic application. Patterns describe associations in recorded observations. Missing records, other habits and chance can affect the results. A comparison cannot establish cause and effect. [Patterns methodology](docs/patterns.md)

## License

Copyright © 2026 Ma kahi ʻē

Ruokolo is source-available and free for personal, non-commercial use under the [PolyForm Strict License 1.0.0](LICENSE). See the [complete official license](https://polyformproject.org/licenses/strict/1.0.0) for permitted uses, conditions and exceptions. Third-party components retain their own licenses. The production build includes the project license and the files listed in the [third-party notice index](static/THIRD-PARTY-NOTICES.md).
