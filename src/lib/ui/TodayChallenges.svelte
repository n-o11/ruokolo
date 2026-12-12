<script lang="ts">
  import { liveQuery } from 'dexie';
  import { db } from '$lib/data/database';
  import { toggleDaily } from '$lib/data/challenges';
  import { linkedDayState, visibleOnToday, quickDaily, completionState, challengePeriods, type Challenge, type ChallengePeriod, type ManualProgress } from '$lib/domain/challenges';
  import type { LocalDate } from '$lib/domain/local-date';
  import { observationLabels } from '$lib/domain/trackers';
  import { stateIcons } from "./icons";
  import { challengeSymbolIcons } from './challenge-icons';
  import ManualChallengeEditor from './ManualChallengeEditor.svelte';
  import Sheet from './Sheet.svelte';

  let { date, today, advanced = false }: { date: LocalDate; today: LocalDate; advanced?: boolean } = $props();
  type Row = { challenge: Challenge; period: ChallengePeriod; record?: ManualProgress; done?: boolean };
  let loaded = $state.raw<{ date: LocalDate; rows: Row[] }>();
  let rows = $derived(loaded?.date === date ? loaded?.rows ?? [] : []);
  let selected = $state<Row>();
  let error = $state('');

  $effect(() => {
    const day = date, now = today;
    const subscription = liveQuery(() => db.transaction('r', [db.challenges, db.challengeProgress, db.dailyObservations, db.logEntries, db.days], async () => {
      const challenges = (await db.challenges.toArray()).filter((item) => item.status === 'active');
      const eligible = challenges.flatMap((challenge) => {
        if (challenge.breaks.some((range) => day >= range.start && (!range.end || day <= range.end))) return [];
        const period = [...challengePeriods(challenge.revisions, now)].find(({ start, end }) => day >= start && (!end || day <= end));
        return period && visibleOnToday(period.rules, challenge.showOnToday)
          ? [{ challenge, period }] : [];
      });
      const records = await db.challengeProgress.bulkGet(eligible.map(({ challenge }) => [challenge.id, day]));
      const history = new Map([[day, await db.readDay(day)]]);
      return eligible.map((row, index): Row => {
        const { rules } = row.period;
        if (!('trackerId' in rules.source)) return { ...row, record: records[index], done: records[index]?.state === 'positive' };
        const state = linkedDayState(rules, history, day, now);
        const done = state === completionState(rules);
        return { ...row, done, record: state === 'missing' ? undefined :
          { challengeId: row.challenge.id, date: day, state: done ? 'positive' : state === 'unknown' ? 'unknown' : 'negative' } };
      });
    })).subscribe({
      next: (value) => { loaded = { date: day, rows: value }; },
      error: () => { error = 'Daily challenge progress could not be loaded.'; }
    });
    return () => subscription.unsubscribe();
  });

  async function log(row: Row) {
    error = '';
    if (!quickDaily(row.period.rules)) { selected = row; return; }
    try { await toggleDaily(row.challenge.id, date, today); }
    catch (issue) { error = issue instanceof Error ? issue.message : 'Progress could not be saved.'; }
  }
</script>

{#if rows.length || error}
  <section class="log-group today-challenges" aria-label="Daily challenges">
    <h2>Challenges</h2>
    {#if error}<p role="alert">{error}</p>{/if}
    <div class="tile-grid">
      {#each rows as row (row.challenge.id)}
        {@const Icon = challengeSymbolIcons[row.challenge.symbol]}
        {@const StateIcon = stateIcons[row.record?.state ?? "missing"]}
        <article class="tracker-tile" class:simple-tile={!advanced} aria-label={row.challenge.name} data-observation={row.record?.state ?? 'missing'}>
          <button type="button" class="tile-main" aria-label={(row.period.rules.kind === 'minimum' ? 'Edit progress: ' : row.done ? 'Undo progress: ' : 'Record progress: ') + row.challenge.name}
            onclick={() => log(row)}>
            <span class="tile-icon" style:color={row.challenge.color}><Icon size={21} /></span>
            <strong>{row.challenge.name}</strong>
            <span class="tile-state"><StateIcon size={14} />{observationLabels[row.record?.state ?? 'missing']}</span>
            {#if row.record?.amount !== undefined}<span class="tile-value">{row.record.amount} {row.record.unit ?? ''}</span>{/if}
          </button>
          {#if row.period.rules.source.kind === 'manual'}
          <button type="button" class="icon-button tile-menu" aria-label={'Challenge details: ' + row.challenge.name}
            onclick={() => { selected = row; }}>···</button>
          {/if}
        </article>
      {/each}
    </div>
  </section>
{/if}

{#if selected}
  <Sheet title={'Progress · ' + selected.challenge.name} close={() => { selected = undefined; }}>
    <ManualChallengeEditor challenge={selected.challenge} period={selected.period} {date} {today}
      records={selected.record ? new Map([[date, selected.record]]) : new Map()} fixedDate close={() => { selected = undefined; }} />
  </Sheet>
{/if}
