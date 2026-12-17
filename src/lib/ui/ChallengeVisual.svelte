<script lang="ts">
  import { locale, translate as t, formatNumber } from '$lib/i18n';
  import { challengeSymbolIcons } from './challenge-icons';
  import { quickDaily, type Challenge, type ChallengePeriod, type challengeResult } from '$lib/domain/challenges';
  import { calendarDays, formatDate } from '$lib/domain/periods';
  import type { LocalDate } from '$lib/domain/local-date';

  let { challenge, period, result, today, edit }: {
    challenge: Challenge; period: ChallengePeriod; result: ReturnType<typeof challengeResult>;
    today: LocalDate; edit: (date: LocalDate) => void;
  } = $props();

  let Icon = $derived(challenge.style === 'circles' ? challengeSymbolIcons.circle : challengeSymbolIcons[challenge.symbol]);
  let count = $derived(Math.min(30, Math.ceil(result.target)));
  let proportion = $derived(result.target > 0 ? Math.min(1, result.total / result.target) : 0);
  let entries = $derived(new Map(result.cells.map((cell) => [cell.date, cell])));
  let finite = $derived(period.end ? [...calendarDays({ start: period.start, end: period.end })] : result.cells.map(({ date }) => date));
  let shown = $derived(finite.length > 42 ? finite.slice(-42) : finite);
</script>

{#if challenge.style === 'calendar'}
  <div class="challenge-calendar" aria-label={t("Progress by date", $locale)} role="group">
    {#each shown as date (date)}
      {@const cell = entries.get(date)}
      {@const label = formatDate(date) + ' · ' + (date > today ? t("Future", $locale) : !cell ? t("Paused or archived date", $locale) :
        cell.achieved ? t("Recorded toward target", $locale) : cell.state === 'unknown' ? t("Unknown", $locale) : cell.state === 'missing' ? t("Not recorded", $locale) : t("Recorded", $locale))}
      {#if cell && challenge.status === 'active' && (quickDaily(period.rules) || period.rules.source.kind === 'manual')}
        <button type="button" class="challenge-day" class:filled={cell.achieved}
          aria-label={t(label, $locale)} title={t(label, $locale)} onclick={() => edit(date)}>{Number(date.slice(-2))}{cell.state === 'unknown' ? '?' : ''}</button>
      {:else}
        <span class="challenge-day" class:filled={cell?.achieved} class:future={date > today} title={t(label, $locale)}>
          {Number(date.slice(-2))}{cell?.state === 'unknown' ? '?' : ''}
          <span class="sr-only">{t(label, $locale)}</span>
        </span>
      {/if}
    {/each}
  </div>
  {#if finite.length > shown.length}<p class="journal-key">{t("Showing the last", $locale)} {shown.length} {t("calendar positions in this period.", $locale)}</p>{/if}
{:else if challenge.style === 'bar' || period.rules.kind === 'limit'}
  <meter min="0" max={Math.max(result.target, result.total, 1)} value={result.total}
    aria-label={period.rules.kind === 'limit' ? t("Recorded toward limit", $locale) : t("Progress toward target", $locale)}></meter>
{:else}
  <div class="unit-grid" aria-hidden="true">
    {#each Array(count) as _, index}
      <Icon size={26} strokeWidth={1.5} class={index < Math.floor(proportion * count) ? 'filled-unit' : 'empty-unit'} />
    {/each}
  </div>
  <span class="sr-only">{t("Progress units:", $locale)} {formatNumber(result.total, $locale)} {t("of", $locale)} {formatNumber(result.target, $locale)}.</span>
{/if}
