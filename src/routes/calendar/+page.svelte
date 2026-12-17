<script lang="ts">
 import { ordinaryTrackers } from "$lib/domain/grouped-input";
 import { unitSystem } from "$lib/i18n";
 import { preferredUnit } from "$lib/domain/units";
  import TrackerGlyph from '$lib/ui/TrackerGlyph.svelte';
  import { weekStart, locale, translate as t, formatNumber } from '$lib/i18n';
  import { displayName } from '$lib/presentation';
  import { setContext } from 'svelte';
  import DayReview from '$lib/ui/DayReview.svelte';
  import { ratingLabels } from '$lib/domain/tracker-input';
  let review = $state<import('$lib/domain/local-date').LocalDate>();
  let reviewTracker = $state<string>();
  setContext('review-day', (date: import('$lib/domain/local-date').LocalDate, trackerId?: string) => { review = date; reviewTracker = trackerId; });

  import { resolve } from '$app/paths';
  import { journalFragment } from '$lib/domain/journal-navigation';
  import { historicalTrackers, summarizeTracker, trackerDay, displayNumber } from '$lib/domain/analytics';
  import { journalGroupName } from '$lib/domain/daily';
  import { parseLocalDate, type LocalDate } from '$lib/domain/local-date';
  import { buckets, calendarDays, formatDate, monthAt, weekday, yearAt } from '$lib/domain/periods';
  import DayMark from '$lib/ui/analytics/DayMark.svelte';
  import Legend from '$lib/ui/analytics/Legend.svelte';
  import ValueMetrics from '$lib/ui/analytics/ValueMetrics.svelte';
  import { useJournal } from '$lib/ui/journal.svelte';
  import { CalendarDays, ChevronLeft, ChevronRight, trackerIcon } from '$lib/ui/icons';

  const journal = useJournal();
  let weekdays = $derived(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].slice($weekStart).concat(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].slice(0,$weekStart)));
  let filter = $state('');

  export const snapshot = {
    capture: () => ({ anchor, view, filter, annualId, choices, compact, hideHeadings, annualMatrix }),
    restore: (state: {anchor?: LocalDate; view: 'month' | 'annual' | 'matrix'; filter: string;
      annualId: string; choices?: string[]; compact: boolean; hideHeadings: boolean; annualMatrix: boolean}) => {
      ({ anchor, view, filter, annualId, choices, compact, hideHeadings, annualMatrix } = state);
    }
  };
  let view = $state<'month' | 'annual' | 'matrix'>('month');
  let anchor = $state<LocalDate>();
  let choices = $state<string[]>();
  let annualId = $state('');
  let compact = $state(false);
  let hideHeadings = $state(false);
  let annualMatrix = $state(false);
  let date = $derived(anchor ?? journal.today);
  let month = $derived(date ? monthAt(date) : undefined);
  let yearNumber = $derived(date ? Number(date.slice(0, 4)) : 0);
  let year = $derived(date ? yearAt(yearNumber) : undefined);
  let dates = $derived(month ? [...calendarDays(month)] : []);
  let options = $derived(journal.data ? historicalTrackers(ordinaryTrackers(journal.data.trackers), journal.data.history, journal.data.groups) : []);
  let tracker = $derived(options.find(item => item.id === filter));
  let selected = $derived(choices ?? options.filter((tracker) => tracker.enabled && !tracker.archived).map(({ id }) => id));
  let rows = $derived(options.filter(({ id }) => selected.includes(id)));
  let annualTracker = $derived(options.find(({ id }) => id === annualId) ?? options[0]);

  function move(direction: 1 | -1) {
    if (!date) return;
    if (view === 'annual') anchor = yearAt(yearNumber + direction).start;
    else anchor = monthAt(date, direction).start;
  }

  function toggle(id: string) {
    choices = selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id];
  }

  function chooseMonth(value: string) {
    try { anchor = parseLocalDate(value + '-01'); } catch { /* incomplete month input */ }
  }

  function chooseYear(value: number) {
    if (Number.isInteger(value) && value >= 1 && value <= 9999) anchor = yearAt(value).start;
  }
</script>

<svelte:head><title>{t("Calendar · Ruokolo", $locale)}</title></svelte:head>
<div class="section-heading">
  <h1>{t("Calendar", $locale)}</h1>
  <select aria-label={t("Calendar view", $locale)} class="view-select" bind:value={view}>
    <option value="month">{t("Month", $locale)}</option>
    <option value="annual">{t("Year", $locale)}</option>
    <option value="matrix">{t("Compare trackers", $locale)}</option>
  </select>
