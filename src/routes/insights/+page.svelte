<script lang="ts">
 import Evidence from '$lib/ui/Evidence.svelte';
 import {trackerExplanation} from '$lib/domain/explanations';
 import {ratingText} from '$lib/domain/tracker-input';
 import GroupedSummary from "$lib/ui/GroupedSummary.svelte";
 import { ordinaryTrackers } from "$lib/domain/grouped-input";
  import { locale, translate as t, formatNumber } from '$lib/i18n';
  import { displayName } from '$lib/presentation';
  import { afterNavigate } from '$app/navigation';
  import PeriodComparison from '$lib/ui/analytics/PeriodComparison.svelte';
  import { historicalTrackers, summarizeTracker, summarizeGroup, displayNumber } from '$lib/domain/analytics';
  import { journalGroupName } from '$lib/domain/daily';
  import { parseLocalDate } from '$lib/domain/local-date';
  import { formatRange, periodLabels, periodRange, previousEquivalent, type DateRange, type Period } from '$lib/domain/periods';
  import Patterns from '$lib/ui/analytics/Patterns.svelte';
  import Trend from '$lib/ui/analytics/Trend.svelte';
  import PlantInsights from '$lib/ui/analytics/PlantInsights.svelte';
  import ValueMetrics from '$lib/ui/analytics/ValueMetrics.svelte';
  import RecentDays from '$lib/ui/analytics/RecentDays.svelte';
  import InsightCard from '$lib/ui/analytics/InsightCard.svelte';
  import Sheet from '$lib/ui/Sheet.svelte';
  import { useJournal } from '$lib/ui/journal.svelte';

  import { plantLogTrackerId } from '$lib/domain/plants';

  let openTracker = $state<string>();
  const journal = useJournal();
  const sections = ['Patterns', 'Overview', 'Trends'] as const;
  let section = $state<(typeof sections)[number]>('Patterns');
  afterNavigate(({ to }) => {
    if (to?.url.hash === '#patterns') section = 'Patterns';
  });
  let companionId = $state('');
  let period = $state<Period>('month');
  let customFrom = $state('');
  let customTo = $state('');
  let filtering = $state(false);
  let groupId = $state('');
  let trackerId = $state('');
  let options = $derived(journal.data ? historicalTrackers(ordinaryTrackers(journal.data.trackers), journal.data.history, journal.data.groups) : []);
  let first = $derived(journal.data ? [...journal.data.history.keys()].sort().find((date) => journal.today && date <= journal.today) : undefined);
  let custom = $derived(parseCustom(customFrom, customTo));
  let range = $derived(journal.today ? periodRange(period, journal.today, first, custom) : undefined);
  let equalElapsed = $state(false);
  let previous = $derived(range && period !== 'all' ? (period === 'month' && !equalElapsed ? periodRange('previousMonth', journal.today!) : previousEquivalent(range)) : undefined);
  let inGroup = $derived(groupId ? options.filter(({ groupId: id }) => id === groupId) : options);
  let showEmpty=$state(false);
  let selected = $derived((trackerId ? inGroup.filter(({ id }) => id === trackerId) : inGroup).filter(t=>trackerId || showEmpty || (journal.data && journal.today && range && summarizeTracker(journal.data.history,t,range,journal.today).observed>0)));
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

<svelte:head><title>{t("Insights · Ruokolo", $locale)}</title></svelte:head>
<h1>{t("Insights", $locale)}</h1>

