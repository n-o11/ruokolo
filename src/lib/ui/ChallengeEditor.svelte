<script lang="ts">
  import { untrack } from 'svelte';
  import { saveChallenge } from '$lib/data/challenges';
  import { allowsEvents, isFoodTracker } from '$lib/domain/daily';
  import { convertChallengeValue, challengeKinds, challengeStyles, challengeSymbols, type Challenge, type ChallengeRules, type ChallengeSource, type Recurrence } from '$lib/domain/challenges';
  import { dayCount, formatRange } from '$lib/domain/periods';
  import { parseLocalDate, shiftLocalDate, type LocalDate } from '$lib/domain/local-date';
  import { templateRules, type Template } from '$lib/domain/templates';
  import { plantLogTrackerId } from '$lib/domain/plants';
  import type { TrackerDefinition } from '$lib/domain/trackers';
  import { challengeSymbolIcons } from './challenge-icons';

  let { challenge, template, trackers, today, close }: {
    challenge?: Challenge; template?: Template; trackers: TrackerDefinition[]; today: LocalDate; close: (saved?: boolean) => void;
  } = $props();

  const initial = untrack(() => {
    const rules = challenge?.revisions.at(-1)?.rules ?? templateRules(template, today);
    if (!challenge && template?.id === 'exercise' && rules.source.kind === 'tracker') {
      const trackerId = rules.source.trackerId;
      if (!trackers.some((tracker) => tracker.id === trackerId && tracker.enabled && !tracker.archived)) {
        return { ...rules, source: { kind: 'manual' } as const };
      }
    }
    return rules;
  });
  let name = $state(untrack(() => challenge?.name ?? template?.name ?? ''));
  let description = $state(untrack(() => challenge?.description ?? template?.description ?? ''));
  let color = $state(untrack(() => challenge?.color ?? '#61826b'));
  let style = $state<Challenge['style']>(untrack(() => challenge?.style ?? (initial.kind === 'habit' ? 'calendar' : 'icons')));
  let symbol = $state<Challenge['symbol']>(untrack(() => challenge?.symbol ?? template?.symbol ?? 'square'));
  let kind = $state(initial.kind);
  let sourceKind = $state(initial.source.kind);
  let trackerId = $state('trackerId' in initial.source ? initial.source.trackerId : '');
  type Schedule = Exclude<Recurrence, 'once'> | 'fixed' | 'ongoing';
  let schedule = $state<Schedule>(initial.recurrence === 'once' ? initial.end ? 'fixed' : 'ongoing' : initial.recurrence);
  let recurrence = $derived<Recurrence>(schedule === 'fixed' || schedule === 'ongoing' ? 'once' : schedule);
  let start = $state<string>(initial.start);
  let cutoff = $state<string>(initial.recurrence === 'once' ? '' : initial.end ?? '');
  let duration = $state<number | undefined>(initial.recurrence === 'once' && initial.end
    ? dayCount({ start: initial.start, end: initial.end }) : 7);
  let fixedRange = $derived.by(() => {
    if (schedule !== 'fixed' || !duration || !Number.isInteger(duration) || duration < 1) return;
    try {
      const first = parseLocalDate(start);
      return { start: first, end: shiftLocalDate(first, duration - 1) };
    } catch { return; }
  });
  let target = $state<number | undefined>(initial.target);
  let unit = $state(initial.unit ?? '');
  let stream = $state<NonNullable<ChallengeRules['stream']>>(initial.stream ?? 'daily');
  let limitBasis = $state<NonNullable<ChallengeRules['limitBasis']>>(initial.limitBasis ?? 'days');
  let everyDay = $state(initial.everyDay ?? false);
  let showOnToday = $state(untrack(() => challenge?.showOnToday ?? (initial.source.kind !== 'manual' || !challenge)));
  let saving = $state(false);
  let advancedOpen = $state(false);
  let error = $state('');

  let numeric = $derived(kind === 'quantity' || kind === 'minimum' || (kind === 'limit' && limitBasis === 'quantity'));
  let events = $derived(kind === 'events' || (kind === 'limit' && limitBasis === 'events') || (numeric && stream === 'events'));
  let choices = $derived(trackers.filter((tracker) => {
    if (tracker.id === plantLogTrackerId) return false;
    if (sourceKind === 'dietary') return tracker.id.startsWith('abstinence:');
    if (events && !allowsEvents(tracker)) return false;
    if (numeric) return ['count', 'quantity', 'duration'].includes(tracker.kind) ||
      (tracker.kind === 'presence' && (isFoodTracker(tracker) || tracker.groupId === 'medication' ||
        tracker.id.startsWith('medication:') || tracker.id.startsWith('lifestyle:') ||
        (!tracker.id.includes(':') && Boolean(tracker.unit))));
    if (kind === 'unique') return tracker.kind === 'unique-items';
    if (kind === 'abstinence') return tracker.kind === 'presence' && (!tracker.id.startsWith('abstinence:') ||
      (initial.source.kind === 'tracker' && initial.source.trackerId === tracker.id));
    if (kind === 'limit' && limitBasis === 'days') return tracker.kind === 'presence';
    if (kind === 'days' || kind === 'habit') return tracker.kind === 'presence';
    return true;
  }).sort((a, b) => Number(b.enabled) - Number(a.enabled) || a.name.localeCompare(b.name)));
  let targetLabel = $derived(kind === 'limit' ? 'Maximum per period' : kind === 'minimum' ? 'Minimum per day' : kind === 'habit' ? 'Target share of days (%)' : 'Target per period');
  let canShowOnToday = $derived((sourceKind === 'manual' && kind === 'minimum') || ['habit', 'days', 'abstinence'].includes(kind));
  let PreviewIcon = $derived(style === 'circles' ? challengeSymbolIcons.circle : challengeSymbolIcons[symbol]);

  function updateKind() {
    if (sourceKind === 'plants' && kind !== 'unique') sourceKind = 'manual';
    if (sourceKind === 'dietary' && !['habit', 'days', 'abstinence'].includes(kind)) sourceKind = 'manual';
    if (kind === 'habit') target = 100;
    else if (target === 100) target = 1;
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    error = '';
    if (saving) return;
    try {
      const first = parseLocalDate(start);
      if (schedule === 'fixed' && !fixedRange) throw new Error('Choose a valid start and a whole number of days.');
      const last = schedule === 'fixed' ? fixedRange?.end : schedule === 'ongoing' || !cutoff ? undefined : parseLocalDate(cutoff);
      if (!name.trim()) throw new Error('Enter a challenge name.');
      if (last && last < first) throw new Error('End date must be on or after the start date.');
      if (target === undefined || !Number.isFinite(target) || target < (kind === 'limit' ? 0 : kind === 'habit' ? 1 : Number.EPSILON) || (kind === 'habit' && target > 100)) {
        throw new Error('Enter a valid target.');
      }
      if (numeric && !unit.trim()) throw new Error('Enter a measurement unit.');
      if ((sourceKind === 'tracker' || sourceKind === 'dietary') && !choices.some(({ id }) => id === trackerId)) {
        throw new Error('Choose a tracker compatible with this rule.');
      }
      const selectedTracker = choices.find(({ id }) => id === trackerId);
      if (numeric && sourceKind === 'tracker' && selectedTracker?.unit &&
        ['lifestyle:water-intake', 'lifestyle:fasting', 'lifestyle:sleep-duration'].includes(selectedTracker.id) &&
        convertChallengeValue(1, selectedTracker.unit, unit) === undefined) {
        throw new Error('Choose a unit compatible with ' + selectedTracker.name + '.');
      }
      const source: ChallengeSource = sourceKind === 'tracker' || sourceKind === 'dietary'
        ? { kind: sourceKind, trackerId } : { kind: sourceKind };
      const rules: ChallengeRules = {
        start: first, end: last, recurrence, kind, source,
        target: fixedRange && kind === 'abstinence' && everyDay ? dayCount(fixedRange) : target,
        everyDay: kind === 'abstinence' && everyDay ? true : undefined,
        unit: numeric ? unit.trim() : undefined,
        stream: numeric ? stream : undefined,
        limitBasis: kind === 'limit' ? limitBasis : undefined
      };
      saving = true;
      await saveChallenge(challenge?.id, { name: name.trim(), description: description.trim(), color, style, symbol,
        showOnToday: canShowOnToday ? showOnToday : undefined }, rules, today);
      close(true);
    } catch (issue) {
      advancedOpen = true;
      error = issue instanceof Error ? issue.message : 'The challenge could not be saved.';
    } finally { saving = false; }
  }