</div>

{#if journal.error}
  <p role="alert">{t("Your calendar could not be loaded.", $locale)}</p>
{:else if journal.data && journal.today && month && year}
  {@const { history, groups } = journal.data}
  {@const today = journal.today}
  <section class="journal-panel calendar" class:expanded={view !== 'month'}>
    <div class="date-line">
      {#if view === 'annual'}
        <input aria-label={t("Jump to year", $locale)} type="number" min="1" max="9999" step="1" value={yearNumber}
          onchange={(event) => chooseYear(event.currentTarget.valueAsNumber)} />
      {:else}
        <label class="date-picker">{formatDate(month.start, { month: 'long', year: 'numeric' })} <CalendarDays size={16}/>
          <input type="month" aria-label={t("Jump to month", $locale)} value={month.start.slice(0, 7)} onchange={(event) => chooseMonth(event.currentTarget.value)} />
        </label>
      {/if}
      {#if view === 'annual' ? today.slice(0,4) !== String(yearNumber) : today.slice(0,7) !== month.start.slice(0,7)}
        <button type="button" class="text-button" onclick={() => { anchor = today; }}>{t("Today", $locale)}</button>
      {/if}
      <button class="icon-button" disabled={view === 'annual' ? yearNumber === 1 : month.start === '0001-01-01'}
        aria-label={view === 'annual' ? t("Previous year", $locale) : t("Previous month", $locale)} onclick={() => move(-1)}><ChevronLeft size={20} /></button>
      <button class="icon-button" disabled={view === 'annual' ? yearNumber === 9999 : month.start === '9999-12-01'}
        aria-label={view === 'annual' ? t("Next year", $locale) : t("Next month", $locale)} onclick={() => move(1)}><ChevronRight size={20} /></button>
    </div>
    {#if view === 'matrix'}
      <label class="inline-field"><input type="checkbox" bind:checked={compact} /> {t("Compact matrix", $locale)}</label>
      {#if compact}<label class="inline-field"><input type="checkbox" bind:checked={hideHeadings} /> {t("Hide group headings", $locale)}</label>{/if}
    {/if}

    {#if view === 'month'}
      <select aria-label={t("Tracker history", $locale)} class="history-filter" bind:value={filter}>
        <option value="">{t("All entries", $locale)}</option>
        {#each groups as group}{@const rows=options.filter(item=>item.groupId===group.id)}{#if rows.length}<optgroup label={displayName(group,$locale)}>{#each rows as item}<option value={item.id}>{displayName(item,$locale)}{item.archived?t(' (archived)',$locale):''}</option>{/each}</optgroup>{/if}{/each}
      </select>
      <div class="month-grid" aria-label={t("Calendar month", $locale)} role="group">
        {#each weekdays as name, index}<span class="weekday" class:weekend={(index + $weekStart) % 7 >= 5}>{name}</span>{/each}
        {#each Array((weekday(month.start) - $weekStart + 7) % 7) as _}<span aria-hidden="true"></span>{/each}
        {#each dates as day (day)}
          {@const record = history.get(day)}
          {@const recorded = (record?.observations.length ?? 0) + (record?.events.length ?? 0)}
          {@const status = day > today ? t("Future date", $locale) :
            [recorded ? recorded + t(" records", $locale) : t("Not recorded", $locale), record?.details?.note ? t("Day note", $locale) : ''].filter(Boolean).join(' · ')}
          {#if tracker}
            <DayMark date={day} {tracker} current={day === today} numbered cell={trackerDay(history, tracker, day, today)} />
          {:else if day > today}
            <span class="month-day future" class:weekend={weekday(day) >= 5} aria-label={formatDate(day) + ' · ' + status}><span>{Number(day.slice(-2))}</span><small aria-hidden="true">◌</small></span>
          {:else}
            <a class="month-day" class:current={day === today} class:has-record={recorded > 0} class:weekend={weekday(day) >= 5}
              aria-current={day === today ? 'date' : undefined}
              aria-label={formatDate(day) + ' · ' + status} href={resolve('/') + journalFragment(day)} onclick={(event) => { event.preventDefault(); review = day; reviewTracker = undefined; }}>
              <span>{Number(day.slice(-2))}</span>
              <small aria-hidden="true">{recorded ? '▣' : record?.details?.note ? '' : '—'}{record?.details?.note ? ' ✎' : ''}</small>
            </a>
          {/if}
        {/each}
      </div>
      {#if tracker}
        {#if tracker.kind === 'rating' || tracker.kind === 'severity'}<div class="actions" aria-label={t("Rating legend", $locale)}>{#each ratingLabels(tracker) as label, index}<span class="rating-key" data-level={index + 1}>{tracker.id==='menstruation:period-bleeding' && label==='Light' && $locale==='de'?'Leicht':t(label,$locale)}</span>{/each}</div>{/if}
        {@const totals = summarizeTracker(history, tracker, month, today)}
        <p class="journal-key">{t("✓ Yes · ✕ No · ? Unknown · — Not recorded · ◌ Future", $locale)}</p>
        {#if tracker.kind === 'presence'}
          {@const conflicts = dates.filter(day => trackerDay(history, tracker, day, today).conflicting).length}
          <strong>{displayName(tracker, $locale)} · {totals.positive - conflicts} {t("Yes in", $locale)} {totals.positive + totals.negative - conflicts} {t("confirmed days", $locale)}</strong>
          {#if conflicts}<span> · {conflicts} {t("conflicting", $locale)}</span>{/if}
        {:else}
          <strong>{displayName(tracker, $locale)} · {totals.observed} {t("of", $locale)} {totals.days} {t("days recorded", $locale)}</strong>
        {/if}
        <p class="journal-key">{#if tracker.kind === 'presence'}{totals.negative} {t("No ·", $locale)}{/if}{totals.unknown} {t("unknown ·", $locale)} {totals.missing} {t("without an entry", $locale)}</p>
      {:else}
        <p class="journal-key">{t("▣ Journal entry · ✎ Note · — Not recorded · ◌ Future", $locale)}</p>
      {/if}
    {:else if view === 'matrix'}
      <details class="journal-picker">
        <summary>{t("Select trackers", $locale)} <span>({rows.length})</span></summary>
        <div class="actions">
          <button type="button" onclick={() => { choices = options.filter((tracker) => tracker.enabled && !tracker.archived).map(({ id }) => id); }}>{t("Use enabled trackers", $locale)}</button>
          <button type="button" onclick={() => { choices = []; }}>{t("Clear selection", $locale)}</button>
        </div>
        <div class="journal-choices">
          {#each options as tracker (tracker.id)}
            <label class="inline-field"><input type="checkbox" checked={selected.includes(tracker.id)} onchange={() => toggle(tracker.id)} />
              {displayName(tracker, $locale)}{tracker.archived ? t(" (archived)", $locale) : ''}</label>
          {/each}
        </div>
      </details>
      <Legend />
      {#if rows.length}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex (keyboard users can scroll the matrix region) -->
        <div class="matrix-scroll" class:compact role="region" aria-label={t("Scrollable tracker matrix", $locale)} tabindex="0">
          <table class="matrix">
            <caption class="sr-only">{t("Daily tracker observations for", $locale)} {formatDate(month.start, { month: 'long', year: 'numeric' })}</caption>
            <thead><tr><th scope="col">{t("Tracker", $locale)}</th>
              {#each dates as day (day)}<th scope="col" class:weekend={weekday(day) >= 5} aria-label={formatDate(day)}>{Number(day.slice(-2))}</th>{/each}
              <th scope="col" class="matrix-total">{t("Monthly total", $locale)}</th>
            </tr></thead>
            {#each groups as group (group.id)}
              {@const trackers = rows.filter(({ groupId }) => groupId === group.id)}
              {#if trackers.length}
                <tbody>
                  {#if !compact || !hideHeadings}<tr class="matrix-group"><th scope="rowgroup">{(group.id === 'meals' && group.name === 'Meal origin & ingredient knowledge' ? t('Meal origin', $locale) : displayName(group, $locale))}</th><td colspan={dates.length + 1}></td></tr>{/if}
                  {#each trackers as tracker (tracker.id)}
                    {@const Icon = trackerIcon(tracker)}
                    {@const totals = summarizeTracker(history, tracker, month, today)}
                    {@const units = new Set(dates.flatMap((date) => trackerDay(history, tracker, date, today).value ? tracker.displayUnit || preferredUnit(trackerDay(history, tracker, date, today).value!.unit,$unitSystem) : []))}
                    {@const rowUnit = units.size === 1 ? [...units][0] : undefined}
                    <tr>
                      <th scope="row"><TrackerGlyph {tracker} size={15} /> {displayName(tracker, $locale)}
                        {#if rowUnit}<small>{rowUnit}</small>{/if}
                        {#if tracker.archived}<small>{t("Archived", $locale)}</small>{/if}
                      </th>
                      {#each dates as date (date)}
                        <td class:weekend={weekday(date) >= 5}><DayMark {date} {tracker} {rowUnit} cell={trackerDay(history, tracker, date, today)} /></td>
                      {/each}
                      <td class="matrix-total">
                        {totals.positive} {t("Yes", $locale)}{totals.events ? ' · ' + totals.events + t(" events", $locale) : ''}
                        {#each totals.values.filter((value) => value.measure !== 'rating' && value.measure !== 'severity') as value}
                          <small>{t(value.source, $locale)}: {displayNumber(value.total)} {value.unit}</small>
                        {/each}
                      </td>
                    </tr>
                  {/each}
                </tbody>
              {/if}
            {/each}
          </table>
        </div>
        <p class="journal-key">{t("Numbers show recorded daily values. The suffix “e” denotes recorded events.", $locale)}</p>
      {:else}
        <p>{t("Select trackers with current or historical data to show their daily records.", $locale)}</p>
      {/if}
    {:else if annualTracker}
      {@const tracker = annualTracker}
      {@const summary = summarizeTracker(history, tracker, year, today)}
      <label class="journal-field">{t("Annual tracker", $locale)}
        <select value={tracker.id} onchange={(event) => { annualId = event.currentTarget.value; }}>
          {#each options as option (option.id)}
            <option value={option.id}>{displayName(option, $locale)}{option.archived ? t(" (archived)", $locale) : ''}</option>
          {/each}
        </select>
      </label>
      <p class="journal-key">{summary.positive} {t("Yes ·", $locale)} {summary.negative} {t("No ·", $locale)} {summary.unknown} {t("Unknown ·", $locale)} {summary.missing} {t("Not recorded ·", $locale)} {summary.events} {t("events", $locale)}</p>
      <p class="journal-key">{summary.observed} {t("of", $locale)} {summary.days} {t("elapsed days have a record.", $locale)}</p>
      <ValueMetrics values={summary.values} compact />
      <Legend color={tracker.color} />
      <label class="inline-field"><input type="checkbox" bind:checked={annualMatrix} /> {t("Compact annual matrix", $locale)}</label>
      {#if annualMatrix}
        <div class="matrix-scroll compact" role="region" aria-label={t("Annual matrix", $locale)}>
          <table class="matrix annual-matrix">
            <thead><tr><th scope="col">{t("Month", $locale)}</th>
              {#each Array.from({ length: 31 }, (_, index) => index + 1) as number (number)}
                <th scope="col">{formatNumber(number, $locale)}</th>
              {/each}
            </tr></thead>
            <tbody>
              {#each buckets(year, 'month') as interval (interval.start)}
                {@const monthDays = [...calendarDays(interval)]}
                <tr><th scope="row">{formatDate(interval.start, { month: 'short' })}</th>
                  {#each monthDays as date (date)}
                    <td><DayMark {date} {tracker} cell={trackerDay(history, tracker, date, today)} /></td>
                  {/each}
                  {#each Array(31 - monthDays.length) as _, index (index)}<td></td>{/each}
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
      <div class="annual-grid">
        {#each buckets(year, 'month') as interval (interval.start)}
          {@const totals = summarizeTracker(history, tracker, interval, today)}
          {@const monthName = formatDate(interval.start, { month: 'long' })}
          <section class="annual-month" aria-label={monthName}>
            <h3>{monthName}</h3>
            <div class="annual-days">
              {#each calendarDays(interval) as date (date)}
                <DayMark {date} {tracker} numbered cell={trackerDay(history, tracker, date, today)} />
              {/each}
            </div>
            {#if totals.days}
              <p>{totals.positive} {t("Yes ·", $locale)} {totals.observed}/{totals.days} {t("recorded", $locale)}{totals.events ? ' · ' + totals.events + t(" events", $locale) : ''}</p>
              {#each totals.values.filter((value) => value.measure !== 'rating' && value.measure !== 'severity') as value}
                <p>{t(value.source, $locale)} · {displayNumber(value.total)} {value.unit}</p>
              {/each}
            {:else}
              <p>{t("Future month", $locale)}</p>
            {/if}
          </section>
        {/each}
      </div>
      {/if}
    {:else}
      <p>{t("Enable a tracker in Settings to start an annual overview.", $locale)}</p>
    {/if}
  </section>
{:else}
  <p>{t("Loading your calendar…", $locale)}</p>
{/if}

{#if review && journal.today && journal.data}<DayReview trackerId={reviewTracker} bind:date={review} today={journal.today} trackers={journal.data.trackers} close={() => { review = undefined; }} />{/if}
