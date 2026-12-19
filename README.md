# Ruokolo v0.10.0

**Understand how your lifestyle affects your health.**

Ruokolo is an English/German lifestyle and health journal for exploring associations between everyday habits, symptoms and wellbeing. It runs locally in your browser, without an account or cloud journal storage. Associations in personal observations do not establish cause and effect.

## Getting started

Choose a few interests, or continue with the included wellbeing trackers. Add other trackers later in **Settings → My trackers**. Record symptoms with Yes/No, select Energy, Mood and Stress directly, and add an optional note. **No symptoms today** fills only unanswered symptoms and offers Undo. Use the date, arrows or day swiping to correct earlier days.

The optional catalogue covers food and drinks, eating habits, substances, medication and supplements, activity, sleep, digital habits, connection, social contact, environmental factors, travel and abstinence. Social contact, weather, work and outdoor contexts use grouped inputs; their individual choices remain available in Patterns. Custom names and notes keep their original wording when switching language. Retired default trackers remain available with their existing history.

**Insights** opens on **Patterns**. Compare two trackers on the same day or one, two or three days later. The clearly labelled fictional example is separate from your journal. Advanced controls retain saved comparisons, thresholds and historical trackers. Overview shows coverage and the number of ratings or measurements behind a statistic. Current-month comparisons use elapsed days and the previous whole calendar month; an equal-length preceding comparison remains optional. Future days are not missing records.

**Calendar** provides monthly and annual histories, tracker comparisons and day details with editing and adjacent-day navigation. Set the week start in Settings. Existing weekly challenge schedules retain their saved boundaries.

Choose **Metric** or **US customary** directly in Settings, independently of language. Individual trackers can override display units. Water and walking support simple logging, personal targets and measured amounts. Editing a target retains the goal applicable to earlier answers. Recreational screen time stays separate from work/study time.

**Challenges → New challenge** offers standard templates and custom challenges. Standard templates keep their linked tracker and success rule; starting one enables its required tracker when needed. Custom challenges can use a chosen tracker or manual progress. Existing schedules, progress and completed periods remain available. Plant logging is optional and available independently of a challenge; an active plant challenge offers **Add plants** and progress. Different products from the same plant source count together, and edible fungi are included under Ruokolo's counting convention. Thirty is a challenge target, not a medical threshold.

**My garden** is optional: enable it in Settings and open it there or from Today. The Forest Garden grows on days with journal entries and can welcome five animal companions. Qualifying custom trackers count too. Companions share 50 sourced English/German knowledge articles, gradually available each week with previously unlocked articles always readable. Garden artwork and knowledge can be prepared for offline use. My gardens shows the growth stage you have actually reached, your next unlock progress and honestly labelled planned gardens. Tropical Garden and Japanese Garden are still in preparation.

Challenge progress and challenge-specific check-ins live on **Challenges**, while Today keeps direct journal tracking. Clickable tracker names carry a small chevron; their existing sourced explanations appear directly at the bottom of their details. **Settings → Help & FAQ** is available offline; **About Ruokolo** shows the app version. See the [v0.10.0 release notes](docs/releases/v0.10.0.md).

## Installation, offline use and updates

Open Ruokolo over HTTPS. **Settings → Install & offline** shows cache status and browser-specific installation guidance. After caching finishes, the app can reopen and record entries offline in the same browser profile. When an update is ready, finish editing and choose **Review update → Reload and update**. Updates preserve the journal; keep a backup before updating. Sharing Ruokolo shares its public application link, not journal contents.

## Privacy and backups

Journal records stay in your browser's IndexedDB. Browser storage can be cleared or evicted. Export backups regularly from **Settings → Data & backups**. JSON restore previews the file and replaces the journal only after confirmation; CSV is for analysis, not full restoration. Backups and exports may contain sensitive information. Keep them private.

Use the same browser profile and site address for an existing journal. Moving between profiles, origins or devices requires JSON export and restore. Older application versions may reject backups containing newer optional fields; keep an earlier backup if you need to downgrade.

[Privacy](docs/privacy.md) · [Backup format](docs/backup-format.md) · [Patterns methodology](docs/patterns.md)

## Development and verification

Use Node.js 22.12 or newer and npm.

```sh
npm ci
npm run dev
npm run check
npm test
npx playwright install chromium firefox
npm run test:e2e
```

The browser regression suite runs Chromium and Firefox by default. Set PLAYWRIGHT_BROWSER to chromium or firefox for a focused rerun. Synthetic test journals, logs and screenshots belong in the ignored test-results directory.

Build with BASE_PATH set to /ruokolo/ without its trailing slash, then run the preview server with the same setting. In PowerShell:

```powershell
$env:BASE_PATH='/ruokolo'
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

The static output is written to build/. Review the public beta locally at http://127.0.0.1:4173/ruokolo/. This journal is for personal reflection and does not provide diagnoses.

## License

Copyright © 2026 Ma kahi ʻē

Ruokolo is source-available and free for personal, non-commercial use under the [PolyForm Strict License 1.0.0](LICENSE). See the [complete official license](https://polyformproject.org/licenses/strict/1.0.0) for permitted uses, conditions and exceptions. Third-party components retain their own licenses. The production build includes the project license and the files listed in the [third-party notice index](static/THIRD-PARTY-NOTICES.md).
