<script lang="ts">
  import TrackerGlyph from '$lib/ui/TrackerGlyph.svelte';
  import { locale, translate as t } from '$lib/i18n';
  import { displayName } from '$lib/presentation';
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
      <h2>{index ? t("Previous period", $locale) : t("Selected period", $locale)}</h2>
      <p class="journal-key">{formatRange(period)}</p>
      {#each trackers as tracker (tracker.id)}
        {@const Icon = trackerIcon(tracker)}
        {@const summary = insightSummary(history, tracker, period, today)}
        {@const stats = summary.stats}
        {@const answers = tracker.kind === 'presence' ? periodAnswers(history, tracker, period, today) : undefined}
        <article aria-label={displayName(tracker, $locale)}>
          <div class="section-heading">
            <h3><TrackerGlyph {tracker} size={17} /> {displayName(tracker, $locale)}</h3>
            {#if answers}
              <strong>{answers.counts.positive} {t("Yes ·", $locale)} {answers.counts.negative} {t("No", $locale)}</strong>
            {:else}
              <strong>{t(summary.headline, $locale)}</strong>
            {/if}
          </div>
          {#if answers}
            {@const counts = answers.counts}
            <div class="insight-days" aria-hidden="true">
              {#each summary.days as {date}}
                <span data-state={answers.recent.get(date) ?? 'missing'}></span>
              {/each}
            </div>
            <small>{counts.unknown} {t("unknown ·", $locale)} {counts.missing} {t("unrecorded", $locale)}{counts.conflict ? ' · ' + counts.conflict + t(" conflicting", $locale) : ''}{stats.days > 30 ? t(" · Last 30 days shown", $locale) : ''}</small>
          {:else}
            <small>{t(summary.caption, $locale)}{summary.series ? ' · ' + summary.series.samples + t(" values", $locale) : ''} · {stats.observed} {t("of", $locale)} {stats.days} {tracker.id === 'lifestyle:water-intake' ? t("days with intake records", $locale) : t("days recorded", $locale)}</small>
          {/if}
        </article>
      {/each}
    </section>
  {/each}
</div>
{#if trackers.some(tracker => tracker.kind === 'presence')}
  <div class="day-key"><span>{t("● Yes", $locale)}</span><span>{t("━ No", $locale)}</span><span>{t("· Unrecorded", $locale)}</span><span>{t("? Unknown", $locale)}</span><span>{t("± Conflict", $locale)}</span></div>
{/if}
<p class="pattern-caution">{t("You may have logged more on some days. Other changes or chance can explain differences. These records cannot prove cause.", $locale)}</p>
