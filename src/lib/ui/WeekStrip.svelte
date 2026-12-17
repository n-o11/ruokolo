<script lang="ts">
  import { locale, translate as t } from '$lib/i18n';
  import { ChevronDown, ChevronLeft, ChevronRight } from './icons';
  import { parseLocalDate, shiftLocalDate, type LocalDate } from '$lib/domain/local-date';

  let { date, today, select, locked }: {
    date: LocalDate; today: LocalDate; select: (date: LocalDate) => void; locked: boolean;
  } = $props();
  const formatter = $derived(new Intl.DateTimeFormat($locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }));
  let input: HTMLInputElement;

  function arrows(event: KeyboardEvent) {
    if (event.target === input || event.altKey || event.metaKey || event.ctrlKey || locked) return;
    if (event.key === 'ArrowLeft' && date > '0001-01-01') select(shiftLocalDate(date, -1));
    if (event.key === 'ArrowRight' && date < today) select(shiftLocalDate(date, 1));
  }
</script>

<div class="date-line" role="group" aria-label={t("Date navigation", $locale)}>
  <button onkeydown={arrows} class="text-button" type="button" disabled={locked} onclick={() => input.showPicker()}>
    {formatter.format(new Date(date + 'T00:00:00Z'))}<ChevronDown size={16} />
  </button>
  <input class="sr-only" bind:this={input} tabindex="-1" aria-label={t("Log date", $locale)} type="date"
    min="0001-01-01" max={today} value={date} disabled={locked} onchange={() => {
      if (input.value && input.validity.valid) select(parseLocalDate(input.value));
      else input.value = date;
    }} />
  <button onkeydown={arrows} class="icon-button" disabled={locked || date <= '0001-01-01'} aria-label={t("Previous day", $locale)}
    onclick={() => select(shiftLocalDate(date, -1))}><ChevronLeft size={20} /></button>
  <button onkeydown={arrows} class="icon-button" disabled={locked || date >= today} aria-label={t("Next day", $locale)}
    onclick={() => select(shiftLocalDate(date, 1))}><ChevronRight size={20} /></button>
</div>
