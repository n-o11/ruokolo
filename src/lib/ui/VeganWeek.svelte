<script lang="ts">
  import { locale, translate as t } from '$lib/i18n';
  import { resolve } from '$app/paths';
  import { journalFragment } from '$lib/domain/journal-navigation';
  import { trackerDay, type History } from '$lib/domain/analytics';
  import { calendarDays, formatDate, weekAt } from '$lib/domain/periods';
  import type { LocalDate } from '$lib/domain/local-date';

  let { start, today, history }: { start: LocalDate; today: LocalDate; history: History } = $props();
  const states = {
    positive: { symbol: '✓', label: 'Confirmed' }, negative: { symbol: '−', label: 'No' },
    unknown: { symbol: '?', label: 'Unknown' }, missing: { symbol: '·', label: 'Not recorded' },
    future: { symbol: '◌', label: 'Future' }
  };
</script>

<ul class="plain-list vegan-week" aria-label={t("Vegan observations by day", $locale)}>
  {#each calendarDays(weekAt(start)) as date (date)}
    {@const state = trackerDay(history, 'abstinence:vegan-day', date, today).state}
    {@const label = formatDate(date) + ' · ' + t(states[state].label, $locale)}
    <li>
      <span>{formatDate(date, { weekday: 'short' })}</span>
      {#if state === 'future'}
        <span class="day-mark" data-state={state} title={t(label, $locale)}>{t(states[state].symbol, $locale)}<span class="sr-only">{t(label, $locale)}</span></span>
      {:else}
        <a class="day-mark" data-state={state} href={resolve('/') + journalFragment(date, 'abstinence:vegan-day')} title={t(label, $locale)} aria-label={t(label, $locale)}>{t(states[state].symbol, $locale)}</a>
      {/if}
    </li>
  {/each}
</ul>
