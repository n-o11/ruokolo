# Backup formats

A Ruokolo backup is UTF-8 JSON with the retained `format: "eatpattern-backup"` identifier, `formatVersion: 2`, the producing `appVersion`, an ISO `exportedAt` timestamp, and a `data` object. Version 1 backups from EatPattern restore with an empty saved-pattern list. Ruokolo writes backups in version 2.

The optional top-level boolean `simpleWater` still hides the advanced water amount shortcuts. Earlier positive observations containing `Hydration goal completed` remain readable as earlier check-ins. They supply no measured amount.

In the v0.9.2 candidate, `days[].waterEnough` stores an optional boolean. True and false represent personal Yes and No answers. Omission means there is no answer. Measurements remain in `dailyObservations`. The day notes CSV includes `enough_water`. The JSON validator also accepts the new `auto` condition on measured and rating trackers in saved patterns. Previously saved cutoff and rating choices retain their meaning. Older readers with strict validators may reject files using these additions. Keep a backup made before updating if you need to return to an earlier build.

Travel & Routine uses the existing tracker and observation records. An older journal can display the new catalogue choices without rewriting stored preferences. Backups containing the new travel group may be rejected by earlier builds that do not recognise the group. Keep a pre-update export if you need to return to an older version.

| Key | Contents |
| --- | --- |
| `trackers` | Default and custom tracker definitions, stable IDs, units, settings, and archive state |
| `dailyObservations` | Tracker/date records, explicit observation states, numeric values and units |
| `logEntries` | Repeat events with stable IDs, original names, food categories, meal details, and plant IDs |
| `days` | Daily notes, reviews and optional personal water answers |
| `groups`, `settings` | Group preferences, theme, onboarding, reminder settings and favourite plants |
| `plants`, `plantAliases` | Custom identities and user-defined names for canonical plants |
| `challenges`, `challengeProgress` | Definitions, historical rule revisions, pause periods and dated manual progress |
| `patterns` | Saved comparison names, tracker references, conditions, date range and offset settings |

Imports are capped at 128 MiB before the file is read. A synthetic ten-year journal with 182,650 daily observations across 50 trackers and 14,612 repeat entries used 63,046,417 bytes of formatted JSON for those tables. The cap allows about twice that measured payload, with room for tracker settings and other tables. There are no new per-field or record-count restrictions on valid historical formats. JSON and CSV files remain readable. Close other Ruokolo tabs before a restore or deletion. Writes are transactional, but other tabs may write again after completion.

The app validates record shapes, local dates, primary keys and references before changing IndexedDB. An explicit confirmation replaces all tables within one transaction. Failed transactions roll back. Backup files can contain private health and lifestyle information in readable form.

CSV exports provide separate analysis views. They preserve local dates and units, escape delimiters and quotes, and neutralise formulas in text fields. Use JSON for restoring journal data.

## Plant catalogue compatibility

The v0.9.2 candidate retains the v0.9.1 database and JSON formats. Bundled sources keep their IDs. Custom plants, aliases, favourites and historical food links stay in place. Search normalization is separate from stored alias keys. The catalogue adds source IDs and the categories Fungi and Other. Older readers may reject a backup that references these new values. Keep a pre-upgrade export if you plan to use an older version.

## v0.9.3 compatibility

The JSON format remains version 2. v0.9.3 adds optional language, icon, unit-system and week-start preferences, tracker display units and personal goals. Existing IDs and historical grouped selections remain stored separately; the interface groups related choices without rewriting their records. Retired default choices, including Regular medication, remain in backups.

Database upgrades from v0.9.2 map three-level energy and stress ratings to matching five-level labels and update saved rating criteria once. Backup imports apply the same conversion. Explicit unknown answers, notes, zero measurements, challenge history and earlier personal water answers remain intact. New backups may contain optional fields rejected by older app versions; keep a pre-upgrade backup for downgrades.

## v0.10.0 compatibility

The JSON format remains version 2. Optional Garden preferences store stable garden/companion IDs, earned progression, reviewed availability and article reading progress; artwork is not embedded in backups. Older backups remain importable. Existing journal rows, personal tracker names, archived records and explicit tracker opt-outs are preserved. Garden use is optional and does not change the journal format or require a new account. Older application versions may reject newly added optional fields; retain an earlier backup if you need to downgrade.
