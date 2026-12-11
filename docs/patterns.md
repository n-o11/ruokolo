# Ruokolo Patterns

Patterns is an optional section of Insights. The first tracker defines two groups. For occurrence trackers, those groups are recorded Yes and confirmed No. For measurements or ratings, the groups are valid records that meet the selected condition and valid records outside it. The outcome is evaluated as a reported occurrence or a match to its selected condition.

## How days are compared

- For offset n, pair date D for the first tracker with D+n for the outcome. Both dates must be inside the period and on or before today. A timezone change does not move a stored local calendar date. Same-day comparisons give no order within the day.
- The last 30 or 90 days include today. The six-month and one-year options start at the corresponding calendar date, clamped to the last day of the month when needed. All time begins on the earliest recorded journal day. Custom dates are inclusive.
- Positive repeat entries and linked food categories can establish occurrence. Calendar marks a positive record paired with explicit negative evidence with ±. Patterns excludes the unresolved conflict. For abstinence, an explicit negative and evidence against abstinence both qualify as negative, while unresolved ingredient evidence remains uncertain. Multiple entries contribute at most one comparison per date. Conflicting states, unknown entries and absent records are excluded. Explicit negatives establish absence. Dietary comparisons use the existing dietary assessment, including confirmed contradictions and ingredient uncertainty.
- Numeric and rating conditions use day-level records. The app preserves zero, converts recognized compatible units and excludes incompatible units and incomplete historical values. Thresholds belong to the comparison. They do not update a tracker or define a health target.
- Each percentage is the number of matching outcome days divided by evaluable day pairs in that group. Coverage includes excluded date pairs that fit inside the period. Rates, comparison bars and percentage-point differences appear once both groups contain at least ten pairs. Smaller groups show raw counts. This rule controls presentation and does not establish significance.
- Comparisons are descriptive. Coincidence, other habits, pre-existing symptoms and factors the journal does not measure can explain observed differences.

Saved patterns keep the inputs only. They recalculate when observations change and travel with JSON backups. Removing a saved pattern leaves its source journal records available.

## Storage and compatibility

Ruokolo keeps the `eatpattern` IndexedDB name for compatibility. Saved comparisons are stored in the `patterns` table. Installing on a different origin starts with a separate database. Use JSON backup and restore to move your journal. A different path on the same origin shares data while retaining a separate installation and cache scope.

