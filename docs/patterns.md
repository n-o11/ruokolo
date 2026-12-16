# Ruokolo Patterns

In **Insights → Patterns**, compare observations on the same day or one, two or three local dates apart. A challenge linked to a tracker uses the same journal evidence. Manual check-ins stay separate. Travel & Routine trackers are off by default, individually selectable and never inferred from location or each other.

## Choosing a comparison

Choose two trackers, a timing and a period. No other setup is needed.

- The first tracker defines two groups. Yes and No answers form the groups for a yes/no tracker. For measured or rated values, Ruokolo sorts the first readings from usable pairs and splits them as evenly as possible without separating identical values. If two splits are equally balanced it uses the lower cutoff. The group labels show the dividing value. If all readings are identical, only one group has records.
- For a yes/no outcome, the result shows how often Yes was recorded in each group. For amounts and durations, it shows the average, median and range, with the middle half shown once both groups have ten days. The middle half spans the 25th to 75th percentiles, interpolated between adjacent sorted readings. Both average bars use the same scale. Only compatible measured values count, including measured zero. A personal water answer supplies no amount.
- For ratings, compare how often each label appears. Labels retain their order. The finding describes the most common ratings and identifies ties.
- **Advanced comparison** lets you choose cutoffs and units or select particular ratings. Conditions on the outcome compare how often each group meets that condition. Existing saved conditions continue to apply. An automatic split recalculates for each time delay and whenever the usable records change.

## How days are compared

- For a delay of two days, for example, compare Monday’s first tracker with Wednesday’s outcome. Both dates must be inside the period and on or before today. A timezone change does not move a stored local calendar date. Same-day comparisons give no order within the day.
- The last 30 or 90 days include today. The six-month and one-year options start at the corresponding calendar date, clamped to the last day of the month when needed. All time begins on the earliest recorded journal day. Custom dates are inclusive.
- Positive repeat entries and linked food categories can establish occurrence. Calendar marks a positive record paired with explicit negative evidence with ±. Patterns excludes the unresolved conflict. For abstinence, an explicit negative and evidence against abstinence both qualify as negative, while unresolved ingredient evidence remains uncertain. Multiple entries contribute at most one comparison per date. Conflicting states, unknown entries and absent records are excluded. Explicit negatives establish absence. Dietary comparisons use the existing dietary assessment, including confirmed contradictions and ingredient uncertainty.
- Numeric and rating conditions use day-level records. The app preserves zero, converts recognized compatible units and excludes incompatible units and incomplete historical values. Thresholds belong to the comparison. They do not update a tracker or define a health target.
- Each percentage is the number of matching outcome days divided by evaluable day pairs in that group. Coverage includes excluded date pairs that fit inside the period. Rates, comparison bars and percentage-point differences appear once both groups contain at least ten pairs. Smaller groups show raw counts. This rule controls presentation and does not establish significance.
- Comparisons are descriptive. Coincidence, other habits, pre-existing symptoms and factors the journal does not measure can explain observed differences.

## Longer periods

In **Insights → Overview**, choose a period and open **Filter**. Select a tracker, then choose a second under **Compare periods with**. The two summaries are shown for that range and for the immediately preceding range of equal length. For example, 1–30 November is paired with 2–31 October. All time has no preceding range. Use **Trends** to explore the course over time.

Each tracker has its own coverage. Averages use the displayed measurement series and unit. Water check-ins without quantities stay separate from measured amounts. The most recent 30 presence marks use large dots for Yes, dashes for No, small dots for gaps, question marks for unknown days and ± for conflicts. These summaries describe changes over time. They do not pair observations or estimate an effect.

## Saved patterns

Saved patterns keep the inputs only. They recalculate when observations change and travel with JSON backups. Removing a saved pattern leaves its source journal records available.

## Storage and compatibility

Ruokolo keeps the `eatpattern` IndexedDB name for compatibility. Saved comparisons are stored in the `patterns` table. Installing on a different origin starts with a separate database. Use JSON backup and restore to move your journal. A different path on the same origin shares data while retaining a separate installation and cache scope.

