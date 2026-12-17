<script lang="ts">
 import {trackerExplanation} from '$lib/domain/explanations';
 import Evidence from './Evidence.svelte';
  import { locale, translate as t } from '$lib/i18n';
  import { displayName, displayDescription } from '$lib/presentation';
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

  let standard=$derived(Boolean(template && template.id!=='custom' && !challenge));
  const initial = untrack(() => {
    const rules = challenge?.revisions.at(-1)?.rules ?? templateRules(template, today);
    return rules;
  });
  let name = $state(untrack(() => challenge ? displayName(challenge, $locale) : template ? displayName(template, $locale) : ''));
  let description = $state(untrack(() => challenge || template ? displayDescription((challenge || template)!, $locale) : ''));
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
  let target = $state<number | undefined>(untrack(() => !challenge && template && ['water', 'screen-limit'].includes(template.id) ? undefined : initial.target));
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
  let targetLabel = $derived(kind === 'limit' ? t("Maximum per period", $locale) : kind === 'minimum' ? t("Minimum per day", $locale) : kind === 'habit' ? t("Target share of days (%)", $locale) : t("Target per period", $locale));
  let canShowOnToday = $derived((sourceKind === 'manual' && kind === 'minimum') || ['habit', 'days', 'abstinence'].includes(kind));
  let PreviewIcon = $derived(style === 'circles' ? challengeSymbolIcons.circle : challengeSymbolIcons[symbol]);

  let simple = $derived(['days', 'abstinence'].includes(kind) || (kind === 'habit' && target === 100));
  let daily = $derived(kind === 'habit' || (kind === 'abstinence' && everyDay));
  let enableId = $state('');
  let sourceTracker = $derived(choices.find(item => item.id === trackerId));
  let suggestion = $derived(!challenge && sourceKind === 'manual' && name.trim()
    ? choices.find(item => !item.archived && (' ' + name.trim().toLowerCase() + ' ').includes(' ' + item.name.toLowerCase() + ' ')) : undefined);
  let countsNo = $derived(kind === 'abstinence' && sourceKind === 'tracker');
  let frequency = $derived(daily ? t("Every day", $locale) : target + ' ' + t(target===1?'day':'days',$locale) +
    ' ' + t(schedule === 'week' ? 'per week' : schedule === 'month' ? 'per month' : schedule === 'year' ? 'per year' : 'in total',$locale));

  function setFrequency(all: boolean) {
    if (daily === all) return;
    if (kind === 'abstinence') everyDay = all;
    else kind = all ? 'habit' : 'days';
    target = all ? (kind === 'habit' ? 100 : 7) : 3;
  }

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
      if (!challenge && simple && !daily && schedule === 'week' && target > 7) throw new Error('Choose up to seven days per week.');
      if (numeric && !unit.trim()) throw new Error('Enter a measurement unit.');
      if ((sourceKind === 'tracker' || sourceKind === 'dietary') && !choices.some(({ id }) => id === trackerId)) {
        throw new Error('Choose a tracker compatible with this rule.');
      }
      const selectedTracker = choices.find(({ id }) => id === trackerId);
      if (numeric && sourceKind === 'tracker' && selectedTracker?.unit &&
        ['lifestyle:water-intake', 'lifestyle:fasting', 'lifestyle:sleep-duration'].includes(selectedTracker.id) &&
        convertChallengeValue(1, selectedTracker.unit, unit) === undefined) {
        throw new Error(t("Choose a unit compatible with ", $locale) + selectedTracker.name + '.');
      }
      const source: ChallengeSource = sourceKind === 'tracker' || sourceKind === 'dietary'
        ? { kind: sourceKind, trackerId } : { kind: sourceKind };
      const rules: ChallengeRules = {
        start: first, end: last, recurrence, kind, source, weekStart: initial.weekStart ?? 0,
        target: fixedRange && kind === 'abstinence' && everyDay ? dayCount(fixedRange) : target,
        everyDay: kind === 'abstinence' && everyDay ? true : undefined,
        unit: numeric ? unit.trim() : undefined,
        stream: numeric ? stream : undefined,
        limitBasis: kind === 'limit' ? limitBasis : undefined
      };
      saving = true;
      await saveChallenge(challenge?.id, { name: (challenge || template) && name.trim() === displayName((challenge || template)!, $locale) ? (challenge || template)!.name : name.trim(), description: (challenge || template) && description.trim() === displayDescription((challenge || template)!, $locale) ? (challenge || template)!.description : description.trim(), color, style, symbol,
        showOnToday: canShowOnToday ? showOnToday : undefined }, rules, today, standard && 'trackerId' in source ? source.trackerId : 'trackerId' in source && source.trackerId===enableId?enableId:undefined);
      close(true);
    } catch (issue) {
      if(!standard) advancedOpen = true;
      error = issue instanceof Error ? issue.message : t("The challenge could not be saved.", $locale);
    } finally { saving = false; }
  }
