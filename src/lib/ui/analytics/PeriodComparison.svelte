<script lang="ts">
  import type { History } from '$lib/domain/analytics';
  import type { LocalDate } from '$lib/domain/local-date';
  import type { TrackerDefinition } from '$lib/domain/trackers';
  import { insightSummary } from '$lib/domain/insight-presentation';
  import { formatRange, type DateRange } from '$lib/domain/periods';
  import { trackerIcon } from '../icons';
  import { periodAnswers } from '$lib/domain/patterns';

  let { history, today, range, previous, trackers }: {
    history: History; today: LocalDate; range: DateRange; previous: DateRange; trackers: TrackerDefinition[];
  } = $props();
</script>

<div class="period-comparison">
  {#each [range, previous] as period, index}
    <section>
      <h2>{index ? 'Previous period' : 'Selected period'}</h2>
      <p class="journal-key">{formatRange(period)}</p>
      {#each trackers as tracker (tracker.id)}
        {@const Icon = trackerIcon(tracker)}
        {@const summary = insightSummary(history, tracker, period, today)}
        {@const stats = summary.stats}
        {@const answers = tracker.kind === 'presence' ? periodAnswers(history, tracker, period, today) : undefined}
        <article aria-label={tracker.name}>
          <div class="section-heading">
            <h3><Icon size={17} /> {tracker.name}</h3>
            {#if answers}
              <strong>{answers.counts.positive} Yes · {answers.counts.negative} No</strong>
            {:else}
              <strong>{summary.headline}</strong>
            {/if}
          </div>
          {#if answers}
            {@const counts = answers.counts}
            <div class="insight-days" aria-hidden="true">
              {#each summary.days as {date}}
                <span data-state={answers.recent.get(date) ?? 'missing'}></span>
              {/each}
            </div>
            <small>{counts.unknown} unknown · {counts.missing} unrecorded{counts.conflict ? ' · ' + counts.conflict + ' conflicting' : ''}{stats.days > 30 ? ' · Last 30 days shown' : ''}</small>
          {:else}
            <small>{summary.caption}{summary.series ? ' · ' + summary.series.samples + ' values' : ''} · {stats.observed} of {stats.days} {tracker.id === 'lifestyle:water-intake' ? 'days with intake records' : 'days recorded'}</small>
          {/if}
        </article>
      {/each}
    </section>
  {/each}
</div>
{#if trackers.some(tracker => tracker.kind === 'presence')}
  <div class="day-key"><span>● Yes</span><span>━ No</span><span>· Unrecorded</span><span>? Unknown</span><span>± Conflict</span></div>
{/if}
<p class="pattern-caution">You may have logged more on some days. Other changes or chance can explain differences. These records cannot prove cause.</p>
