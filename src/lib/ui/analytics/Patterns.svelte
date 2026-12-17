<script lang="ts">
 import { groupedParent } from "$lib/domain/grouped-input";
  import { locale, translate as t, formatNumber } from '$lib/i18n';
  import { displayName } from '$lib/presentation';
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
  const percent = $derived(new Intl.NumberFormat($locale, { maximumFractionDigits: 1 }));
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
    ((includeHistory && (historicIds.has(tracker.id) || savedIds.has(tracker.id))) || (tracker.enabled && !tracker.archived) || trackers.some(p=>p.enabled && p.id===groupedParent(tracker.id)) || tracker.id === firstId || tracker.id === outcomeId))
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

<section class="pattern-example" aria-label={t('Fictional example',$locale)}><small>{t('Fictional example',$locale)}</small><h2>{t('Could lactose be behind my bloating?',$locale)}</h2><p>{t('Abdominal discomfort the following day',$locale)}</p><div class="example-comparison">{#each [{label:'After consuming lactose',percent:60,count:12},{label:'Without consuming lactose',percent:20,count:4}] as example}<div class="example-row"><strong>{t(example.label,$locale)}</strong><div class="example-bar-line"><span class="example-track" aria-hidden="true"><span style:width={example.percent+'%'}></span></span><b>{example.percent}%</b></div><small>{example.count} {t('of 20 days',$locale)}</small></div>{/each}</div><p class="example-note">{t('Example data — not your journal.',$locale)} {t('An association does not establish cause and effect.',$locale)}</p></section>
<section class="journal-panel pattern-panel" aria-labelledby="pattern-config">
  <h2 class:sr-only={!editing} id="pattern-config" tabindex="-1" bind:this={editorHeading}>{editing ? t("Edit saved pattern", $locale) : t("Explore a pattern", $locale)}</h2>
  <div class="journal-fields">
    <label class="journal-field">{t("Compare", $locale)}
      <select value={firstId} onchange={(event) => {
        firstId = event.currentTarget.value;
        firstCriterion = initialCriterion(firstId);
      }}>
        <option value="">{t("Select a tracker", $locale)}</option>
        {#each choices.filter(({ id }) => id !== outcomeId) as tracker (tracker.id)}
          <option value={tracker.id}>{displayName(tracker, $locale)}{tracker.archived ? t(" (archived)", $locale) : ''}</option>
        {/each}
      </select>
    </label>
    <label class="journal-field">{t("With", $locale)}
      <select value={outcomeId} onchange={(event) => {
        outcomeId = event.currentTarget.value;
        outcomeCriterion = initialCriterion(outcomeId);
      }}>
        <option value="">{t("Select a tracker", $locale)}</option>
        {#each choices.filter(({ id }) => id !== firstId) as tracker (tracker.id)}
          <option value={tracker.id}>{displayName(tracker, $locale)}{tracker.archived ? t(" (archived)", $locale) : ''}</option>
        {/each}
      </select>
    </label>
  </div>
  <div class="journal-fields">
    <label class="journal-field">{t("When?", $locale)}
      <select bind:value={offset}>{#each offsets as days}<option value={days}>{t(offsetLabels[days], $locale)}</option>{/each}</select>
    </label>
    <label class="journal-field">{t("Time period", $locale)}
      <select bind:value={period}>
        {#each Object.entries(patternPeriods) as [key, label] (key)}<option value={key}>{t(label, $locale)}</option>{/each}
      </select>
    </label>
    {#if period === 'custom'}
      <label class="journal-field">{t("Start date", $locale)} <input type="date" bind:value={start} max={today} /></label>
      <label class="journal-field">{t("End date", $locale)} <input type="date" bind:value={end} min={start || undefined} max={today} /></label>
    {/if}
  </div>
  <details class="journal-picker">
    <summary>{t("Advanced comparison", $locale)}</summary>
    {#if first}<PatternCriterion tracker={first} side="first" historicalUnits={[...(recordedUnits.get(first.id) ?? [])]} bind:criterion={firstCriterion} />{/if}
    {#if outcome}<PatternCriterion tracker={outcome} side="outcome" historicalUnits={[...(recordedUnits.get(outcome.id) ?? [])]} bind:criterion={outcomeCriterion} />{/if}
    <label class="inline-field"><input type="checkbox" bind:checked={includeHistory} /> {t("Include historical trackers", $locale)}</label>
    <label class="inline-field"><input type="checkbox" bind:checked={compareOffsets} /> {t("Compare all four timings", $locale)}</label>
  </details>
  {#if !result && first && outcome}
    <p class="journal-key">{range ? t("Finish choosing your cutoff or ratings in Advanced comparison.", $locale) : t("Check your start and end dates.", $locale)}</p>
  {/if}
</section>

{#if result && first && outcome && range}
  {@const firstLabel = patternDescription(first, firstCriterion)}
  {@const outcomeLabel = patternDescription(outcome, outcomeCriterion)}
  {@const groupLabels = groupNames(first, firstCriterion, offset, result)}
  <section class="journal-panel pattern-results" aria-labelledby="pattern-results">
    <div class="pattern-heading">
      <h2 id="pattern-results">{t(outcomeLabel, $locale)}</h2>
      <span class="journal-key">{firstLabel} · {t(offsetLabels[offset], $locale)}</span>
    </div>
    <p class="finding" aria-live="polite">{t(descriptiveFinding(outcome, outcomeCriterion, groupLabels, result), $locale)}</p>
    <p class="journal-key">{result.evaluated} {t("of", $locale)} {result.possible} {t("possible", $locale)} {offset ? t("day pairs", $locale) : t("days", $locale)} {t("compared ·", $locale)} {result.excluded} {t("excluded.", $locale)}</p>
    <p class="pattern-caution">{t("Other factors or chance may explain this. It doesn’t prove cause.", $locale)}{offset === 0 ? t(" The order of events is unknown.", $locale) : ''}</p>
    <div class="pattern-bars">
      {#each [result.matching, result.other] as group, index}
        <div class="pattern-bar">
          <strong>{groupLabels[index]}</strong>
          {#if result.mode === 'frequency'}
            {#if result.enough && group.rate !== undefined}
              <span class="pattern-percent">{percent.format(group.rate)}%</span>
            {/if}
            <small>{t(groupSummary(outcome, result, group), $locale)}</small>
            {#if result.enough}
              <div class="pattern-track" aria-hidden="true"><div class:alternate={index === 1} style:width={(group.rate ?? 0) + '%'}></div></div>
            {/if}
          {:else}
            <small>{formatNumber(group.total, $locale)} {group.total === 1 ? t("day", $locale) : t("days", $locale)}</small>
            {#if result.mode === 'values' && group.total}
              <span class="value-summary">{t("Average", $locale)} <strong>{t(groupSummary(outcome, result, group), $locale)}</strong> {t("· Median", $locale)} {t(valueText(outcome, result, group.median), $locale)}</span>
              <div class="pattern-track" aria-hidden="true"><div class:alternate={index === 1}
                style:width={100 * (group.mean ?? 0) / (Math.max(result.matching.max ?? 0, result.other.max ?? 0) || 1) + '%'}></div></div>
              <small class="value-summary">{t("Range", $locale)} {t(valueText(outcome, result, group.min), $locale)} – {t(valueText(outcome, result, group.max), $locale)}{#if result.enough}{t("· Middle half", $locale)} {t(valueText(outcome, result, group.lower), $locale)} – {t(valueText(outcome, result, group.upper), $locale)}{/if}</small>
            {:else if result.mode === 'ratings' && group.total}
              {#each group.ratings as item}
                <div class="rating-frequency">
                  <span>{t(item.label, $locale)}</span>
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
      <p class="journal-key">{firstCriterion.kind === 'auto' && result.matching.total && !result.other.total ? t("All your first readings were the same.", $locale) : t("A finding needs at least 10 days in each group.", $locale)}</p>
    {/if}
    <details class="journal-picker">
      <summary>{t("How this was calculated", $locale)}</summary>
      {#if !result.enough}
        <ul class="plain-list">
          {#each [result.matching, result.other] as group, index}
            {#if group.total < 10}
              <li>{groupLabels[index]} · {10 - group.total} {t("more", $locale)} {group.total === 9 ? t("day needed", $locale) : t("days needed", $locale)}</li>
            {/if}
          {/each}
        </ul>
      {/if}
      <p>{formatRange(range)}</p>
      {#if result.difference !== undefined}
        <p>{result.difference > 0 ? '+' : ''}{percent.format(result.difference)} {t("percentage points in the first group compared with the second.", $locale)}</p>
      {/if}
      <p class="journal-key">{t("Both dates must fall within this period. Missing, unknown, conflicting or incompatible answers are left out. Each date counts once.", $locale)}</p>
      {#if firstCriterion.kind === 'auto'}<p>{t("We split the first tracker’s readings into two groups as close in size as possible, keeping equal readings together. This split can change as you log more days.", $locale)}</p>{/if}
      {#if result.mode === 'values'}<p>{t("Each bar shows the average on a scale from zero to the highest reading in either group. The median is the middle value. The middle half leaves out the lowest and highest quarters. Only measured daily values count.", $locale)}</p>{/if}
      {#each [result.matching, result.other] as group, index}
        <details class="journal-picker">
          <summary>{groupLabels[index]} · {result.mode === 'frequency' ? group.hits + t(" of ", $locale) : ''}{formatNumber(group.total, $locale)}</summary>
          {#if group.total}
            <ul class="plain-list pattern-dates">
              {#each group.pairs as pair (pair.first)}
                <li>{formatDate(pair.first)}{offset ? ' → ' + formatDate(pair.outcome) : ''} · {pair.value === undefined ? pair.matched ? t("Yes", $locale) : t("No", $locale) : valueText(outcome, result, pair.value)}</li>
              {/each}
            </ul>
          {/if}
        </details>
      {/each}
    {#if alternate.length}
      <div class="pattern-offsets">
        <table class="trend-table">
          <caption>{t("Comparison by timing", $locale)}</caption>
          <thead><tr><th scope="col">{t("When", $locale)}</th><th scope="col">{t("First group", $locale)}</th><th scope="col">{t("Second group", $locale)}</th>{#if result.mode === 'frequency'}<th scope="col">{t("Difference", $locale)}</th>{/if}<th scope="col">{t("Excluded", $locale)}</th></tr></thead>
          <tbody>
            {#each alternate as entry (entry.days)}
              <tr><th scope="row">{t(offsetLabels[entry.days], $locale)}</th>
                {#each [entry.result.matching, entry.result.other] as group}
                  <td>{groupNames(first, firstCriterion, entry.days, entry.result)[entry.result.matching === group ? 0 : 1]} · {t(groupSummary(outcome, entry.result, group), $locale)}{entry.result.mode === 'frequency' ? '' : ' · ' + group.total + t(" days", $locale)}{entry.result.difference === undefined || group.rate === undefined ? '' : ' · ' + percent.format(group.rate) + '%'}</td>
                {/each}
                {#if result.mode === 'frequency'}<td>{entry.result.difference === undefined ? t("Limited data", $locale) : percent.format(entry.result.difference) + t(" pp", $locale)}</td>{/if}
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
        <label>{t("Pattern name", $locale)} <input required maxlength="80" bind:this={nameInput} bind:value={name} /></label>
        <div class="actions"><button type="submit" class="primary" disabled={saving}>{t("Save pattern", $locale)}</button>
          <button type="button" onclick={() => { naming = false; }}>{t("Cancel", $locale)}</button></div>
      </form>
    {:else}
      <button type="button" onclick={() => { naming = true; }}>{editing ? t("Save changes", $locale) : t("Save comparison", $locale)}</button>
      {#if editing}<button type="button" onclick={() => { editing = undefined; name = ''; naming = true; }}>{t("Save as new", $locale)}</button>{/if}
    {/if}
  </section>
{/if}

{#if message}<p role="status">{t(message, $locale)}</p>{/if}
{#if error}<p role="alert">{t(error, $locale)}</p>{/if}
{#if saved.length}
  <section class="journal-panel" aria-labelledby="saved-patterns">
    <h2 id="saved-patterns">{t("Saved patterns", $locale)}</h2>
    <ul class="plain-list settings-list">
      {#each saved as pattern (pattern.id)}
        {@const firstSaved = trackers.find(({ id }) => id === pattern.first.trackerId)}
        {@const outcomeSaved = trackers.find(({ id }) => id === pattern.outcome.trackerId)}
        {@const savedRange = patternRange(pattern.period, today, firstDate, pattern.dates)}
        {@const current = savedRange && analyzePattern(history, trackers, pattern, savedRange, today)}
        <li class="saved-pattern">
          <button class="saved-pattern-open" type="button" onclick={() => open(pattern)} aria-label={t("Open ", $locale) + displayName(pattern, $locale)}>
            <strong>{displayName(pattern, $locale)}</strong>
            {#if firstSaved && outcomeSaved}
              <span>{t(patternDescription(firstSaved, pattern.first.criterion), $locale)} · {t(patternDescription(outcomeSaved, pattern.outcome.criterion), $locale)}</span>
            {/if}
            <small>{t(offsetLabels[pattern.offset], $locale)} · {!current?.enough || !outcomeSaved ? t("Not enough data yet", $locale) : current.mode !== 'frequency' ?
              groupSummary(outcomeSaved, current, current.matching) + t(" and ", $locale) + groupSummary(outcomeSaved, current, current.other) :
              percent.format(current.matching.rate!) + t("% and ", $locale) + percent.format(current.other.rate!) + '%'}</small>
          </button>
          <button type="button" class="icon-button" aria-label={t("Options for ", $locale) + displayName(pattern, $locale)} aria-expanded={actionsFor === pattern.id}
            onclick={() => { actionsFor = actionsFor === pattern.id ? undefined : pattern.id; }}>⋯</button>
          {#if actionsFor === pattern.id}
            <div class="actions">
              {#if pendingRemoval === pattern.id}
                <button type="button" onclick={() => remove(pattern.id)}>{t("Remove comparison", $locale)}</button>
                <button type="button" onclick={() => { pendingRemoval = undefined; }}>{t("Cancel", $locale)}</button>
              {:else}
                <button type="button" onclick={() => open(pattern, true)}>{t("Rename", $locale)}</button>
                <button type="button" onclick={() => open(pattern)}>{t("Edit", $locale)}</button>
                <button type="button" onclick={() => { pendingRemoval = pattern.id; }}>{t("Remove", $locale)}</button>
              {/if}
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}
<details class="journal-panel">
  <summary>{t("How to read patterns", $locale)}</summary><p>{t("Some effects take time to appear or may last for several days. Explore possible connections between how you feel today and your habits on previous days.", $locale)}</p>
  <p>{t("Patterns describe the days you recorded. Other habits, existing symptoms or chance can explain a difference. Your journal can’t tell you the cause or give you a diagnosis.", $locale)}</p>
  <p>{t("We leave out missing, uncertain and conflicting records. Each day counts once, even if you logged several entries. Ten days in each group lets us show a finding, but it can still be due to chance.", $locale)}</p>
</details>

