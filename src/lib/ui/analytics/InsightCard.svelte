<script lang="ts">
  import {ratingText} from '$lib/domain/tracker-input';
  import TrackerGlyph from '$lib/ui/TrackerGlyph.svelte';
  import TrackerDetailName from '$lib/ui/TrackerDetailName.svelte';
  import { locale, translate as t } from '$lib/i18n';
  import { displayName } from '$lib/presentation';
  import { insightSummary, insightCoverage } from '$lib/domain/insight-presentation';
  import { type History } from '$lib/domain/analytics';
  import { type DateRange } from '$lib/domain/periods';
  import type { LocalDate } from '$lib/domain/local-date';
  import { type TrackerDefinition } from '$lib/domain/trackers';

  let { tracker, history, range, today, open }: {
    tracker: TrackerDefinition; history: History; range: DateRange; today: LocalDate; open: () => void;
  } = $props();

  let summary = $derived(insightSummary(history, tracker, range, today));
  let stats = $derived(summary.stats);
  let answered = $derived(stats.positive + stats.negative);
</script>

<article class="insight-tile" aria-label={displayName(tracker, $locale)}>
  <button class="insight-open" type="button" aria-label={t("Open statistics for ", $locale) + displayName(tracker, $locale)} aria-haspopup="dialog" onclick={open}></button>
  <h3><TrackerGlyph {tracker} size={17} /> <TrackerDetailName name={displayName(tracker, $locale)} />{#if tracker.archived}<small>{t("Archived", $locale)}</small>{/if}</h3>
  <div class="insight-stat">
    {#if tracker.kind === 'presence' && answered}
      <strong>{stats.positive} {t("of", $locale)} {answered} {answered === 1 ? t("day", $locale) : t("days", $locale)}</strong>
    {:else}
      <strong>{summary.rating ? ratingText(tracker,summary.headline,$locale) : t(summary.headline,$locale)}</strong>
      {#if summary.caption}<span>{t(summary.caption, $locale)}</span>{/if}
    {/if}
  </div>
  <small class="insight-coverage">{insightCoverage(summary,$locale)}</small>
</article>
