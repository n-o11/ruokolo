<script lang="ts">
  import { CalendarDays, ChevronLeft, ChevronRight } from './icons';
  import { parseLocalDate, shiftLocalDate, type LocalDate } from '$lib/domain/local-date';

  let { date, today, select }: { date: LocalDate; today: LocalDate; select: (date: LocalDate) => void } = $props();
  let first = $derived(shiftLocalDate(date, -((new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7)));
  let days = $derived(Array.from({ length: 7 }, (_, index) => shiftLocalDate(first, index)));
  const month = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const full = new Intl.DateTimeFormat('en', { dateStyle: 'full', timeZone: 'UTC' });
  const weekday = new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' });

  function pick(value: string) {
    if (!value) return;
    const selected = parseLocalDate(value);
    if (selected <= today) select(selected);
  }

  function goForward() {
    const next = shiftLocalDate(date, 7);
    select(next > today ? today : next);
  }
</script>

<section class="week" aria-label="Date navigation">
  <div class="week-heading">
    <strong>{month.format(new Date(date + 'T00:00:00Z'))}</strong>
    <div class="week-actions">
      <button class="text-button" type="button" disabled={date === today} onclick={() => select(today)}>Today</button>
      <label class="icon-button date-picker" title="Open date picker">
        <CalendarDays size={19} />
        <input aria-label="Log date" type="date" min="0001-01-01" max={today} value={date}
          onchange={(event) => pick(event.currentTarget.value)} />
      </label>
      <button class="icon-button" type="button" aria-label="Previous week" disabled={date < '0001-01-08'}
        onclick={() => select(shiftLocalDate(date, -7))}><ChevronLeft size={20} /></button>
      <button class="icon-button" type="button" aria-label="Next week" disabled={days[6] >= today}
        onclick={goForward}><ChevronRight size={20} /></button>
    </div>
  </div>
  <div class="week-days">
    {#each days as day (day)}
      <button type="button" class:current={day === today} aria-pressed={day === date}
        aria-label={full.format(new Date(day + 'T00:00:00Z'))} disabled={day > today} onclick={() => select(day)}>
        <span>{weekday.format(new Date(day + 'T00:00:00Z'))}</span>
        <strong>{Number(day.slice(-2))}</strong>
      </button>
    {/each}
  </div>
</section>
