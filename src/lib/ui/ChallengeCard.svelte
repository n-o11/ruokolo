<script lang="ts">
  import { toggleDaily, deleteChallenge } from '$lib/data/challenges';
  import { quickDaily } from '$lib/domain/challenges';
  import { resolve } from '$app/paths';
  import { journalFragment } from '$lib/domain/journal-navigation';
  import { displayNumber, type History } from '$lib/domain/analytics';
  import { sameRules, challengeKinds, challengePeriods, challengeResult, progressLabels, type Challenge, type ChallengeStatus, type ManualProgress } from '$lib/domain/challenges';
  import type { LocalDate } from '$lib/domain/local-date';
  import { dayCount, formatDate, formatRange } from '$lib/domain/periods';
  import { plantCategories, type Plant } from '$lib/domain/plants';
  import type { TrackerDefinition } from '$lib/domain/trackers';
  import ChallengeVisual from './ChallengeVisual.svelte';
  import ManualChallengeEditor from './ManualChallengeEditor.svelte';
  import Sheet from './Sheet.svelte';
  import VeganWeek from './VeganWeek.svelte';
  import QuickPlantLog from './QuickPlantLog.svelte';
  import { Ellipsis, Plus } from './icons';
  import { challengeSymbolIcons } from './challenge-icons';

  let { challenge, today, history, records, plants, trackers, edit, changeStatus }: {
    challenge: Challenge; today: LocalDate; history: History; records: Map<LocalDate, ManualProgress>;
    plants: Plant[]; trackers: TrackerDefinition[]; edit: () => void; changeStatus: (status: ChallengeStatus) => void;
  } = $props();

  let shownStart = $state<LocalDate>();
  let logDate = $state<LocalDate>();
  let loggingPlants = $state(false);
  let actionsOpen = $state(false);
  let Icon = $derived(challengeSymbolIcons[challenge.symbol]);
  let periods = $derived.by(() => {
    const inactiveFrom = challenge.status !== 'active' ? challenge.breaks.at(-1)?.start : undefined;
    return [...challengePeriods(challenge.revisions, today)].filter(({ start }) => !inactiveFrom || start < inactiveFrom);
  });
  let actual = $derived(periods.find((period) => period.start <= today && (!period.end || period.end >= today)) ??
    periods.find((period) => period.start > today) ?? periods.at(-1));
  let period = $derived(periods.find(({ start }) => start === shownStart) ?? actual);
  let rows = $derived(periods.map((slot) => ({ period: slot, result: challengeResult(challenge, slot, today, history, records, plants) })));
  let row = $derived(rows.find((item) => item.period.start === period?.start));
  let plantWeeks = $derived(rows.filter((item) => item.period.rules.source.kind === 'plants' && item.period.rules.recurrence === 'week' && item.result.closed));
  let measuredWeeks = $derived(plantWeeks.filter(({ result }) => result.total > 0));
  let veganWeeks = $derived(rows.filter(({ period }) => period.rules.source.kind === 'dietary' &&
    period.rules.source.trackerId === 'abstinence:vegan-day' && period.rules.recurrence === 'week'));
  let source = $derived(period?.rules.source);
  let linked = $derived(source && 'trackerId' in source ? trackers.find(({ id }) => id === source.trackerId) : undefined);
  let pending = $derived(challenge.revisions.find((revision, index) => index > 0 && revision.effective > today &&
    !sameRules(revision.rules, challenge.revisions[index - 1].rules)));

  let error = $state('');
  let overall = $derived(challenge.revisions.at(-1)!.rules);

  async function toggle(date: LocalDate) {
    error = '';
    try { await toggleDaily(challenge.id, date, today); }
    catch (issue) { error = issue instanceof Error ? issue.message : 'Could not update progress.'; }
  }

  async function remove() {
    actionsOpen = false;
    if (!confirm('Permanently delete "' + challenge.name + '" and its manual progress and history? Journal entries and trackers will be kept.')) return;
    try { await deleteChallenge(challenge.id); }
    catch { error = 'Could not delete the challenge.'; }
  }

  function selectDay(date: LocalDate) {
    if (period && quickDaily(period.rules)) void toggle(date);
    else logDate = date;
  }

  function label(slot: NonNullable<typeof period>) {
    return slot.end ? formatRange({ start: slot.start, end: slot.end }) : 'Since ' + formatDate(slot.start);
  }
</script>

