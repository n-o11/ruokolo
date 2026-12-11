<script lang="ts">
  import { insightSummary, measurementText } from '$lib/domain/insight-presentation';
  import { type History } from '$lib/domain/analytics';
  import { formatDate, type DateRange } from '$lib/domain/periods';
  import type { LocalDate } from '$lib/domain/local-date';
  import { observationLabels, type TrackerDefinition } from '$lib/domain/trackers';
  import { trackerIcon } from '$lib/ui/icons';

  let { tracker, history, range, today, open }: {
    tracker: TrackerDefinition; history: History; range: DateRange; today: LocalDate; open: () => void;
  } = $props();

  let summary = $derived(insightSummary(history, tracker, range, today));
  let Icon = $derived(trackerIcon(tracker));
  let maximum = $derived(Math.max(0, ...summary.days.map(({ amount }) => amount ?? 0)));
  let daysLabel = $derived(summary.days.length ? 'Recent days: ' + summary.days.map(({ date, state, amount }) =>
    formatDate(date) + ' ' + (summary.numeric && summary.series
      ? amount === undefined ? 'no comparable value' : measurementText(amount, summary.series.unit, summary.series.measure)
      : state === 'future' ? 'future' : observationLabels[state])).join(', ') : '');
</script>

<article class="insight-tile" aria-label={tracker.name}>
  <button class="insight-open" type="button" aria-label={'Open statistics for ' + tracker.name} onclick={open}></button>
  <h3><Icon size={17} style={tracker.color ? 'color:' + tracker.color : undefined} /> {tracker.name}{#if tracker.archived}<small>Archived</small>{/if}</h3>
  <div class="insight-stat"><strong>{summary.headline}</strong>{#if summary.caption}{' '}<span>{summary.caption}</span>{/if}</div>

  {#if summary.rating && summary.maxLevel}
    <ul class="plain-list insight-levels" aria-label="Recorded levels">
      {#each summary.distribution as { label, count }, index (label)}
        <li><span>{label}</span><span class="insight-level-track" aria-hidden="true">
          <span data-level={index + 1} style:width={count / summary.maxLevel * 100 + '%'}></span></span><span>{count}</span></li>
      {/each}
    </ul>
  {:else if summary.numeric && summary.series && summary.days.some(({ amount }) => amount !== undefined)}
    <div class="insight-bars" role="img" aria-label={daysLabel}>
      {#each summary.days as { date, amount } (date)}
        <span class="insight-bar-slot" class:missing={amount === undefined} class:zero={amount === 0}>
          {#if amount !== undefined}<i style:height={(maximum && amount ? amount / maximum * 100 : 0) + '%'}></i>{/if}
        </span>
      {/each}
    </div>
  {:else if tracker.kind === 'presence' && summary.days.length}
    <div class="insight-days" role="img" aria-label={daysLabel}>
      {#each summary.days as { date, state } (date)}<span data-state={state}></span>{/each}
    </div>
  {/if}

  {#if tracker.kind === 'presence' && summary.series}
    <small>{measurementText(summary.series.average, summary.series.unit, summary.series.measure)} average {summary.series.source === 'Event values' ? 'per entry' : 'on measured days'}</small>
  {/if}
  <small class="insight-foot">{summary.stats.observed} of {summary.stats.days} days recorded
    {#if summary.numeric && summary.series} · {summary.series.samples} values{/if}
    {#if tracker.kind === 'presence' && summary.stats.events} · {summary.stats.events} {summary.stats.events === 1 ? 'entry' : 'entries'}{/if}
  </small>
</article>

