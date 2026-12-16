<script lang="ts">
  import { insightSummary, measurementText } from '$lib/domain/insight-presentation';
  import { type History } from '$lib/domain/analytics';
  import { type DateRange } from '$lib/domain/periods';
  import type { LocalDate } from '$lib/domain/local-date';
  import { type TrackerDefinition } from '$lib/domain/trackers';
  import { trackerIcon } from '$lib/ui/icons';

  let { tracker, history, range, today, open }: {
    tracker: TrackerDefinition; history: History; range: DateRange; today: LocalDate; open: () => void;
  } = $props();

  let summary = $derived(insightSummary(history, tracker, range, today));
  let Icon = $derived(trackerIcon(tracker));
  let stats = $derived(summary.stats);
  let answered = $derived(stats.positive + stats.negative);
</script>

<article class="insight-tile" aria-label={tracker.name}>
  <button class="insight-open" type="button" aria-label={'Open statistics for ' + tracker.name} onclick={open}></button>
  <h3><Icon size={17} style={tracker.color ? 'color:' + tracker.color : undefined} /> {tracker.name}{#if tracker.archived}<small>Archived</small>{/if}</h3>
  <div class="insight-stat">
    {#if tracker.kind === 'presence' && answered}
      <strong>{stats.positive} of {answered} {answered === 1 ? 'day' : 'days'}</strong>
    {:else}
      <strong>{summary.headline}</strong>
      {#if summary.caption}<span>{summary.caption}</span>{/if}
    {/if}
  </div>
  <small class="insight-foot">{stats.observed} of {stats.days} {tracker.id === 'lifestyle:water-intake' ? 'days with intake records' : 'days recorded'}{stats.unknown ? ' · ' + stats.unknown + ' unknown' : ''}
    {#if stats.events} · {stats.events} {stats.events === 1 ? 'entry' : 'entries'}{/if}
    {#if summary.series} · {summary.series.samples} values{/if}
    {#if tracker.kind === 'presence' && summary.series} · {measurementText(summary.series.average, summary.series.unit, summary.series.measure)} average{/if}
  </small>
</article>
