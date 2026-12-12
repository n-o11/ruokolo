<script lang="ts">
  import { historicalTrackers, summarizeTracker, summarizeGroup, displayNumber } from '$lib/domain/analytics';
  import { journalGroupName, sortTrackers } from '$lib/domain/daily';
  import { parseLocalDate } from '$lib/domain/local-date';
  import { formatRange, periodLabels, periodRange, previousEquivalent, type DateRange, type Period } from '$lib/domain/periods';
  import Patterns from '$lib/ui/analytics/Patterns.svelte';
  import Trend from '$lib/ui/analytics/Trend.svelte';
  import PlantInsights from '$lib/ui/analytics/PlantInsights.svelte';
  import ValueMetrics from '$lib/ui/analytics/ValueMetrics.svelte';
  import InsightCard from '$lib/ui/analytics/InsightCard.svelte';
  import Sheet from '$lib/ui/Sheet.svelte';
  let openTracker = $state<string>();
  import { useJournal } from '$lib/ui/journal.svelte';

  const journal = useJournal();
  const sections = ['Overview', 'Trends', 'Patterns'] as const;
  let section = $state<(typeof sections)[number]>('Overview');
  let period = $state<Period>('month');
    let customFrom = $state('');
  let customTo = $state('');
  let groupId = $state('');
  let trackerId = $state('');
  let options = $derived(journal.data ? historicalTrackers(journal.data.trackers, journal.data.history).sort(sortTrackers) : []);
  let first = $derived(journal.data ? [...journal.data.history.keys()].sort().find((date) => journal.today && date <= journal.today) : undefined);
  let custom = $derived(parseCustom(customFrom, customTo));
  let range = $derived(journal.today ? periodRange(period, journal.today, first, custom) : undefined);
  let previous = $derived(range && period !== 'all' ? previousEquivalent(range) : undefined);
  let inGroup = $derived(groupId ? options.filter(({ groupId: id }) => id === groupId) : options);
  let selected = $derived(trackerId ? inGroup.filter(({ id }) => id === trackerId) : inGroup);
  let detail = $derived(selected.find(({ id }) => id === openTracker));
  let symptomIds = $derived(selected.filter((tracker) => tracker.id.startsWith('symptoms:') || tracker.groupId === 'symptoms').map(({ id }) => id));
  let mealIds = $derived(selected.filter((tracker) => tracker.id.startsWith('meals:')).map(({ id }) => id));
  let medsIds = $derived(selected.filter((tracker) => tracker.id.startsWith('medication:') || tracker.groupId === 'medication').map(({ id }) => id));

  function parseCustom(start: string, end: string): DateRange | undefined {
    if (!start || !end) return undefined;
    try {
      return { start: parseLocalDate(start), end: parseLocalDate(end) };
    } catch { return undefined; }
  }
</script>