</script>

<form class="editor challenge-editor" onsubmit={submit}>
  <div class="field-grid">
    <label>Name <input required maxlength="80" bind:value={name} /></label>
    <label>Schedule
      <select bind:value={schedule}>
        <option value="fixed">Fixed duration</option>
        <option value="week">Recurring - calendar week</option>
        <option value="month">Recurring - calendar month</option>
        <option value="year">Recurring - calendar year</option>
        <option value="ongoing">Ongoing - no end date</option>
      </select>
    </label>
    <label>Start date <input required type="date" bind:value={start} /></label>
    {#if schedule === 'fixed'}
      <label>Duration (days) <input required type="number" min="1" step="1" bind:value={duration} /></label>
    {:else if schedule !== 'ongoing'}
      <label>End date (optional) <input type="date" bind:value={cutoff} /></label>
    {/if}
  </div>
  {#if fixedRange}
    <p class="schedule-summary">{formatRange(fixedRange)} &middot; {duration} {duration === 1 ? 'day' : 'days'}</p>
  {:else if schedule === 'ongoing'}
    <p class="journal-key">Progress continues without a reset.</p>
  {:else if schedule !== 'fixed'}
    <p class="journal-key">Progress resets {schedule === 'week' ? 'each Monday' : schedule === 'month' ? 'on the first of each month' : 'each January 1'}.</p>
  {/if}
  <details class="journal-picker" bind:open={advancedOpen}>
    <summary>Advanced settings</summary>
    <div class="field-grid">
    <label>Challenge type
      <select bind:value={kind} onchange={updateKind}>
        {#each Object.entries(challengeKinds) as [id, label]}<option value={id}>{label}</option>{/each}
      </select>
    </label>
    <label>How to count progress
      <select bind:value={sourceKind}>
        <option value="manual">Manual tracking</option>
        <option value="tracker">Linked tracker</option>
        {#if ['habit', 'days', 'abstinence'].includes(kind)}<option value="dietary">Dietary assessment</option>{/if}
        {#if kind === 'unique'}<option value="plants">Identified plants from food and meals</option>{/if}
      </select>
    </label>
    {#if kind === 'limit'}
      <label>Limit measured in
        <select bind:value={limitBasis}><option value="days">Days with consumption</option><option value="events">Intake events</option><option value="quantity">Measured quantity</option></select>
      </label>
    {/if}
    {#if numeric}
      <label>Unit <input required maxlength="24" bind:value={unit} placeholder="e.g. L, min, km" /></label>
      {#if sourceKind === 'tracker'}
        <label>Measurement source
          <select bind:value={stream}><option value="daily">Daily values</option><option value="events">Event values</option></select>
        </label>
      {/if}
    {/if}
    {#if sourceKind === 'tracker' || sourceKind === 'dietary'}
      <label>Linked tracker
        <select bind:value={trackerId} onchange={() => {
          if (numeric && !unit.trim()) unit = choices.find(({ id }) => id === trackerId)?.unit ?? '';
        }}>
          <option value="">Select a tracker</option>
          {#each choices as tracker (tracker.id)}
            <option value={tracker.id}>{tracker.name}{tracker.archived ? ' (archived)' : tracker.enabled ? '' : ' (disabled)'}</option>
          {/each}
        </select>
      </label>
    {/if}
    {#if kind === 'abstinence'}
      <label class="inline-field"><input type="checkbox" bind:checked={everyDay} /> Target every eligible day</label>
    {/if}
    {#if kind !== 'abstinence' || !everyDay}
      <label>{targetLabel}
        <input type="number" bind:value={target} min={kind === 'limit' ? 0 : numeric ? .000001 : 1}
          max={kind === 'habit' ? 100 : undefined} step={numeric ? 'any' : '1'} required />
      </label>
    {/if}
    {#if canShowOnToday}
      <label class="inline-field"><input type="checkbox" bind:checked={showOnToday} /> Show on Today</label>
    {/if}

      <label>Description <textarea rows="2" maxlength="400" bind:value={description}></textarea></label>
      <label>Visualisation
        <select bind:value={style}>{#each Object.entries(challengeStyles) as [id, label]}<option value={id}>{label}</option>{/each}</select>
      </label>
      <label>Symbol
        <select bind:value={symbol}>{#each Object.entries(challengeSymbols) as [id, label]}<option value={id}>{label}</option>{/each}</select>
      </label>
      <label>Colour <input type="color" bind:value={color} /></label>
    </div>
  <figure class="challenge-preview" style:--challenge-color={color}>
    <figcaption>{challengeStyles[style]} preview</figcaption>
    {#if style === 'bar'}
      <meter min="0" max="7" value="3" aria-label="Example progress"></meter>
    {:else if style === 'calendar'}
      <div class="challenge-calendar" aria-hidden="true">
        {#each [1, 2, 3, 4, 5, 6, 7] as day}<span class="challenge-day" class:filled={day <= 3}>{day}</span>{/each}
      </div>
    {:else}
      <div class="unit-grid" aria-hidden="true">
        {#each [1, 2, 3, 4, 5, 6, 7] as day}<PreviewIcon size={26} class={day <= 3 ? 'filled-unit' : 'empty-unit'} />{/each}
      </div>
    {/if}
  </figure>
  {#if challenge}
    <p class="journal-key">Changing dates applies these settings to the open period. Other recurring edits start next period. Closed periods retain their original rules. Entries outside the new dates stay saved.</p>
  {/if}
  </details>
  {#if error}<p role="alert">{error}</p>{/if}
  <div class="actions sheet-actions">
    <button class="primary" type="submit" disabled={saving}>{template && !challenge ? 'Start challenge' : 'Save challenge'}</button>
    <button type="button" onclick={() => close()}>Cancel</button>
  </div>
</form>
