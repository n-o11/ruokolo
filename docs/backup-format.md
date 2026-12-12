# Backup formats

A Ruokolo backup is UTF-8 JSON with the retained `format: "eatpattern-backup"` identifier, `formatVersion: 2`, the producing `appVersion`, an ISO `exportedAt` timestamp, and a `data` object. Version 1 backups from EatPattern restore with an empty saved-pattern list. Ruokolo writes backups in version 2.

Starting with v0.9.1, the optional top-level boolean `simpleWater` hides the advanced water quantity shortcuts when true. The main tile offers a check-off on unrecorded days regardless of this preference. The tracker rows retain their existing format. A water check-off is a positive daily observation with a text value of `Hydration goal completed`. Only numeric values contribute to intake measurements. Older versions can import the backup but do not understand the new check-off or snack-free assessment.

| Key | Contents |
| --- | --- |
| `trackers` | Default and custom tracker definitions, stable IDs, units, settings, and archive state |
| `dailyObservations` | Tracker/date records, explicit observation states, numeric values and units |
| `logEntries` | Repeat events with stable IDs, original names, food categories, meal details, and plant IDs |
| `days` | Daily notes and reviewed states |
| `groups`, `settings` | Group preferences, theme, onboarding, reminder settings and favourite plants |
| `plants`, `plantAliases` | Custom identities and user-defined names for canonical plants |
| `challenges`, `challengeProgress` | Definitions, historical rule revisions, pause periods and dated manual progress |
| `patterns` | Saved comparison names, tracker references, conditions, date range and offset settings |

Imports are capped at 128 MiB before the file is read. A synthetic ten-year journal with 182,650 daily observations across 50 trackers and 14,612 repeat entries used 63,046,417 bytes of formatted JSON for those tables. The cap allows about twice that measured payload, with room for tracker settings and other tables. There are no new per-field or record-count restrictions on valid historical formats. JSON and CSV files remain readable. Close other Ruokolo tabs before a restore or deletion. Writes are transactional, but other tabs may write again after completion.

The app validates record shapes, local dates, primary keys and references before changing IndexedDB. An explicit confirmation replaces all tables within one transaction. Failed transactions roll back. Backup files can contain private health and lifestyle information in readable form.

CSV exports provide separate analysis views. They preserve local dates and units, escape delimiters and quotes, and neutralise formulas in text fields. Use JSON for restoring journal data.
