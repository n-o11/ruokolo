# Ruokolo

**Understand how your lifestyle affects your health.**

Ruokolo is a personal lifestyle and health journal. Compare habits, nutrition and everyday circumstances with symptoms, sleep and wellbeing, on the same day or later. These observations can suggest associations without establishing cause. No accounts. No cloud.

- Start with a few trackers and add food, meals, symptoms, sleep, activities or custom trackers as needed.
- Log plants, set personal challenges and review your journal in monthly or annual calendars.
- Use Insights to review tracker summaries and trends. Patterns compare same-day or delayed associations.
- Use the journal offline after the app finishes caching. Export JSON backups to move or recover your journal.

## Install and use

Open the app over HTTPS or run it locally using the commands below. In **Settings → Install & offline**, check the offline status and follow your browser's installation instructions. Once the app is cached, you can reopen it offline in the same browser profile.

Choose your interests or skip to start with four trackers. Add or edit trackers as your journal grows. On Today, swipe right on open space for the previous day and left for the next. You can also use the date or arrows. **Past entry** shows when you are backdating. Tap **Today** to return. Use **Add note** or **Mark reviewed** below the journal. **Day options** includes shortcuts for explicitly marking blank foods or symptoms absent.

Use **Settings → My trackers** to choose, pin and reorder trackers. **Calendar** shows one tracker at a time when you select it from **All entries**. Choose **Compare trackers** to see multiple rows.

Enable plant logging in Settings or start a plant challenge. **Add plants** saves each choice immediately for the displayed date. Use **Undo** to reverse the latest addition. Search by food or ingredient, including avocado, Maracuja, mushrooms, couscous and dark chocolate. For mixed products, select only ingredients you know. Ruokolo counts each distinct source once per period, including edible fungi. Tofu and soy count together. Coffee, tea, herbs and spices each count as whole sources.

For **Water intake**, answer **Drank enough?** with Yes or No. Tap the tracker name to record an amount if you want to. You can change either entry independently. Only measured amounts count toward water targets or averages.

Tap **Yes** or **No** directly beside a tracker. Tap the other answer to correct it, or use **Undo**. The tracker name opens details including **Unknown**. Travel & Routine is optional and entirely manual. Enable individual trackers in the catalogue. No location permissions are needed.

Open **Challenges** from Settings for your first challenge. Choose **New challenge** for a template or a custom habit. Link a habit to a journal tracker to compare it in **Insights → Patterns**. Manual check-ins stay in Challenges. Active challenges are available from the main navigation. **Daily meditation**, **Daily yoga** and new custom habits start on the selected date and count completed days without a reset. Choose **Fixed number of days** for a set duration, such as seven consecutive snack-free days. **Weekly target** starts a fresh count each Monday and keeps lifetime totals, targets met and previous weeks in Challenge history. Monthly and yearly targets remain available. Existing challenges keep their saved schedules. You can complete or undo simple daily challenges on Today or Challenges. Linked challenges share journal entries. When you link a disabled tracker you can choose to turn it on when you save. Leaving the switch off keeps your tracker settings unchanged.

In **Insights → Patterns**, choose two trackers and compare the same day or the following one, two or three days. For example, select **Caffeine-free** and **Fasting** to compare fasting durations directly. Switch to a rating like **Mood** to compare the counts for each rating. **Advanced comparison** lets you choose cutoffs, units and rating groups. **Advanced comparison → Include historical trackers** makes previously recorded, disabled trackers available. To compare two summaries over longer periods, open **Insights → Overview**, choose a period, open **Filter**, select a tracker and choose **Compare periods with**. The second period is the same number of days immediately before the first.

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
npx playwright install chromium firefox
npm run test:e2e
npm run build
npm run preview
```

The build writes to `build/`. Serve it over HTTP for local testing. For hosting under a subpath, set `BASE_PATH` to that path before building. Use a dedicated origin for the journal where possible.

## Privacy and backups

Journal records stay in your browser's IndexedDB. Browser storage can be cleared or evicted, and the same journal can be accessible to scripts on the same origin. Back up regularly from **Settings → Data & backups**. JSON restore previews the backup and replaces the journal only after confirmation. Export JSON to move between profiles, origins or devices. Treat JSON and CSV exports as private records. [Privacy](docs/privacy.md) · [Backup format](docs/backup-format.md)

## Interpretation

Ruokolo is a journal for personal reflection. It is not a medical diagnostic application. Patterns describe associations in recorded observations. Missing records, other habits and chance can affect the results. A comparison cannot establish cause and effect. [Patterns methodology](docs/patterns.md)

## License

Copyright © 2026 Ma kahi ʻē

Ruokolo is source-available and free for personal, non-commercial use under the [PolyForm Strict License 1.0.0](LICENSE). See the [complete official license](https://polyformproject.org/licenses/strict/1.0.0) for permitted uses, conditions and exceptions. Third-party components retain their own licenses. The production build includes the project license and the files listed in the [third-party notice index](static/THIRD-PARTY-NOTICES.md).
