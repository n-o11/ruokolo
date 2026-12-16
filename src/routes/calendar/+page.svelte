<script lang="ts">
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
  const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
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
  let options = $derived(journal.data ? historicalTrackers(journal.data.trackers, journal.data.history, journal.data.groups) : []);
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

<svelte:head><title>Calendar · Ruokolo</title></svelte:head>
<div class="section-heading">
  <h1>Calendar</h1>
  <select aria-label="Calendar view" class="view-select" bind:value={view}>
    <option value="month">Month</option>
    <option value="annual">Year</option>
    <option value="matrix">Compare trackers</option>
  </select>
</div>

{#if journal.error}
  <p role="alert">Your calendar could not be loaded.</p>
{:else if journal.data && journal.today && month && year}
  {@const { history, groups } = journal.data}
  {@const today = journal.today}
  <section class="journal-panel calendar" class:expanded={view !== 'month'}>
    <div class="date-line">
      {#if view === 'annual'}
        <input aria-label="Jump to year" type="number" min="1" max="9999" step="1" value={yearNumber}
          onchange={(event) => chooseYear(event.currentTarget.valueAsNumber)} />
      {:else}
        <label class="date-picker">{formatDate(month.start, { month: 'long', year: 'numeric' })} <CalendarDays size={16}/>
          <input type="month" aria-label="Jump to month" value={month.start.slice(0, 7)} onchange={(event) => chooseMonth(event.currentTarget.value)} />
        </label>
      {/if}
      {#if view === 'annual' ? today.slice(0,4) !== String(yearNumber) : today.slice(0,7) !== month.start.slice(0,7)}
        <button type="button" class="text-button" onclick={() => { anchor = today; }}>Today</button>
      {/if}
      <button class="icon-button" disabled={view === 'annual' ? yearNumber === 1 : month.start === '0001-01-01'}
        aria-label={view === 'annual' ? 'Previous year' : 'Previous month'} onclick={() => move(-1)}><ChevronLeft size={20} /></button>
      <button class="icon-button" disabled={view === 'annual' ? yearNumber === 9999 : month.start === '9999-12-01'}
        aria-label={view === 'annual' ? 'Next year' : 'Next month'} onclick={() => move(1)}><ChevronRight size={20} /></button>
    </div>
    {#if view === 'matrix'}
      <label class="inline-field"><input type="checkbox" bind:checked={compact} /> Compact matrix</label>
      {#if compact}<label class="inline-field"><input type="checkbox" bind:checked={hideHeadings} /> Hide group headings</label>{/if}
    {/if}

    {#if view === 'month'}
      <select aria-label="Tracker history" class="history-filter" bind:value={filter}>
        <option value="">All entries</option>
        {#each options as item}<option value={item.id}>{item.name}{item.archived ? ' (archived)' : ''}</option>{/each}
      </select>
      <div class="month-grid" aria-label="Calendar month" role="group">
        {#each weekdays as name, index}<span class="weekday" class:weekend={index >= 5}>{name}</span>{/each}
        {#each Array(weekday(month.start)) as _}<span aria-hidden="true"></span>{/each}
        {#each dates as day (day)}
          {@const record = history.get(day)}
          {@const recorded = (record?.observations.length ?? 0) + (record?.events.length ?? 0)}
          {@const status = day > today ? 'Future date' :
            [recorded ? recorded + ' records' : 'No observations', record?.details?.reviewed ? 'Reviewed' : '', record?.details?.note ? 'Day note' : ''].filter(Boolean).join(' · ')}
          {#if tracker}
            <DayMark date={day} {tracker} current={day === today} numbered cell={trackerDay(history, tracker, day, today)} />
          {:else if day > today}
            <span class="month-day future" class:weekend={weekday(day) >= 5} aria-label={formatDate(day) + ' · ' + status}><span>{Number(day.slice(-2))}</span><small></small></span>
          {:else}
            <a class="month-day" class:current={day === today} class:has-record={recorded > 0} class:weekend={weekday(day) >= 5}
              aria-current={day === today ? 'date' : undefined}
              aria-label={formatDate(day) + ' · ' + status} href={resolve('/') + journalFragment(day)}>
              <span>{Number(day.slice(-2))}</span>
              <small aria-hidden="true">{recorded ? '●' : '·'}{record?.details?.reviewed ? ' ✓' : ''}{record?.details?.note ? ' ▰' : ''}</small>
            </a>
          {/if}
        {/each}
      </div>
      {#if tracker}
        {@const totals = summarizeTracker(history, tracker, month, today)}
        <p class="journal-key">● Recorded · − No · ? Unknown · ± Conflict · Empty days show a dot</p>
        {#if tracker.kind === 'presence'}
          {@const conflicts = dates.filter(day => trackerDay(history, tracker, day, today).conflicting).length}
          <strong>{tracker.name} · {totals.positive - conflicts} Yes in {totals.positive + totals.negative - conflicts} confirmed days</strong>
          {#if conflicts}<span> · {conflicts} conflicting</span>{/if}
        {:else}
          <strong>{tracker.name} · {totals.observed} of {totals.days} days recorded</strong>
        {/if}
        <p class="journal-key">{#if tracker.kind === 'presence'}{totals.negative} No · {/if}{totals.unknown} unknown · {totals.missing} without an entry</p>
      {:else}
        <p class="journal-key">● Logged · ✓ Reviewed · ▰ Note</p>
      {/if}
    {:else if view === 'matrix'}
      <details class="journal-picker">
        <summary>Select trackers <span>({rows.length})</span></summary>
        <div class="actions">
          <button type="button" onclick={() => { choices = options.filter((tracker) => tracker.enabled && !tracker.archived).map(({ id }) => id); }}>Use enabled trackers</button>
          <button type="button" onclick={() => { choices = []; }}>Clear selection</button>
        </div>
        <div class="journal-choices">
          {#each options as tracker (tracker.id)}
            <label class="inline-field"><input type="checkbox" checked={selected.includes(tracker.id)} onchange={() => toggle(tracker.id)} />
              {tracker.name}{tracker.archived ? ' (archived)' : ''}</label>
          {/each}
        </div>
      </details>
      <Legend />
      {#if rows.length}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex (keyboard users can scroll the matrix region) -->
        <div class="matrix-scroll" class:compact role="region" aria-label="Scrollable tracker matrix" tabindex="0">
          <table class="matrix">
            <caption class="sr-only">Daily tracker observations for {formatDate(month.start, { month: 'long', year: 'numeric' })}</caption>
            <thead><tr><th scope="col">Tracker</th>
              {#each dates as day (day)}<th scope="col" class:weekend={weekday(day) >= 5} aria-label={formatDate(day)}>{Number(day.slice(-2))}</th>{/each}
              <th scope="col" class="matrix-total">Monthly total</th>
            </tr></thead>
            {#each groups as group (group.id)}
              {@const trackers = rows.filter(({ groupId }) => groupId === group.id)}
              {#if trackers.length}
                <tbody>
                  {#if !compact || !hideHeadings}<tr class="matrix-group"><th scope="rowgroup">{journalGroupName(group)}</th><td colspan={dates.length + 1}></td></tr>{/if}
                  {#each trackers as tracker (tracker.id)}
                    {@const Icon = trackerIcon(tracker)}
                    {@const totals = summarizeTracker(history, tracker, month, today)}
                    {@const units = new Set(dates.flatMap((date) => trackerDay(history, tracker, date, today).value?.unit ?? []))}
                    {@const rowUnit = units.size === 1 ? [...units][0] : undefined}
                    <tr>
                      <th scope="row"><Icon size={15} style={tracker.color ? 'color:' + tracker.color : undefined} /> {tracker.name}
                        {#if rowUnit}<small>{rowUnit}</small>{/if}
                        {#if tracker.archived}<small>Archived</small>{/if}
                      </th>
                      {#each dates as date (date)}
                        <td class:weekend={weekday(date) >= 5}><DayMark {date} {tracker} {rowUnit} cell={trackerDay(history, tracker, date, today)} /></td>
                      {/each}
                      <td class="matrix-total">
                        {totals.positive} Yes{totals.events ? ' · ' + totals.events + ' events' : ''}
                        {#each totals.values.filter((value) => value.measure !== 'rating' && value.measure !== 'severity') as value}
                          <small>{value.source}: {displayNumber(value.total)} {value.unit}</small>
                        {/each}
                      </td>
                    </tr>
                  {/each}
                </tbody>
              {/if}
            {/each}
          </table>
        </div>
        <p class="journal-key">Numbers show recorded daily values. The suffix “e” denotes recorded events.</p>
      {:else}
        <p>Select trackers with current or historical data to show their daily records.</p>
      {/if}
    {:else if annualTracker}
      {@const tracker = annualTracker}
      {@const summary = summarizeTracker(history, tracker, year, today)}
      <label class="journal-field">Annual tracker
        <select value={tracker.id} onchange={(event) => { annualId = event.currentTarget.value; }}>
          {#each options as option (option.id)}
            <option value={option.id}>{option.name}{option.archived ? ' (archived)' : ''}</option>
          {/each}
        </select>
      </label>
      <p class="journal-key">{summary.positive} Yes · {summary.negative} No · {summary.unknown} Unknown · {summary.missing} Not recorded · {summary.events} events</p>
      <p class="journal-key">{summary.observed} of {summary.days} elapsed days have a record.</p>
      <ValueMetrics values={summary.values} compact />
      <Legend color={tracker.color} />
      <label class="inline-field"><input type="checkbox" bind:checked={annualMatrix} /> Compact annual matrix</label>
      {#if annualMatrix}
        <div class="matrix-scroll compact" role="region" aria-label="Annual matrix">
          <table class="matrix annual-matrix">
            <thead><tr><th scope="col">Month</th>
              {#each Array.from({ length: 31 }, (_, index) => index + 1) as number (number)}
                <th scope="col">{number}</th>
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
              <p>{totals.positive} Yes · {totals.observed}/{totals.days} recorded{totals.events ? ' · ' + totals.events + ' events' : ''}</p>
              {#each totals.values.filter((value) => value.measure !== 'rating' && value.measure !== 'severity') as value}
                <p>{value.source} · {displayNumber(value.total)} {value.unit}</p>
              {/each}
            {:else}
              <p>Future month</p>
            {/if}
          </section>
        {/each}
      </div>
      {/if}
    {:else}
      <p>Enable a tracker in Settings to start an annual overview.</p>
    {/if}
  </section>
{:else}
  <p>Loading your calendar…</p>
{/if}