<article class="challenge-card" aria-label={challenge.name} style:--challenge-color={challenge.color}>
  <header class="challenge-heading">
    <h2><Icon size={20} aria-hidden="true" /> {challenge.name}</h2>
    <div class="actions">
      {#if challenge.status !== 'active'}<span class="challenge-status">{progressLabels[challenge.status]}</span>{/if}
      <details class="challenge-menu" bind:open={actionsOpen}>
        <summary class="icon-button" aria-label={'Actions for ' + challenge.name}><Ellipsis size={21} /></summary>
        <div class="menu-items">
          <button type="button" aria-label={'Edit ' + challenge.name} onclick={() => { actionsOpen = false; edit(); }}>Edit</button>
          {#if challenge.status === 'active'}
            <button type="button" onclick={() => { actionsOpen = false; changeStatus('paused'); }}>Pause</button>
            <button type="button" onclick={() => { actionsOpen = false; changeStatus('archived'); }}>Archive</button>
          {:else}
            <button type="button" onclick={() => { actionsOpen = false; changeStatus('active'); }}>{challenge.status === 'archived' ? 'Restore' : 'Resume'}</button>
            {#if challenge.status === 'paused'}<button type="button" onclick={() => { actionsOpen = false; changeStatus('archived'); }}>Archive</button>{/if}
          {/if}
          <button type="button" onclick={remove}>Delete</button>
        </div>
      </details>
    </div>
  </header>
  {#if error}<p role="alert">{error}</p>{/if}
  {#if row && period}
    {@const { result } = row}
    {@const kind = period.rules.kind}
    <p class="challenge-period">{label(period)}</p>
    {@const current = result.cells.find(cell => cell.date === today)}
    {@const actionable = current && challenge.status === 'active'}
    {@const largeVisual = challenge.style === 'calendar'
      ? (period.end ? dayCount({ start: period.start, end: period.end }) : result.cells.length) > 7
      : challenge.style !== 'bar' && result.target > 7 && kind !== 'limit'}
    <div class="challenge-numbers">
      <strong>{displayNumber(result.total)} <span>/ {displayNumber(result.target)}{period.rules.unit && kind !== 'minimum' ? ' ' + period.rules.unit : ''}</span></strong>
      {#if actionable && quickDaily(period.rules)}
        <button type="button" class:primary={!current?.achieved} onclick={() => toggle(today)}>{current?.achieved ? 'Undo today' : 'Complete today'}</button>
      {:else if actionable && linked}
        <a class="text-button" href={resolve('/') + journalFragment(today, linked.id)}>Log {linked.name}</a>
      {:else if actionable && source?.kind === 'plants'}
        <button type="button" class="primary" onclick={() => { loggingPlants = true; }}><Plus size={17} /> Log plants</button>
      {:else if actionable && source?.kind === 'manual'}
        <button type="button" class="primary" onclick={() => { logDate = today; }}>Record progress</button>
      {:else}
        <span class="challenge-status">{progressLabels[result.status]}</span>
      {/if}
    </div>
    {#if source?.kind === 'dietary' && source.trackerId === 'abstinence:vegan-day' && period.rules.recurrence === 'week'}
      <VeganWeek start={period.start} {today} {history} />
    {:else if largeVisual}
      <meter min="0" max={Math.max(result.target, result.total, 1)} value={result.total} aria-label="Progress toward target"></meter>
    {:else}
      <ChallengeVisual {challenge} {period} {result} {today} edit={selectDay} />
    {/if}
    <details class="journal-picker challenge-details">
      <summary>Challenge details</summary>
      {#if largeVisual}
        <ChallengeVisual {challenge} {period} {result} {today} edit={selectDay} />
      {/if}
      <p class="journal-key">{progressLabels[result.status]} &middot; {overall.recurrence === 'once' ? overall.end ? 'Fixed duration' : 'Ongoing' : 'Calendar ' + overall.recurrence}</p>
      {#if overall.recurrence !== 'once'}
        <p class="journal-key">Overall &middot; {formatDate(overall.start)} &ndash; {overall.end ? formatDate(overall.end) : 'Open-ended'}</p>
      {/if}
      {#if pending}<p class="journal-key">Next change takes effect {formatDate(pending.effective)}.</p>{/if}
      {#if linked && current && challenge.status === 'active' && quickDaily(period.rules)}
        <a class="text-button" href={resolve('/') + journalFragment(today, linked.id)}>Open {linked.name} in journal</a>
      {/if}
      {#if source?.kind === 'manual' && period.start <= today}
        <button type="button" class="text-button" onclick={() => { logDate = period.end && period.end < today ? period.end : today; }}>Record or correct progress</button>
      {/if}
    {#if challenge.description}<p class="challenge-description">{challenge.description}</p>{/if}
    <p class="journal-key">{challengeKinds[kind]}</p>
    {#if kind === 'minimum'}<p class="journal-key">Days reaching {period.rules.target} {period.rules.unit} per day</p>{/if}
    {#if kind === 'limit'}
      <p class="journal-key">{result.covered} of {result.eligible} elapsed days have adequate coverage. A limit is confirmed only after the period closes with adequate tracking.</p>
    {:else if source?.kind !== 'plants'}
      <p class="journal-key">{result.covered} of {result.eligible} elapsed days have known evidence.</p>
    {/if}
    {#if linked}
      <p class="journal-key">Linked to {linked.name}{linked.archived ? ' (archived)' : linked.enabled ? '' : ' (disabled)'}</p>
    {/if}

    {#if source?.kind === 'plants'}
      <section class="plant-results" aria-label="Plant diversity">
        <h3>Counted plants</h3>
        <p class="journal-key">Each identified plant counts once per period, including herbs and spices. This is Ruokolo’s counting convention.</p>
        {#if result.diversity.length}
          <p class="journal-key">
            {#each plantCategories as category}
              {@const count = result.diversity.filter(({ plant }) => plant.category === category).length}
              {#if count}<span>{category}: {count}</span>{/if}
            {/each}
          </p>
          <ul class="plain-list plant-breakdown">
            {#each result.diversity as { plant, sources } (plant.id)}
              <li><details><summary><strong>{plant.name}</strong> · {plant.category} · {sources.length} {sources.length === 1 ? 'entry' : 'entries'}</summary>
                <ul>
                  {#each sources as sourceEntry (sourceEntry.eventId)}
                    <li><a href={resolve('/') + journalFragment(sourceEntry.date, sourceEntry.trackerId)}>
                      {formatDate(sourceEntry.date)} · {sourceEntry.label || trackers.find(({ id }) => id === sourceEntry.trackerId)?.name || 'Journal event'}
                    </a></li>
                  {/each}
                </ul>
              </details></li>
            {/each}
          </ul>
        {:else}
          <p>Log the plants you ate to see them here.</p>
        {/if}
        <p class="journal-key">Weekly average: {measuredWeeks.length ? displayNumber(measuredWeeks.reduce((sum, item) => sum + item.result.total, 0) / measuredWeeks.length) : '—'}
          · Highest weekly diversity: {Math.max(0, ...rows.filter(({ period }) => period.rules.source.kind === 'plants' && period.rules.recurrence === 'week').map(({ result }) => result.total))}
          · Completed weekly targets: {plantWeeks.filter(({ result }) => result.status === 'reached').length}</p>
        <p class="journal-key">The average uses {measuredWeeks.length} completed {measuredWeeks.length === 1 ? 'week' : 'weeks'} with identified plants.</p>
      </section>
    {/if}
    {#if source?.kind === 'dietary' && source.trackerId === 'abstinence:vegan-day'}
      <section class="plant-results" aria-label="Vegan days">
        <h3>Confirmed vegan days</h3>
        {#if result.cells.some(({ achieved }) => achieved)}
          <ul class="plain-list vegan-dates">
            {#each result.cells.filter(({ achieved }) => achieved) as cell (cell.date)}
              <li><a href={resolve('/') + journalFragment(cell.date, 'abstinence:vegan-day')}>{formatDate(cell.date)}</a></li>
            {/each}
          </ul>
        {:else}<p>No confirmed vegan days in this period.</p>{/if}
        <p class="journal-key">{veganWeeks.reduce((sum, item) => sum + item.result.total, 0)} confirmed vegan days across weekly periods
          · {veganWeeks.filter(({ result }) => result.closed && result.status === 'reached').length} completed weekly targets</p>
      </section>
    {/if}
    </details>
  {/if}

  {#if rows.length > 1}
    <details class="journal-picker challenge-history">
      <summary>Challenge history</summary>
      <ul class="plain-list">
        {#each [...rows].reverse() as entry (entry.period.start)}
          <li><button type="button" aria-pressed={period?.start === entry.period.start}
            onclick={() => { shownStart = entry.period.start; }}>
            <span>{label(entry.period)}</span><strong>{displayNumber(entry.result.total)} / {displayNumber(entry.result.target)}</strong>
            <small>{progressLabels[entry.result.status]}</small>
          </button></li>
        {/each}
      </ul>
    </details>
  {/if}
</article>

{#if loggingPlants}
  <Sheet title="Log plants" close={() => { loggingPlants = false; }}>
    <QuickPlantLog {today} close={() => { loggingPlants = false; }} />
  </Sheet>
{/if}

{#if logDate && period}
  <Sheet title={'Progress · ' + challenge.name} close={() => { logDate = undefined; }}>
    <ManualChallengeEditor {challenge} {period} date={logDate} {today} {records} close={() => { logDate = undefined; }} />
  </Sheet>
{/if}