</script>

{#snippet enableOption()}
  {#if standard && sourceTracker && !sourceTracker.enabled}<p class="journal-key form-wide">{t('Starting this challenge also enables its required journal tracker.',$locale)}</p>
  {:else if (sourceKind === 'tracker' || sourceKind === 'dietary') && sourceTracker && !sourceTracker.enabled && !sourceTracker.archived}
    <label class="inline-field form-wide enable-linked">
      <input type="checkbox" checked={enableId === trackerId} onchange={event => enableId = event.currentTarget.checked ? trackerId : ''} />
      {t("Turn on", $locale)} {displayName(sourceTracker, $locale)} {t("in my journal when I save", $locale)}
    </label>
  {/if}
{/snippet}

{#if template?.id === 'plants'}
  <div class="template-explanation"><p>{t("A varied plant diet was associated with greater gut microbiome diversity in the American Gut Project. Fruit, vegetables, grains, legumes, nuts, seeds, herbs and spices can contribute. Each distinct plant counts once per week under the existing counting rules. Thirty is a challenge goal, not a medical threshold.", $locale)}</p><a href="https://journals.asm.org/doi/10.1128/mSystems.00031-18" target="_blank" rel="noreferrer">{t("American Gut Project", $locale)}</a></div>
{/if}
<Evidence expanded={standard} explanation={template?.rules.source.kind==='tracker'||template?.rules.source.kind==='dietary'?trackerExplanation(template.rules.source.trackerId):undefined} />
<form class="editor challenge-editor" onsubmit={submit}>
  <div class="field-grid">
    {#if !standard}<label>{t("Name", $locale)} <input required maxlength="80" bind:value={name} /></label>{/if}
    <label>{t("Schedule", $locale)}
      <select bind:value={schedule}>
        <option value="ongoing">{t("Ongoing · no reset", $locale)}</option>
        <option value="fixed">{t("Fixed number of days", $locale)}</option>
        <option value="week">{t("Weekly target", $locale)}</option>
        <option value="month">{t("Monthly target", $locale)}</option>
        <option value="year">{t("Yearly target", $locale)}</option>
      </select>
    </label>
    {#if simple && !advancedOpen}
      {#if !standard}<label>{t("What counts?", $locale)}
        <select value={sourceKind === 'manual' ? '' : trackerId} onchange={event => {
          trackerId = event.currentTarget.value;
          sourceKind = !trackerId ? 'manual' : trackerId.startsWith('abstinence:') ? 'dietary' : 'tracker';
        }}>
          <option value="">{t("I’ll log this habit myself", $locale)}</option>
          {#each choices.filter(item => !item.archived || item.id === trackerId) as item}
            <option value={item.id}>{displayName(item, $locale)} · {kind === 'abstinence' && !item.id.startsWith('abstinence:') ? t("No", $locale) : t("Yes", $locale)}{item.enabled ? '' : t(" (disabled)", $locale)}</option>
          {/each}
        </select>
      </label>
      <p class="journal-key form-wide">
        {#if sourceKind === 'manual'}{t("Manual check-ins stay in Challenges. Choose a journal tracker to compare this habit in Patterns.", $locale)}
          {#if suggestion}
            <button type="button" class="text-button" onclick={() => {
              if (!suggestion) return;
              trackerId = suggestion.id;
              sourceKind = trackerId.startsWith('abstinence:') ? 'dietary' : 'tracker';
            }}>{t("Link", $locale)} {displayName(suggestion, $locale)}</button>
          {/if}
        {:else}
          {countsNo ? t("Choose No for ", $locale) + displayName(sourceTracker, $locale) + t(" to count the day.", $locale) : sourceKind === 'dietary' ? t("Only confirmed days count.", $locale) : t("Yes counts toward this challenge.", $locale)}
          {#if sourceTracker?.enabled}{t("Your answer also updates Patterns.", $locale)}{/if}
        {/if}
      </p>
      {@render enableOption()}
      {/if}{#if standard}{@render enableOption()}{/if}
      <div class="form-wide frequency" role="group" aria-label={t("How often?", $locale)}>
        <span>{t("How often?", $locale)}</span>
        <button type="button" aria-pressed={daily} onclick={() => setFrequency(true)}>{t("Every day", $locale)}</button>
        <button type="button" aria-pressed={!daily} onclick={() => setFrequency(false)}>{schedule === 'week' ? t("Days per week", $locale) : schedule === 'month' ? t("Days per month", $locale) : schedule === 'year' ? t("Days per year", $locale) : t("Set a total", $locale)}</button>
      </div>
      {#if !daily}
        <label>{schedule === 'week' ? t("Days per week", $locale) : t("Number of days", $locale)}
          <input type="number" bind:value={target} min="1" max={schedule === 'week' ? 7 : undefined} step="1" required />
        </label>
      {/if}
    {:else if !advancedOpen}
      <p class="journal-key form-wide">{description || t(challengeKinds[kind], $locale)}</p>
      {@render enableOption()}
      <label>{kind === 'minimum' ? t("Daily minimum", $locale) : kind === 'limit' ? t("Maximum", $locale) : kind === 'habit' ? t("Target share of days (%)", $locale) : t("Target", $locale)}{unit ? ' (' + unit + ')' : ''}
        <input type="number" bind:value={target} min={kind === 'limit' ? 0 : numeric ? .000001 : 1} step={numeric ? 'any' : '1'} required />
      </label>
    {/if}
    <label>{t("Start date", $locale)} <input required type="date" bind:value={start} /></label>
    {#if schedule === 'fixed'}
      <label>{t("Duration (days)", $locale)} <input required type="number" min="1" step="1" bind:value={duration} /></label>
    {:else if schedule !== 'ongoing'}
      <label>{t("End date (optional)", $locale)} <input type="date" bind:value={cutoff} /></label>
    {/if}
  </div>
  {#if !standard}{#if fixedRange}
    <p class="schedule-summary">{simple ? frequency + ' · ' : ''}{formatRange(fixedRange)} &middot; {duration} {duration === 1 ? t("day", $locale) : t("days", $locale)}</p>
  {:else if schedule === 'ongoing'}
    <p class="schedule-summary">{simple ? frequency + ' · ' : ''}{t("No end date. Progress adds up without a reset.", $locale)}</p>
  {:else if schedule !== 'fixed'}
    <p class="schedule-summary">{simple ? frequency + ' · ' : ''}{t(schedule==='week'?(initial.weekStart===5?'A new week starts every Saturday.':initial.weekStart===6?'A new week starts every Sunday.':'A new week starts every Monday.'):schedule==='month'?'A new month starts on the first of each month.':'A new year starts on January 1.',$locale)} {t('Your history stays saved.',$locale)}</p>
  {/if}
  {/if}{#if !standard}<details class="journal-picker" bind:open={advancedOpen}>
    <summary>{t("Advanced settings", $locale)}</summary>
    <div class="field-grid">
    <label>{t("Challenge type", $locale)}
      <select bind:value={kind} onchange={updateKind}>
        {#each Object.entries(challengeKinds) as [id, label]}<option value={id}>{t(label, $locale)}</option>{/each}
      </select>
    </label>
    <label>{t("How to count progress", $locale)}
      <select bind:value={sourceKind}>
        <option value="manual">{t("Manual tracking", $locale)}</option>
        <option value="tracker">{t("Linked tracker", $locale)}</option>
        {#if ['habit', 'days', 'abstinence'].includes(kind)}<option value="dietary">{t("Dietary assessment", $locale)}</option>{/if}
        {#if kind === 'unique'}<option value="plants">{t("Identified plants from food and meals", $locale)}</option>{/if}
      </select>
    </label>
    {#if kind === 'limit'}
      <label>{t("Limit measured in", $locale)}
        <select bind:value={limitBasis}><option value="days">{t("Days with consumption", $locale)}</option><option value="events">{t("Intake events", $locale)}</option><option value="quantity">{t("Measured quantity", $locale)}</option></select>
      </label>
    {/if}
    {#if numeric}
      <label>{t("Unit", $locale)} <input required maxlength="24" bind:value={unit} placeholder={t("e.g. L, min, km", $locale)} /></label>
      {#if sourceKind === 'tracker'}
        <label>{t("Measurement source", $locale)}
          <select bind:value={stream}><option value="daily">{t("Daily values", $locale)}</option><option value="events">{t("Event values", $locale)}</option></select>
        </label>
      {/if}
    {/if}
    {#if sourceKind === 'tracker' || sourceKind === 'dietary'}
      <label>{t("Linked tracker", $locale)}
        <select bind:value={trackerId} onchange={() => {
          if (numeric && !unit.trim()) unit = choices.find(({ id }) => id === trackerId)?.unit ?? '';
        }}>
          <option value="">{t("Select a tracker", $locale)}</option>
          {#each choices as tracker (tracker.id)}
            <option value={tracker.id}>{displayName(tracker, $locale)}{tracker.archived ? t(" (archived)", $locale) : tracker.enabled ? '' : t(" (disabled)", $locale)}</option>
          {/each}
        </select>
      </label>
    {/if}
    {#if advancedOpen}{@render enableOption()}{/if}
    {#if kind === 'abstinence'}
      <label class="inline-field"><input type="checkbox" bind:checked={everyDay} /> {t("Target every eligible day", $locale)}</label>
    {/if}
    {#if kind !== 'abstinence' || !everyDay}
      <label>{t(targetLabel, $locale)}
        <input type="number" bind:value={target} min={kind === 'limit' ? 0 : numeric ? .000001 : 1}
          max={kind === 'habit' ? 100 : undefined} step={numeric ? 'any' : '1'} required />
      </label>
    {/if}
    {#if canShowOnToday}
      <label class="inline-field"><input type="checkbox" bind:checked={showOnToday} /> {t("Show on Today", $locale)}</label>
    {/if}

      <label>{t("Description", $locale)} <textarea rows="2" maxlength="400" bind:value={description}></textarea></label>
      <label>{t("Visualisation", $locale)}
        <select bind:value={style}>{#each Object.entries(challengeStyles) as [id, label]}<option value={id}>{t(label, $locale)}</option>{/each}</select>
      </label>
      <label>{t("Symbol", $locale)}
        <select bind:value={symbol}>{#each Object.entries(challengeSymbols) as [id, label]}<option value={id}>{t(label, $locale)}</option>{/each}</select>
      </label>
      <label>{t("Colour", $locale)} <input type="color" bind:value={color} /></label>
    </div>
  <figure class="challenge-preview" style:--challenge-color={color}>
    <figcaption>{t(challengeStyles[style], $locale)} {t("preview", $locale)}</figcaption>
    {#if style === 'bar'}
      <meter min="0" max="7" value="3" aria-label={t("Example progress", $locale)}></meter>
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
    <p class="journal-key">{t("Changing dates applies these settings to the open period. Other recurring edits start next period. Closed periods retain their original rules. Entries outside the new dates stay saved.", $locale)}</p>
  {/if}
  </details>{/if}
  {#if error}<p role="alert">{t(error, $locale)}</p>{/if}
  <div class="actions sheet-actions">
    <button class="primary" type="submit" disabled={saving}>{template && !challenge ? t("Start challenge", $locale) : t("Save challenge", $locale)}</button>
    <button type="button" onclick={() => close()}>{t("Cancel", $locale)}</button>
  </div>
</form>
