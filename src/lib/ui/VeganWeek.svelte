<script lang="ts">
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

<ul class="plain-list vegan-week" aria-label="Vegan observations by day">
  {#each calendarDays(weekAt(start)) as date (date)}
    {@const state = trackerDay(history, 'abstinence:vegan-day', date, today).state}
    {@const label = formatDate(date) + ' · ' + states[state].label}
    <li>
      <span>{formatDate(date, { weekday: 'short' })}</span>
      {#if state === 'future'}
        <span class="day-mark" data-state={state} title={label}>{states[state].symbol}<span class="sr-only">{label}</span></span>
      {:else}
        <a class="day-mark" data-state={state} href={resolve('/') + journalFragment(date, 'abstinence:vegan-day')} title={label} aria-label={label}>{states[state].symbol}</a>
      {/if}
    </li>
  {/each}
</ul>
