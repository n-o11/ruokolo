<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { liveQuery } from 'dexie';
  import { db } from '$lib/data/database';
  import { analyzePattern, offsetLabels, patternInput, patternPeriods, patternRange, validCriterion,
    type Criterion, type Offset, type PatternPeriod, type PatternQuery, type SavedPattern } from '$lib/domain/patterns';
  import { historicalTrackers, type History } from '$lib/domain/analytics';
  import { parseLocalDate, type LocalDate } from '$lib/domain/local-date';
  import { plantLogTrackerId } from '$lib/domain/plants';
  import { formatDate, formatRange } from '$lib/domain/periods';
  import { groupNames, groupSummary, valueText, patternDescription, descriptiveFinding } from '$lib/domain/pattern-presentation';
  import type { TrackerDefinition } from '$lib/domain/trackers';
  import PatternCriterion from './PatternCriterion.svelte';

  let { history, today, trackers, firstDate }: {
    history: History; today: LocalDate; trackers: TrackerDefinition[]; firstDate?: LocalDate;
  } = $props();

  const offsets = [0, 1, 2, 3] as const;
  const percent = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
  let saved = $state<SavedPattern[]>([]);
  let firstId = $state('');
  let outcomeId = $state('');
  let firstCriterion = $state<Criterion>({ kind: 'presence' });
  let outcomeCriterion = $state<Criterion>({ kind: 'presence' });
  let offset = $state<Offset>(0);
  let period = $state<PatternPeriod>('days30');
  let start = $state('');
  let end = $state('');
  let compareOffsets = $state(false);
  let includeHistory = $state(false);
  let editing = $state<string>();
  let name = $state('');
  let naming = $state(false);
  let actionsFor = $state<string>();
  let pendingRemoval = $state<string>();
  let saving = $state(false);
  let message = $state('');
  let error = $state('');
  let editorHeading: HTMLHeadingElement;
  let nameInput = $state<HTMLInputElement>();

  onMount(() => {
    const subscription = liveQuery(() => db.patterns.toArray()).subscribe({
      next: (rows) => { saved = rows.sort((a, b) => a.name.localeCompare(b.name)); },
      error: () => { error = 'Saved patterns could not be loaded.'; }
    });
    return () => subscription.unsubscribe();
  });

  let historicIds = $derived(new Set(historicalTrackers(trackers, history).map(({ id }) => id)));
  let savedIds = $derived(new Set(saved.flatMap((pattern) => [pattern.first.trackerId, pattern.outcome.trackerId])));
  let choices = $derived(trackers.filter((tracker) => patternInput(tracker) && tracker.id !== plantLogTrackerId &&
    ((includeHistory && (historicIds.has(tracker.id) || savedIds.has(tracker.id))) || (tracker.enabled && !tracker.archived) || tracker.id === firstId || tracker.id === outcomeId))
    .sort((a, b) => Number(b.enabled && !b.archived) - Number(a.enabled && !a.archived) || a.name.localeCompare(b.name)));
  let first = $derived(choices.find(({ id }) => id === firstId));
  let outcome = $derived(choices.find(({ id }) => id === outcomeId));
  let dates = $derived.by(() => {
    if (period !== 'custom' || !start || !end) return;
    try { return { start: parseLocalDate(start), end: parseLocalDate(end) }; } catch { return; }
  });
  let range = $derived(patternRange(period, today, firstDate, dates));
  let query = $derived<PatternQuery>({
    first: { trackerId: firstId, criterion: firstCriterion }, outcome: { trackerId: outcomeId, criterion: outcomeCriterion },
    offset, period, ...(dates ? { dates } : {}), compareOffsets
  });
  let result = $derived(range ? analyzePattern(history, choices, query, range, today) : undefined);
  let alternate = $derived(compareOffsets && result && range ? offsets.map((days) => ({
    days, result: analyzePattern(history, choices, { ...query, offset: days }, range!, today)!
  })) : []);

  let recordedUnits = $derived.by(() => {
    const units = new Map<string, Set<string>>();
    for (const day of history.values()) {
      for (const row of day.observations) {
        if (row.state !== 'positive' || row.value?.kind !== 'number' || !row.value.unit) continue;
        const recorded = units.get(row.trackerId) ?? new Set<string>();
        recorded.add(row.value.unit);
        units.set(row.trackerId, recorded);
      }
    }
    return units;
  });

  function initialCriterion(id: string): Criterion {
    const tracker = choices.find((item) => item.id === id);
    if (!tracker) return { kind: 'presence' };
    return patternInput(tracker) === 'presence' ? { kind: 'presence' } : { kind: 'auto' };
  }

  async function open(pattern: SavedPattern, rename = false) {
    firstId = pattern.first.trackerId;
    outcomeId = pattern.outcome.trackerId;
    firstCriterion = structuredClone($state.snapshot(pattern.first.criterion));
    outcomeCriterion = structuredClone($state.snapshot(pattern.outcome.criterion));
    offset = pattern.offset;
    period = pattern.period;
    start = pattern.dates?.start ?? '';
    end = pattern.dates?.end ?? '';
    compareOffsets = pattern.compareOffsets;
    editing = pattern.id;
    name = pattern.name;
    naming = rename;
    message = '';
    error = '';
    await tick();
    if (rename) nameInput?.focus();
    else editorHeading?.focus();
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (saving || !result || !name.trim()) return;
    saving = true;
    message = '';
    error = '';
    const pattern = { ...$state.snapshot(query), id: editing ?? crypto.randomUUID(), name: name.trim() };
    try {
      await db.transaction('rw', db.trackers, db.patterns, async () => {
        const [left, right] = await db.trackers.bulkGet([pattern.first.trackerId, pattern.outcome.trackerId]);
        if (!left || !right || !validCriterion(left, pattern.first.criterion) || !validCriterion(right, pattern.outcome.criterion)) {
          throw new Error('Tracker input changed');
        }
        await db.patterns.put(pattern);
      });
      editing = pattern.id;
      name = pattern.name;
      naming = false;
      message = 'Pattern saved.';
    } catch { error = 'The pattern could not be saved. Check the tracker selections and try again.'; }
    finally { saving = false; }
  }

  async function remove(id: string) {
    try {
      await db.patterns.delete(id);
      if (editing === id) { editing = undefined; name = ''; naming = false; }
      pendingRemoval = undefined;
      message = 'Pattern removed.';
    } catch { error = 'The pattern could not be removed.'; }
  }
