<script lang="ts">
  import { locale, translate as t } from '$lib/i18n';
  import { displayName } from '$lib/presentation';
  import { resolve } from '$app/paths';
  import { toggleDaily, type DayChallenge } from '$lib/data/challenges';
  import type { Undo } from '$lib/data/logging';
  import { completedDays, ongoingDaily, quickDaily } from '$lib/domain/challenges';
  import { formatDate } from '$lib/domain/periods';
  import type { LocalDate } from '$lib/domain/local-date';
  import { Check, ChevronRight } from './icons';
  import { challengeSymbolIcons } from './challenge-icons';
  import ManualChallengeEditor from './ManualChallengeEditor.svelte';
  import Sheet from './Sheet.svelte';

  let { date, today, rows, mutate, advanced = false }: {
    date: LocalDate; today: LocalDate; rows: DayChallenge[]; advanced?: boolean;
    mutate: (action: () => Promise<Undo>, message: string) => Promise<boolean>;
  } = $props();
  let selected = $state<DayChallenge>();
  let expanded = $state(false);

  function log(row: DayChallenge) {
    if (!quickDaily(row.period.rules) || row.record?.items || row.record?.amount !== undefined ||
        (row.record && !row.done)) { selected = row; return; }
    void mutate(() => toggleDaily(row.challenge.id, date, today),
      row.name + (row.done ? t(" cleared", $locale) : t(" recorded", $locale)) + ' · ' + formatDate(date));
  }
</script>

{#if rows.length}
  <section class="log-group today-challenges" aria-label={t("Daily challenges", $locale)}>
    <div class="section-heading">
      <h2>{t("Challenges", $locale)}</h2>
      <a class="text-button" href={resolve('/challenges')}>{t("View all", $locale)} <ChevronRight size={16}/></a>
    </div>
    <div class="tile-grid">
      {#each (expanded ? rows : rows.slice(0, 2)) as row (row.challenge.id)}
        {@const Icon = challengeSymbolIcons[row.challenge.symbol]}

        {#if row.period.rules.source.kind !== 'manual'}
          <a class="linked-challenge-summary" href={resolve('/challenges')}>
            <span>{displayName(row.challenge, $locale)}</span>
            <small>{ongoingDaily(row.period) ? completedDays(row.total) : row.total + ' / ' + row.target}</small>
            <ChevronRight size={16} />
          </a>
        {:else}
        <article class="tracker-tile" class:simple-tile={!advanced} aria-label={displayName(row.challenge, $locale)} data-observation={row.state ?? 'missing'}>
          <button type="button" class="tile-name" aria-label={t("Challenge details: ", $locale) + displayName(row.challenge, $locale)}
            onclick={() => { selected = row; }}>
            <span class="tile-icon" style:--tracker-colour={row.challenge.color}><Icon size={20} /></span>
            <span class="tracker-copy"><strong>{displayName(row.challenge, $locale)}</strong>
              <small>{ongoingDaily(row.period) ? completedDays(row.total) : row.total + t(" of ", $locale) + row.target + t(" days", $locale)}</small>
            </span>
          </button>
          <button type="button" class="tile-main" aria-label={(row.period.rules.kind === 'minimum' ? t("Edit progress: ", $locale) : row.done ? t("Undo progress: ", $locale) : t("Record progress: ", $locale)) + displayName(row.challenge, $locale)}
            onclick={() => log(row)}>
            <span class="tile-state">{#if quickDaily(row.period.rules)}<Check size={17} class={row.done ? 'check-saved' : ''}/>{/if}{row.record?.amount !== undefined ? row.record.amount + ' ' + (row.record.unit ?? '') : row.done ? t("Undo", $locale) : quickDaily(row.period.rules) ? t("Complete", $locale) : t("Log", $locale)}</span>
          </button>
        </article>
        {/if}
      {/each}
    </div>
    {#if rows.length > 2}
      <button class="text-button" aria-expanded={expanded} onclick={() => expanded = !expanded}>
        {expanded ? t("Show fewer", $locale) : t("Show ", $locale) + (rows.length - 2) + t(" more challenges", $locale)}
      </button>
    {/if}
  </section>
{/if}

{#if selected}
  <Sheet title={t("Progress · ", $locale) + displayName(selected.challenge, $locale)} close={() => { selected = undefined; }}>
    <ManualChallengeEditor challenge={selected.challenge} period={selected.period} {date} {today}
      records={selected.record ? new Map([[date, selected.record]]) : new Map()} fixedDate close={() => { selected = undefined; }} />
  </Sheet>
{/if}