<svelte:head><title>Insights · Ruokolo</title></svelte:head>
<h1>Insights</h1>
<div class="view-switch actions" role="group" aria-label="Insights sections">
  {#each sections as option}
    <button type="button" aria-pressed={section === option} onclick={() => { section = option; }}>{option}</button>
  {/each}
</div>
{#if journal.error}
  <p role="alert">Your insights could not be loaded.</p>
{:else if journal.data && journal.today}
  {@const { history, groups } = journal.data}
  {@const today = journal.today}
  {#if section === 'Patterns'}
    <Patterns {history} {today} trackers={journal.data.trackers} firstDate={first} />
  {:else}
  <div class="journal-fields insights-filters">
    <label class="journal-field">Period
      <select bind:value={period}>
        {#each Object.entries(periodLabels) as [key, label] (key)}<option value={key}>{label}</option>{/each}
      </select>
    </label>
    <label class="journal-field">Tracker group
      <select bind:value={groupId} onchange={() => { trackerId = ''; }}>
        <option value="">All groups</option>
        {#each groups.filter((group) => options.some(({ groupId }) => groupId === group.id)) as group (group.id)}
          <option value={group.id}>{journalGroupName(group)}</option>
        {/each}
      </select>
    </label>
    <label class="journal-field">Tracker
      <select bind:value={trackerId}>
        <option value="">All trackers</option>
        {#each inGroup as tracker (tracker.id)}<option value={tracker.id}>{tracker.name}{tracker.archived ? ' (archived)' : ''}</option>{/each}
      </select>
    </label>
  </div>
  {#if period === 'custom'}
    <div class="journal-fields">
      <label class="journal-field">From <input type="date" bind:value={customFrom} max={today} /></label>
      <label class="journal-field">To <input type="date" bind:value={customTo} min={customFrom || undefined} /></label>
    </div>
  {/if}

  {#if range && selected.length}
    <p class="journal-key">{formatRange(range)}{previous ? ' · Compared with ' + formatRange(previous) : ''}</p>
    {#if section === 'Trends'}
      <Trend {history} {range} {today} trackers={selected} />
    {:else}
    {#snippet groupsSummary()}
    <div class="insight-groups">
      {#if symptomIds.length}
        {@const data = summarizeGroup(history, symptomIds, range, today)}
        <section class="insight-card">
          <h2>Symptoms</h2>
          <p><strong>{data.positiveDays}</strong> days with at least one reported symptom</p>
          <p><strong>{data.negativeDays}</strong> days with explicit absence for the selected symptoms</p>
          <p class="journal-key">Confirmed absence requires an explicit No for all {symptomIds.length} selected symptom trackers.
            {data.observedDays} of {data.days} days have a symptom record.</p>
        </section>
      {/if}
      {#if medsIds.length}
        {@const data = summarizeGroup(history, medsIds, range, today)}
        <section class="insight-card">
          <h2>Medication & supplements</h2>
          <p><strong>{data.positiveDays}</strong> intake days · <strong>{data.eventCount}</strong> recorded intake events</p>
          <p class="journal-key">{data.observedDays} of {data.days} days with records.</p>
        </section>
      {/if}
      {#if mealIds.length}
        {@const data = summarizeGroup(history, mealIds, range, today)}
        {@const total = Object.values(data.ingredients).reduce((sum, count) => sum + count, 0)}
        <section class="insight-card meal-summary">
          <h2>Meal origin & ingredients</h2>
          <p><strong>{data.uncertainDays}</strong> {data.uncertainDays === 1 ? 'day' : 'days'} with recorded ingredient uncertainty</p>
          {#if total}
            <p class="journal-key">{total} recorded meal-origin events. Shares use these events as the denominator.</p>
            <dl class="meal-shares">
              {#each [...data.origins] as [id, count] (id)}
                <div><dt>{options.find((tracker) => tracker.id === id)?.name ?? id}</dt>
                  <dd>{count} / {total} ({displayNumber(100 * count / total)}%)</dd>
                  <span class="meal-share-track" aria-hidden="true"><span style:--share={(100 * count / total) + '%'}></span></span></div>
              {/each}
            </dl>
            <p>Ingredients: {data.ingredients.known} known · {data.ingredients.partial} partially known ·
              {data.ingredients.unknown} unknown · {data.ingredients.missing} unspecified.</p>
          {:else}
            <p class="journal-key">Meal counts and shares require individual meal-origin events.</p>
          {/if}
        </section>
      {/if}
    </div>
    {/snippet}
    {#snippet plantsSummary()}
    {#if !groupId || groupId === 'food' || groupId === 'meals'}<PlantInsights {history} {range} />{/if}
    {/snippet}
    <section class="journal-panel">
      <h2>Tracker summaries</h2>
      {#if selected.some(({ kind }) => kind === 'presence')}
        <div class="insight-days insight-legend" aria-label="Recent day colours">
          <span data-state="positive"></span> Yes
          <span data-state="negative"></span> No
          <span data-state="unknown"></span> Unknown
          <span data-state="missing"></span> Unrecorded
        </div>
      {/if}
      <div class="insight-grid">
        {#each selected as tracker (tracker.id)}
          <InsightCard {tracker} {history} {range} {today} open={() => { openTracker = tracker.id; }} />
        {/each}
      </div>
    </section>
    {#if detail}
      {@const stats = summarizeTracker(history, detail, range, today)}
      {@const baseline = previous ? summarizeTracker(history, detail, previous, today) : undefined}
      <Sheet title={detail.name} close={() => { openTracker = undefined; }}>
        <p class="coverage">{stats.observed} / {stats.days} days recorded · {stats.events} individual entries</p>
        <dl class="state-counts">
          <div><dt>{detail.id.startsWith('abstinence:') ? 'Confirmed' : detail.kind === 'presence' ? 'Yes' : 'With a value'}</dt><dd>{stats.positive - stats.unmeasured}</dd></div>
          {#if stats.unmeasured}<div><dt>Completed without measuring</dt><dd>{stats.unmeasured}</dd></div>{/if}
          {#if detail.kind === 'presence'}<div><dt>No</dt><dd>{stats.negative}</dd></div>{/if}
          <div><dt>Unknown</dt><dd>{stats.unknown - stats.incomplete}</dd></div>
          {#if stats.incomplete}<div><dt>Needs a value</dt><dd>{stats.incomplete}</dd></div>{/if}
          <div><dt>Not recorded</dt><dd>{stats.missing}</dd></div>
        </dl>
        {#if stats.positive}<p class="journal-key">Longest run: {stats.longest} {stats.longest === 1 ? 'day' : 'days'}</p>{/if}
        {#if stats.distribution.some(({ count }) => count)}
          <ul class="plain-list tracker-distribution" aria-label="Recorded levels">
            {#each stats.distribution as { label, count }, index (label)}
              {#if count}<li data-level={index + 1}>{label} · {count}</li>{/if}
            {/each}
          </ul>
        {/if}
        <ValueMetrics values={stats.values} />
        {#if baseline}
          <details class="journal-picker comparison">
            <summary>Previous equivalent period</summary>
            <p>{baseline.positive} {detail.kind === 'presence' ? 'Yes' : 'with a value'}{#if detail.kind === 'presence'} · {baseline.negative} No{/if} · {baseline.unknown - baseline.incomplete} Unknown · {baseline.missing} Not recorded{#if baseline.incomplete} · {baseline.incomplete} need a value{/if}</p>
            <p>{baseline.observed}/{baseline.days} days recorded · {baseline.events} recorded events</p>
            <ValueMetrics values={baseline.values} compact />
          </details>
        {/if}
      </Sheet>
    {/if}
    {@render plantsSummary()}
    {#if symptomIds.length || medsIds.length || mealIds.length}
      <details class="journal-panel"><summary>Group statistics</summary>{@render groupsSummary()}</details>
    {/if}
    {/if}
    <p class="journal-key">Recorded days count explicit observations and events. Dietary results also use logged food and ingredient evidence. Daily and event measurements are reported separately.</p>
  {:else if period === 'custom' && !range}
    <p>Choose an ordered date range that starts today or earlier.</p>
  {:else}
    <p>There are no tracker results for this selection yet.</p>
  {/if}
  {/if}
{:else}
  <p>Loading your insights…</p>
{/if}