</script>

<section class="journal-panel pattern-panel" aria-labelledby="pattern-config">
  <h2 class:sr-only={!editing} id="pattern-config" tabindex="-1" bind:this={editorHeading}>{editing ? 'Edit saved pattern' : 'Explore a pattern'}</h2>
  <div class="journal-fields">
    <label class="journal-field">Compare
      <select value={firstId} onchange={(event) => {
        firstId = event.currentTarget.value;
        firstCriterion = initialCriterion(firstId);
      }}>
        <option value="">Select a tracker</option>
        {#each choices.filter(({ id }) => id !== outcomeId) as tracker (tracker.id)}
          <option value={tracker.id}>{tracker.name}{tracker.archived ? ' (archived)' : ''}</option>
        {/each}
      </select>
    </label>
    <label class="journal-field">With
      <select value={outcomeId} onchange={(event) => {
        outcomeId = event.currentTarget.value;
        outcomeCriterion = initialCriterion(outcomeId);
      }}>
        <option value="">Select a tracker</option>
        {#each choices.filter(({ id }) => id !== firstId) as tracker (tracker.id)}
          <option value={tracker.id}>{tracker.name}{tracker.archived ? ' (archived)' : ''}</option>
        {/each}
      </select>
    </label>
  </div>
  <div class="journal-fields">
    <label class="journal-field">When?
      <select bind:value={offset}>{#each offsets as days}<option value={days}>{offsetLabels[days]}</option>{/each}</select>
    </label>
    <label class="journal-field">Time period
      <select bind:value={period}>
        {#each Object.entries(patternPeriods) as [key, label] (key)}<option value={key}>{label}</option>{/each}
      </select>
    </label>
    {#if period === 'custom'}
      <label class="journal-field">Start date <input type="date" bind:value={start} max={today} /></label>
      <label class="journal-field">End date <input type="date" bind:value={end} min={start || undefined} max={today} /></label>
    {/if}
  </div>
  <details class="journal-picker">
    <summary>Advanced comparison</summary>
    {#if first}<PatternCriterion tracker={first} side="first" historicalUnits={[...(recordedUnits.get(first.id) ?? [])]} bind:criterion={firstCriterion} />{/if}
    {#if outcome}<PatternCriterion tracker={outcome} side="outcome" historicalUnits={[...(recordedUnits.get(outcome.id) ?? [])]} bind:criterion={outcomeCriterion} />{/if}
    <label class="inline-field"><input type="checkbox" bind:checked={includeHistory} /> Include historical trackers</label>
    <label class="inline-field"><input type="checkbox" bind:checked={compareOffsets} /> Compare all four timings</label>
  </details>
  {#if !result && first && outcome}
    <p class="journal-key">{range ? 'Finish choosing your cutoff or ratings in Advanced comparison.' : 'Check your start and end dates.'}</p>
  {/if}
</section>

{#if result && first && outcome && range}
  {@const firstLabel = patternDescription(first, firstCriterion)}
  {@const outcomeLabel = patternDescription(outcome, outcomeCriterion)}
  {@const groupLabels = groupNames(first, firstCriterion, offset, result)}
  <section class="journal-panel pattern-results" aria-labelledby="pattern-results">
    <div class="pattern-heading">
      <h2 id="pattern-results">{outcomeLabel}</h2>
      <span class="journal-key">{firstLabel} · {offsetLabels[offset]}</span>
    </div>
    <p class="finding" aria-live="polite">{descriptiveFinding(outcome, outcomeCriterion, groupLabels, result)}</p>
    <p class="journal-key">{result.evaluated} of {result.possible} possible {offset ? 'day pairs' : 'days'} compared · {result.excluded} excluded.</p>
    <p class="pattern-caution">Other factors or chance may explain this. It doesn’t prove cause.{offset === 0 ? ' The order of events is unknown.' : ''}</p>
    <div class="pattern-bars">
      {#each [result.matching, result.other] as group, index}
        <div class="pattern-bar">
          <strong>{groupLabels[index]}</strong>
          {#if result.mode === 'frequency'}
            {#if result.enough && group.rate !== undefined}
              <span class="pattern-percent">{percent.format(group.rate)}%</span>
            {/if}
            <small>{groupSummary(outcome, result, group)}</small>
            {#if result.enough}
              <div class="pattern-track" aria-hidden="true"><div class:alternate={index === 1} style:width={(group.rate ?? 0) + '%'}></div></div>
            {/if}
          {:else}
            <small>{group.total} {group.total === 1 ? 'day' : 'days'}</small>
            {#if result.mode === 'values' && group.total}
              <span class="value-summary">Average <strong>{groupSummary(outcome, result, group)}</strong> · Median {valueText(outcome, result, group.median)}</span>
              <div class="pattern-track" aria-hidden="true"><div class:alternate={index === 1}
                style:width={100 * (group.mean ?? 0) / (Math.max(result.matching.max ?? 0, result.other.max ?? 0) || 1) + '%'}></div></div>
              <small class="value-summary">Range {valueText(outcome, result, group.min)} – {valueText(outcome, result, group.max)}{#if result.enough} · Middle half {valueText(outcome, result, group.lower)} – {valueText(outcome, result, group.upper)}{/if}</small>
            {:else if result.mode === 'ratings' && group.total}
              {#each group.ratings as item}
                <div class="rating-frequency">
                  <span>{item.label}</span>
                  <div class="pattern-track" aria-hidden="true"><div class:alternate={index === 1} style:width={100 * item.count / group.total + '%'}></div></div>
                  <small>{item.count}{result.enough ? ' · ' + percent.format(100 * item.count / group.total) + '%' : ''}</small>
                </div>
              {/each}
            {/if}
          {/if}
        </div>
      {/each}
    </div>
    {#if !result.enough}
      <p class="journal-key">{firstCriterion.kind === 'auto' && result.matching.total && !result.other.total ? 'All your first readings were the same.' : 'A finding needs at least 10 days in each group.'}</p>
    {/if}
    <details class="journal-picker">
      <summary>How this was calculated</summary>
      {#if !result.enough}
        <ul class="plain-list">
          {#each [result.matching, result.other] as group, index}
            {#if group.total < 10}
              <li>{groupLabels[index]} · {10 - group.total} more {group.total === 9 ? 'day needed' : 'days needed'}</li>
            {/if}
          {/each}
        </ul>
      {/if}
      <p>{formatRange(range)}</p>
      {#if result.difference !== undefined}
        <p>{result.difference > 0 ? '+' : ''}{percent.format(result.difference)} percentage points in the first group compared with the second.</p>
      {/if}
      <p class="journal-key">Both dates must fall within this period. Missing, unknown, conflicting or incompatible answers are left out. Each date counts once.</p>
      {#if firstCriterion.kind === 'auto'}<p>We split the first tracker’s readings into two groups as close in size as possible, keeping equal readings together. This split can change as you log more days.</p>{/if}
      {#if result.mode === 'values'}<p>Each bar shows the average on a scale from zero to the highest reading in either group. The median is the middle value. The middle half leaves out the lowest and highest quarters. Only measured daily values count.</p>{/if}
      {#each [result.matching, result.other] as group, index}
        <details class="journal-picker">
          <summary>{groupLabels[index]} · {result.mode === 'frequency' ? group.hits + ' of ' : ''}{group.total}</summary>
          {#if group.total}
            <ul class="plain-list pattern-dates">
              {#each group.pairs as pair (pair.first)}
                <li>{formatDate(pair.first)}{offset ? ' → ' + formatDate(pair.outcome) : ''} · {pair.value === undefined ? pair.matched ? 'Yes' : 'No' : valueText(outcome, result, pair.value)}</li>
              {/each}
            </ul>
          {/if}
        </details>
      {/each}
    {#if alternate.length}
      <div class="pattern-offsets">
        <table class="trend-table">
          <caption>Comparison by timing</caption>
          <thead><tr><th scope="col">When</th><th scope="col">First group</th><th scope="col">Second group</th>{#if result.mode === 'frequency'}<th scope="col">Difference</th>{/if}<th scope="col">Excluded</th></tr></thead>
          <tbody>
            {#each alternate as entry (entry.days)}
              <tr><th scope="row">{offsetLabels[entry.days]}</th>
                {#each [entry.result.matching, entry.result.other] as group}
                  <td>{groupNames(first, firstCriterion, entry.days, entry.result)[entry.result.matching === group ? 0 : 1]} · {groupSummary(outcome, entry.result, group)}{entry.result.mode === 'frequency' ? '' : ' · ' + group.total + ' days'}{entry.result.difference === undefined || group.rate === undefined ? '' : ' · ' + percent.format(group.rate) + '%'}</td>
                {/each}
                {#if result.mode === 'frequency'}<td>{entry.result.difference === undefined ? 'Limited data' : percent.format(entry.result.difference) + ' pp'}</td>{/if}
                <td>{entry.result.excluded}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
    </details>
    {#if naming}
      <form class="editor" onsubmit={save}>
        <label>Pattern name <input required maxlength="80" bind:this={nameInput} bind:value={name} /></label>
        <div class="actions"><button type="submit" class="primary" disabled={saving}>Save pattern</button>
          <button type="button" onclick={() => { naming = false; }}>Cancel</button></div>
      </form>
    {:else}
      <button type="button" onclick={() => { naming = true; }}>{editing ? 'Save changes' : 'Save comparison'}</button>
      {#if editing}<button type="button" onclick={() => { editing = undefined; name = ''; naming = true; }}>Save as new</button>{/if}
    {/if}
  </section>
{/if}

{#if message}<p role="status">{message}</p>{/if}
{#if error}<p role="alert">{error}</p>{/if}
{#if saved.length}
  <section class="journal-panel" aria-labelledby="saved-patterns">
    <h2 id="saved-patterns">Saved patterns</h2>
    <ul class="plain-list settings-list">
      {#each saved as pattern (pattern.id)}
        {@const firstSaved = trackers.find(({ id }) => id === pattern.first.trackerId)}
        {@const outcomeSaved = trackers.find(({ id }) => id === pattern.outcome.trackerId)}
        {@const savedRange = patternRange(pattern.period, today, firstDate, pattern.dates)}
        {@const current = savedRange && analyzePattern(history, trackers, pattern, savedRange, today)}
        <li class="saved-pattern">
          <button class="saved-pattern-open" type="button" onclick={() => open(pattern)} aria-label={'Open ' + pattern.name}>
            <strong>{pattern.name}</strong>
            {#if firstSaved && outcomeSaved}
              <span>{patternDescription(firstSaved, pattern.first.criterion)} · {patternDescription(outcomeSaved, pattern.outcome.criterion)}</span>
            {/if}
            <small>{offsetLabels[pattern.offset]} · {!current?.enough || !outcomeSaved ? 'Not enough data yet' : current.mode !== 'frequency' ?
              groupSummary(outcomeSaved, current, current.matching) + ' and ' + groupSummary(outcomeSaved, current, current.other) :
              percent.format(current.matching.rate!) + '% and ' + percent.format(current.other.rate!) + '%'}</small>
          </button>
          <button type="button" class="icon-button" aria-label={'Options for ' + pattern.name} aria-expanded={actionsFor === pattern.id}
            onclick={() => { actionsFor = actionsFor === pattern.id ? undefined : pattern.id; }}>⋯</button>
          {#if actionsFor === pattern.id}
            <div class="actions">
              {#if pendingRemoval === pattern.id}
                <button type="button" onclick={() => remove(pattern.id)}>Remove comparison</button>
                <button type="button" onclick={() => { pendingRemoval = undefined; }}>Cancel</button>
              {:else}
                <button type="button" onclick={() => open(pattern, true)}>Rename</button>
                <button type="button" onclick={() => open(pattern)}>Edit</button>
                <button type="button" onclick={() => { pendingRemoval = pattern.id; }}>Remove</button>
              {/if}
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}
<details class="journal-panel">
  <summary>How to read patterns</summary>
  <p>Patterns describe the days you recorded. Other habits, existing symptoms or chance can explain a difference. Your journal can’t tell you the cause or give you a diagnosis.</p>
  <p>We leave out missing, uncertain and conflicting records. Each day counts once, even if you logged several entries. Ten days in each group lets us show a finding, but it can still be due to chance.</p>
</details>

