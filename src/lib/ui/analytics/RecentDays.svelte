<script lang="ts">
  import { locale, translate as t } from '$lib/i18n';
  import { insightSummary, measurementText } from '$lib/domain/insight-presentation';
  import { type History } from '$lib/domain/analytics';
  import { formatDate, type DateRange } from '$lib/domain/periods';
  import type { LocalDate } from '$lib/domain/local-date';
  import { observationLabels, type TrackerDefinition } from '$lib/domain/trackers';


  let { tracker, history, range, today }: {
    tracker: TrackerDefinition; history: History; range: DateRange; today: LocalDate;
  } = $props();

  let summary = $derived(insightSummary(history, tracker, range, today));

  let maximum = $derived(Math.max(0, ...summary.days.map(({ amount }) => amount ?? 0)));
  let daysLabel = $derived(summary.days.length ? t("Recent days: ", $locale) + summary.days.map(({ date, state, amount }) =>
    formatDate(date) + ' ' + (summary.numeric && summary.series
      ? amount === undefined ? t("no comparable value", $locale) : measurementText(amount, summary.series.unit, summary.series.measure)
      : state === 'future' ? 'future' : observationLabels[state])).join(', ') : '');
</script>

  {#if summary.numeric && summary.series && summary.days.some(({ amount }) => amount !== undefined)}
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

