<script lang="ts">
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
      row.name + (row.done ? ' cleared' : ' recorded') + ' · ' + formatDate(date));
  }
</script>

{#if rows.length}
  <section class="log-group today-challenges" aria-label="Daily challenges">
    <div class="section-heading">
      <h2>Challenges</h2>
      <a class="text-button" href={resolve('/challenges')}>View all <ChevronRight size={16}/></a>
    </div>
    <div class="tile-grid">
      {#each (expanded ? rows : rows.slice(0, 2)) as row (row.challenge.id)}
        {@const Icon = challengeSymbolIcons[row.challenge.symbol]}

        <article class="tracker-tile" class:simple-tile={!advanced} aria-label={row.challenge.name} data-observation={row.state ?? 'missing'}>
          <button type="button" class="tile-name" aria-label={'Challenge details: ' + row.challenge.name}
            onclick={() => { selected = row; }}>
            <span class="tile-icon" style:--tracker-colour={row.challenge.color}><Icon size={20} /></span>
            <span class="tracker-copy"><strong>{row.challenge.name}</strong>
              <small>{ongoingDaily(row.period) ? completedDays(row.total) : row.total + ' of ' + row.target + ' days'}</small>
            </span>
          </button>
          <button type="button" class="tile-main" aria-label={(row.period.rules.kind === 'minimum' ? 'Edit progress: ' : row.done ? 'Undo progress: ' : 'Record progress: ') + row.challenge.name}
            onclick={() => log(row)}>
            <span class="tile-state">{#if quickDaily(row.period.rules)}<Check size={17} class={row.done ? 'check-saved' : ''}/>{/if}{row.record?.amount !== undefined ? row.record.amount + ' ' + (row.record.unit ?? '') : row.done ? 'Undo' : quickDaily(row.period.rules) ? 'Complete' : 'Log'}</span>
          </button>
        </article>
      {/each}
    </div>
    {#if rows.length > 2}
      <button class="text-button" aria-expanded={expanded} onclick={() => expanded = !expanded}>
        {expanded ? 'Show fewer' : 'Show ' + (rows.length - 2) + ' more challenges'}
      </button>
    {/if}
  </section>
{/if}

{#if selected}
  <Sheet title={'Progress · ' + selected.challenge.name} close={() => { selected = undefined; }}>
    <ManualChallengeEditor challenge={selected.challenge} period={selected.period} {date} {today}
      records={selected.record ? new Map([[date, selected.record]]) : new Map()} fixedDate close={() => { selected = undefined; }} />
  </Sheet>
{/if}