<div class="view-switch actions" role="group" aria-label={t("Insights sections", $locale)}>
  {#each sections as option}
    <button type="button" aria-pressed={section === option} onclick={() => { section = option; }}>{t(option, $locale)}</button>
  {/each}
</div>
{#if journal.error}
  <p role="alert">{t("Your insights could not be loaded.", $locale)}</p>
{:else if journal.data && journal.today}
  {@const { history, groups } = journal.data}
  {@const today = journal.today}
  {#if section === 'Patterns'}
    <Patterns {history} {today} trackers={journal.data.trackers} firstDate={first} />
  {:else}
  <details class="comparison-help"><summary>{t("Period comparison",$locale)}</summary>{#if period === 'month'}<p class="journal-key">{t('Current month shows elapsed days; the previous whole calendar month has a different number of days. Future days are not missing.', $locale)}</p><label class="inline-field"><input type="checkbox" bind:checked={equalElapsed}/>{t('Compare an equal-length preceding period instead', $locale)}</label>{/if}</details>
  <div class="journal-fields insights-filters">
    <label class="journal-field"><span class="sr-only">{t("Period", $locale)}</span>
      <select bind:value={period}>
        {#each Object.entries(periodLabels) as [key, label] (key)}<option value={key}>{t(label, $locale)}</option>{/each}
      </select>
    </label>
    <button class="text-button" aria-expanded={filtering} onclick={() => filtering = !filtering}>
      {t("Filter", $locale)}{companionId && previous && section === 'Overview' ? ' · 2' : trackerId ? ' · ' + displayName(selected[0], $locale) : groupId ? ' · ' + displayName(groups.find(group => group.id === groupId), $locale) : ''}
    </button>
    {#if filtering}
    <label class="journal-field">{t("Tracker group", $locale)}
      <select bind:value={groupId} onchange={() => { trackerId = ''; companionId = ''; }}>
        <option value="">{t("All groups", $locale)}</option>
        {#each groups.filter((group) => options.some(({ groupId }) => groupId === group.id)) as group (group.id)}
          <option value={group.id}>{(group.id === 'meals' && group.name === 'Meal origin & ingredient knowledge' ? t('Meal origin', $locale) : displayName(group, $locale))}</option>
        {/each}
      </select>
    </label>
    <label class="journal-field">{t("Tracker", $locale)}
      <select bind:value={trackerId} onchange={() => companionId = ''}>
        <option value="">{t("All trackers", $locale)}</option>
        {#each inGroup as tracker (tracker.id)}<option value={tracker.id}>{displayName(tracker, $locale)}{tracker.archived ? t(" (archived)", $locale) : ''}</option>{/each}
      </select>
    </label>
    {#if trackerId && previous && section === 'Overview'}
      <label class="journal-field">{t("Compare periods with", $locale)}
        <select bind:value={companionId}>
          <option value="">{t("Choose another tracker", $locale)}</option>
          {#each options.filter(option => option.id !== trackerId) as tracker (tracker.id)}
            <option value={tracker.id}>{displayName(tracker, $locale)}{tracker.archived ? t(" (archived)", $locale) : ''}</option>
          {/each}
        </select>
      </label>
    {/if}
    {/if}
  </div>
  {#if period === 'custom'}
    <div class="journal-fields">
      <label class="journal-field">{t("From", $locale)} <input type="date" bind:value={customFrom} max={today} /></label>
      <label class="journal-field">{t("To", $locale)} <input type="date" bind:value={customTo} min={customFrom || undefined} /></label>
    </div>
  {/if}

<label class="inline-field"><input type="checkbox" bind:checked={showEmpty}/>{t("Show trackers without observations",$locale)}</label>
  {#if range && selected.length}
    {#if !companionId || !previous || section !== 'Overview'}<p class="journal-key">{formatRange(range)}</p>{/if}
    {#if section === 'Trends'}
      <Trend {history} {range} {today} trackers={selected} />
    {:else if companionId && trackerId && previous}
      <PeriodComparison {history} {range} {previous} {today}
        trackers={options.filter(item => item.id === trackerId || item.id === companionId)} />
    {:else}
    {#snippet groupsSummary()}
    <div class="insight-groups">
      {#if symptomIds.length}
        {@const data = summarizeGroup(history, symptomIds, range, today)}
        <section class="insight-card">
          <h2>{t("Symptoms", $locale)}</h2>
          <p><strong>{data.positiveDays}</strong> {t("days with at least one reported symptom", $locale)}</p>
          <p><strong>{data.negativeDays}</strong> {t("days with explicit absence for the selected symptoms", $locale)}</p>
          <p class="journal-key">{t("Confirmed absence requires an explicit No for all", $locale)} {symptomIds.length} {t("selected symptom trackers.", $locale)}
            {data.observedDays} {t("of", $locale)} {data.days} {t("days have a symptom record.", $locale)}</p>
        </section>
      {/if}
      {#if medsIds.length}
        {@const data = summarizeGroup(history, medsIds, range, today)}
        <section class="insight-card">
          <h2>{t("Medication & supplements", $locale)}</h2>
          <p><strong>{data.positiveDays}</strong> {t("intake days ·", $locale)} <strong>{data.eventCount}</strong> {t("recorded intake events", $locale)}</p>
          <p class="journal-key">{data.observedDays} {t("of", $locale)} {data.days} {t("days with records.", $locale)}</p>
        </section>
      {/if}
      {#if mealIds.length}
        {@const data = summarizeGroup(history, mealIds, range, today)}
        {@const total = Object.values(data.ingredients).reduce((sum, count) => sum + count, 0)}
        <section class="insight-card meal-summary">
          <h2>{t("Meal origin & ingredients", $locale)}</h2>
          <p><strong>{data.uncertainDays}</strong> {data.uncertainDays === 1 ? t("day", $locale) : t("days", $locale)} {t("with recorded ingredient uncertainty", $locale)}</p>
          {#if total}
            <p class="journal-key">{formatNumber(total, $locale)} {t("recorded meal-origin events. Shares use these events as the denominator.", $locale)}</p>
            <dl class="meal-shares">
              {#each [...data.origins] as [id, count] (id)}
                <div><dt>{displayName(options.find((tracker) => tracker.id === id), $locale) ?? id}</dt>
                  <dd>{count} / {formatNumber(total, $locale)} ({displayNumber(100 * count / total)}%)</dd>
                  <span class="meal-share-track" aria-hidden="true"><span style:--share={(100 * count / total) + '%'}></span></span></div>
              {/each}
            </dl>
            <p>{t("Ingredients:", $locale)} {data.ingredients.known} {t("known ·", $locale)} {data.ingredients.partial} {t("partially known ·", $locale)}
              {data.ingredients.unknown} {t("unknown ·", $locale)} {data.ingredients.missing} {t("unspecified.", $locale)}</p>
          {:else}
            <p class="journal-key">{t("Meal counts and shares require individual meal-origin events.", $locale)}</p>
          {/if}
        </section>
      {/if}
    </div>
    {/snippet}
    {#snippet plantsSummary()}
    {#if !groupId || groupId === 'food' || groupId === 'meals'}<PlantInsights {history} {range} />{/if}
    {/snippet}
    <section class="journal-panel">
      <div class="insight-grid">
        {#each groups as group}{@const rows=selected.filter(item=>item.groupId===group.id && (trackerId || item.id!==plantLogTrackerId))}{#if rows.length}<h2 class="overview-group">{displayName(group,$locale)}</h2>{#each rows as tracker (tracker.id)}
          <InsightCard {tracker} {history} {range} {today} open={() => { openTracker = tracker.id; }} />
        {/each}{/if}{/each}
      </div>
    </section>
    {#if detail}
      {@const stats = summarizeTracker(history, detail, range, today)}
      {@const baseline = previous ? summarizeTracker(history, detail, previous, today) : undefined}
      <Sheet title={displayName(detail, $locale)} close={() => { openTracker = undefined; }}>
<ul class="plain-list"><GroupedSummary parent={detail.id} trackers={journal.data.trackers} days={[...history].filter(([date])=>date>=range.start && date<=range.end).map(([,day])=>day)} /></ul>
        {#if detail.id === 'lifestyle:water-intake'}
          <p>{t("Drank enough?", $locale)} {stats.enoughWater} {t("Yes ·", $locale)} {stats.notEnoughWater} {t("No", $locale)}</p>
          <p class="journal-key">{t("Only amounts you entered count toward the average.", $locale)}</p>
        {/if}
        <p class="coverage">{stats.observed} / {stats.days} {detail.id === 'lifestyle:water-intake' ? t("days with intake records", $locale) : t("days recorded", $locale)} · {stats.events} {t("individual entries", $locale)}</p>
        <RecentDays tracker={detail} {history} {range} {today} />
        <dl class="state-counts">
          <div><dt>{detail.id.startsWith('abstinence:') ? t("Confirmed", $locale) : detail.kind === 'presence' ? t("Yes", $locale) : t("With a value", $locale)}</dt><dd>{stats.positive - stats.unmeasured}</dd></div>
          {#if stats.unmeasured}<div><dt>{t("Earlier check-ins without amounts", $locale)}</dt><dd>{stats.unmeasured}</dd></div>{/if}
          {#if detail.kind === 'presence'}<div><dt>{t("No", $locale)}</dt><dd>{stats.negative}</dd></div>{/if}
          <div><dt>{t("Unknown", $locale)}</dt><dd>{stats.unknown - stats.incomplete}</dd></div>
          {#if stats.incomplete}<div><dt>{t("Needs a value", $locale)}</dt><dd>{stats.incomplete}</dd></div>{/if}
          <div><dt>{t("Not recorded", $locale)}</dt><dd>{stats.missing}</dd></div>
        </dl>
        {#if stats.positive}<p class="journal-key">{t("Longest run:", $locale)} {stats.longest} {stats.longest === 1 ? t("day", $locale) : t("days", $locale)}</p>{/if}
        {#if stats.distribution.some(({ count }) => count)}
          <ul class="plain-list tracker-distribution" aria-label={t("Recorded levels", $locale)}>
            {#each stats.distribution as { label, count }, index (label)}
              {#if count}<li data-level={index + 1}>{ratingText(detail,label,$locale)} · {count}</li>{/if}
            {/each}
          </ul>
        {/if}
        <ValueMetrics values={stats.values} />
        {#if baseline}
          <details class="journal-picker comparison">
            <summary>{t("Previous period", $locale)}</summary>
            <p>{previous ? formatRange(previous) : ''}</p>
            <p>{baseline.positive - baseline.unmeasured} {detail.kind === 'presence' ? t("Yes", $locale) : t("with a value", $locale)}{#if detail.kind === 'presence'} · {baseline.negative} {t("No", $locale)}{/if} · {baseline.unknown - baseline.incomplete} {t("Unknown ·", $locale)} {baseline.missing} {t("Not recorded", $locale)}{#if baseline.incomplete} · {baseline.incomplete} {t("need a value", $locale)}{/if}</p>
            <p>{baseline.observed}/{baseline.days} {t("days recorded ·", $locale)} {baseline.events} {t("recorded events", $locale)}</p>
            {#if detail.id === 'lifestyle:water-intake'}<p>{t("Drank enough?", $locale)} {baseline.enoughWater} {t("Yes ·", $locale)} {baseline.notEnoughWater} {t("No", $locale)}</p>{/if}
            <ValueMetrics values={baseline.values} compact />
          </details>
        {/if}
        <p class="journal-key">{t("These counts use your entries. Food comparisons can also use the ingredients you logged.", $locale)}</p>
        <Evidence expanded heading explanation={trackerExplanation(detail.goal?.source ?? detail.sourceId ?? detail.id)} />
      </Sheet>
    {/if}
    {@render plantsSummary()}
    {#if symptomIds.length || medsIds.length || mealIds.length}
      <details class="journal-panel"><summary>{t("Group statistics", $locale)}</summary>{@render groupsSummary()}</details>
    {/if}
    {/if}

  {:else if period === 'custom' && !range}
    <p>{t("Choose an ordered date range that starts today or earlier.", $locale)}</p>
  {:else}
    <p>{t("There are no tracker results for this selection yet.", $locale)}</p>
  {/if}
  {/if}
{:else}
  <p>{t("Loading your insights…", $locale)}</p>
{/if}
