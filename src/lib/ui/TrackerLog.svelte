<script lang="ts">
 import {resolve} from '$app/paths';
 import {journalFragment} from '$lib/domain/journal-navigation';
 import {groupedParent} from '$lib/domain/grouped-input';
 import GroupedInput from "./GroupedInput.svelte";
 import { groupedInputs } from "$lib/domain/grouped-input";
 import {trackerExplanation} from '$lib/domain/explanations';
 import Evidence from './Evidence.svelte';
 import TrackerDetailName from './TrackerDetailName.svelte';
 import WaterSetup from './WaterSetup.svelte';
 import { defaultTrackers } from '$lib/domain/catalogue';
 import { convertUnit } from '$lib/domain/units';
 let changingTarget = $state(false);
  import TrackerGlyph from './TrackerGlyph.svelte';
  import { locale, translate as t, formatNumber } from '$lib/i18n';
  import { displayName, groupedOptionLabel } from '$lib/presentation';
  import { untrack } from 'svelte';
  import { plantLogTrackerId } from '$lib/domain/plants';
  import type { LocalDate } from '$lib/domain/local-date';
  import { allowsEvents, ingredientOptions, isFoodTracker, type assessAbstinence } from '$lib/domain/daily';
  import { observationLabels, observationState, type DailyObservation, type LogEntry, type Observation, type TrackerDefinition } from '$lib/domain/trackers';
  import { answerRating, answerPresence, changeEvent, changeObservation, ReviewEntry, updateObservation, type Undo } from '$lib/data/logging';
  import QuickPlantLog from './QuickPlantLog.svelte';
  import ObservationEditor from './ObservationEditor.svelte';
  import Sheet from './Sheet.svelte';
  import PrimaryTrackerInput from './PrimaryTrackerInput.svelte';
  import { ratingLabels, acceptsPresence, needsValue, numericInput, recordedLabel } from '$lib/domain/tracker-input';
  import AnswerPair from './AnswerPair.svelte';
  import { formatDate } from '$lib/domain/periods';
  import { Minus, Plus } from './icons';
  import { stateIcons } from './icons';

  let { selections = [], tracker, date, waterEnough, observation, events, linkedEvents, assessment, sourceNames, mutate, undo, undoLast, advanced = false, iconStyle = 'line', initialOpen = false }: {
    selections?: DailyObservation[];
    tracker: TrackerDefinition;
    iconStyle?: 'line' | 'emoji' | 'none';
    date: LocalDate;
    waterEnough?: boolean;
    observation?: DailyObservation;
    events: LogEntry[];
    linkedEvents: LogEntry[];
    assessment?: ReturnType<typeof assessAbstinence>;
    sourceNames: Map<string, string>;
    mutate: (action: () => Promise<Undo>, message: string) => Promise<boolean>;
    undo?: Undo;
    undoLast: () => Promise<void>;
    initialOpen?: boolean;
    advanced?: boolean;
  } = $props();

  const stateId = $props.id();
  let selectionOnly=$derived(['weather:daily','work:daily'].includes(tracker.id));
  let selectionLabel=$derived(groupedInputs[tracker.id]?.[0].ids.filter(id=>selections.some(r=>r.trackerId===id && r.state==='positive')).map(id=>{const definition=defaultTrackers.find(t=>t.id===id)!;return tracker.id==='lifestyle:time-outdoors'?groupedOptionLabel(definition,$locale):displayName(definition,$locale);}).join(', '));
  let inlineRating = $derived(['lifestyle:energy-level','lifestyle:mood','lifestyle:stress-level'].includes(tracker.id));
  async function rate(amount:number) { await mutate(()=>answerRating(tracker.id,date,amount), displayName(tracker,$locale)+t(' updated.',$locale)); }
  let plantBatch = $derived(tracker.id === plantLogTrackerId);
  let editor = $state<string>();
  let review = $state('');
  let open = $state(untrack(() => initialOpen));
  let dailyState = $derived(observationState(observation));
  let positiveEvents = $derived(linkedEvents.length > 0 || events.some((event) => event.state === 'positive'));
  let presence = $derived(acceptsPresence(tracker)||tracker.id==='lifestyle:time-outdoors');
  let incomplete = $derived(tracker.id==='lifestyle:time-outdoors'?false:needsValue(tracker, observation));
  let shownState = $derived(incomplete ? 'unknown' : !presence ? dailyState : assessment?.status === 'contradicted' ? 'negative' : assessment?.status === 'uncertain' ? 'unknown' :
    positiveEvents ? 'positive' : dailyState !== 'missing' ? dailyState :
    events.some(event => event.state === 'unknown') ? 'unknown' : events.some(event => event.state === 'negative') ? 'negative' : 'missing');
  let conflict = $derived(!assessment && presence && (positiveEvents || dailyState === 'positive') &&
    (dailyState === 'negative' || events.some(event => event.state === 'negative')));
  let label = $derived(recordedLabel(tracker, observation));
  let symptom = $derived(tracker.groupId === 'symptoms' || tracker.id.startsWith('symptoms:'));
  let StateIcon = $derived(stateIcons[shownState]);
  let measurement = $derived(numericInput(tracker, observation));
  let stepper = $derived(tracker.kind === 'count' || tracker.kind === 'quantity' || tracker.kind === 'duration');
  let amount = $derived(measurement?.amount);
  let unit = $derived(measurement?.unit ?? tracker.unit ?? (tracker.kind === 'duration' ? 'min' : tracker.kind === 'count' ? 'count' : ''));
  const hourUnits = ['h', 'hr', 'hours'];
  const minuteUnits = ['min', 'minutes'];
  let compactValue = $derived(amount !== undefined
    ? (tracker.kind === 'duration' && [...hourUnits, ...minuteUnits].includes(unit.toLowerCase())
      ? formatDuration(amount, unit) : formatNumber(amount, $locale) + (unit === 'count' ? '' : ' ' + unit))
    : events.length + linkedEvents.length > 0 ? (events.length + linkedEvents.length) + t(" events", $locale) : '');

  let visibleValue = $derived(tracker.id==='lifestyle:time-outdoors'?(amount!==undefined?compactValue:selectionLabel||(dailyState==='positive'?t('Yes',$locale):'')):presence ? label || (advanced ? compactValue : '') :
    incomplete ? t("Needs a value", $locale) : stepper && amount !== undefined ? (tracker.kind === 'duration' ? compactValue : label) : label);

  function formatDuration(value: number, storedUnit: string) {
    const mins = Math.round(minuteUnits.includes(storedUnit.toLowerCase()) ? value : value * 60);
    if(tracker.id==='lifestyle:time-outdoors'&&$locale==='de')return mins<60?mins+' Min.':Math.floor(mins/60)+' Std.'+(mins%60?' '+(mins%60)+' Min.':'');
    return mins < 60 ? mins + 'm' : Math.floor(mins / 60) + 'h' + (mins % 60 ? ' ' + (mins % 60) + 'm' : '');
  }

  function showDetails() {
    open = true;
  }

  async function answer(value: 'positive' | 'negative') {
    const selected = date;
    const label = value === dailyState ? t("cleared", $locale) : value === 'positive' ? t("Yes", $locale) : t("No", $locale);
    await mutate(async () => {
      try {
        return (await answerPresence(tracker.id, selected, value)).undo;
      } catch (issue) {
        if (issue instanceof ReviewEntry) { review = issue.message; showDetails(); }
        throw issue;
      }
    }, displayName(tracker, $locale) + ' · ' + label + ' · ' + formatDate(selected));
  }

  function adjust(direction: 1 | -1) {
    if (!unit || (measurement && measurement.measure && measurement.measure !== tracker.kind)) {
      editor = 'daily';
      showDetails();
      return;
    }
    const measure = tracker.kind;
    if (measure !== 'count' && measure !== 'quantity' && measure !== 'duration') return;
    const fallbackUnit = unit;
    void mutate(() => updateObservation(tracker.id, date, (previous) => {
      const current = previous?.state === 'positive' ? previous.value : undefined;
      if (current && (current.kind !== 'number' || (current.measure && current.measure !== measure))) return previous;
      const storedUnit = current?.unit ?? fallbackUnit;
      if (tracker.id === 'lifestyle:water-intake' && !['l', 'ml'].includes(storedUnit.toLowerCase())) return previous;
      const normalized = storedUnit.toLowerCase();
      const step = measure === 'duration' && minuteUnits.includes(normalized) ? 15 :
        (measure === 'duration' && hourUnits.includes(normalized)) || (measure === 'quantity' && normalized === 'l') ? .25 :
        tracker.id === 'lifestyle:water-intake' && normalized === 'ml' ? 250 : 1;
      const next = Math.max(0, Math.round(((current?.amount ?? 0) + direction * step) * 10000) / 10000);
      return { state: 'positive', value: { kind: 'number', amount: next, unit: storedUnit, measure }, note: previous?.note };
    }), displayName(tracker, $locale) + t(" updated.", $locale));
  }

  function setState(next: 'positive' | 'negative' | 'unknown' | 'missing') {
    if ((!presence && (next === 'positive' || next === 'negative')) || next === dailyState) return;
    editor = undefined;
    void mutate(() => updateObservation(tracker.id, date, (current) => {
      if (current?.state === next) return current;
      return next === 'missing' ? undefined : { state: next, note: current?.note };
    }), displayName(tracker, $locale) + (next === 'positive' ? t(" recorded.", $locale) : t(" updated.", $locale)));
  }

  async function addWater(litres: number) {
    return mutate(() => updateObservation(tracker.id, date, (previous) => {
      const current = numericInput(tracker, previous);
      if(current && convertUnit(current.amount,current.unit,'L') === undefined) return previous;
      const unit = current?.unit ?? 'L';
      const total = (current?.amount ?? 0) + convertUnit(litres, 'L', unit)!;
      return { state: 'positive', value: { kind: 'number', amount: Math.round(total * 1e6) / 1e6, unit, measure: 'quantity' }, note: previous?.note };
    }), displayName(tracker, $locale) + t(" updated.", $locale));
  }

  async function saveEvent(value: Observation, details: Pick<LogEntry, 'food' | 'meal' | 'localTime' | 'plantIds' | 'medicationName'>) {
    const existing = events.find((event) => event.id === editor);
    const id = existing?.id ?? crypto.randomUUID();
    const timing = existing?.localTime === details.localTime ? {
      instant: existing?.instant, timeZone: existing?.timeZone
    } : {};
    const saved = await mutate(() => changeEvent(id, {
      ...value, ...details, ...timing, id, trackerId: tracker.id, date,
      createdAt: existing ? existing.createdAt : Date.now()
    }),
      existing ? t("Event updated.", $locale) : t("Event recorded.", $locale));
    if (saved) editor = undefined;
    return saved;
  }

  async function saveObservation(value: Observation) {
    const saved = await mutate(() => changeObservation(tracker.id, date, value), displayName(tracker, $locale) + t(" updated.", $locale));
    if (saved) {
      editor = undefined;
      if (!presence && !allowsEvents(tracker) && tracker.id !== 'lifestyle:water-intake') open = false;
    }
    return saved;
  }

  function detail(value: Observation) {
    const measurement = value.state === 'positive' ? value.value : undefined;
    if (measurement?.kind === 'number') return recordedLabel(tracker, value) ?? measurement.amount + ' ' + measurement.unit;
    if (measurement?.kind === 'items') return measurement.itemIds.join(', ');
    return measurement?.kind === 'text' ? measurement.text : undefined;
  }
</script>

<article class="tracker-tile" class:rating-row={inlineRating} class:simple-tile={!advanced} class:symptom-tile={symptom} aria-label={displayName(tracker, $locale)} data-observation={conflict ? 'conflict' : shownState}>
  <button class="tile-name" type="button" aria-label={t("Details for ", $locale) + displayName(tracker, $locale)} onclick={showDetails} aria-haspopup="dialog">
    {#if !plantBatch && iconStyle !== 'none'}<span class="tile-icon" style:--tracker-colour={tracker.color}><TrackerGlyph {tracker} /></span>{/if}
    <span class="tracker-copy">
    <strong><TrackerDetailName name={plantBatch ? t("Entries", $locale) : displayName(tracker, $locale)} /></strong>{#if groupedInputs[tracker.id] && !selectionOnly}<small>{t('Details ›',$locale)}</small>{/if}
    {#if presence && !plantBatch}
      <small id={stateId} class:conflict={conflict || assessment?.status === 'contradicted'}>
        {#if assessment?.status === 'personal'}{t('Your answer · ingredients incomplete',$locale)}{:else if conflict}{t("± Conflicting evidence", $locale)}{:else if assessment?.status === 'contradicted'}{t("Conflicting records", $locale)}{:else if assessment?.status === 'uncertain'}{t("Unconfirmed", $locale)}{:else if shownState === 'unknown'}{t("Unknown", $locale)}{:else if shownState === 'missing'}<span class="sr-only">{t("Unrecorded", $locale)}</span>
        {:else if visibleValue}{tracker.kind === 'notes' || tracker.kind === 'unique-items' ? visibleValue : t(visibleValue || '', $locale)}
        {:else if positiveEvents}{t("From journal entries", $locale)}{/if}
      </small>
    {/if}
    </span>
  </button>
  {#if selectionOnly}<button class="tile-main" type="button" onclick={showDetails}>{selectionLabel || t("Select",$locale)}</button>
  {:else if inlineRating}<div class="inline-ratings" role="group" aria-label={displayName(tracker,$locale)}>{#each ratingLabels(tracker) as label,index}<button type="button" aria-pressed={measurement?.amount===index+1} onclick={()=>rate(index+1)}>{t(label,$locale)}</button>{/each}</div>
  {:else if !plantBatch && presence}
    <AnswerPair name={displayName(tracker, $locale)} state={conflict || assessment?.status === 'contradicted' ? undefined : shownState}
      {answer} describedBy={stateId} />
  {:else if !plantBatch}
    <button class="tile-main" type="button" aria-label={t("Open ", $locale) + displayName(tracker, $locale) + t(" details", $locale)}
      aria-describedby={stateId} onclick={showDetails}>
      <span class="tile-state" id={stateId}>
        {#if visibleValue}<span class="tile-value">{tracker.kind === 'notes' || tracker.kind === 'unique-items' ? visibleValue : t(visibleValue || '', $locale)}</span>
        {:else if !presence && shownState === 'missing'}<Plus size={16}/>{t("Log", $locale)}{:else}<StateIcon size={16}/>{presence || shownState !== 'positive' ? t(observationLabels[shownState], $locale) : t("Recorded", $locale)}{/if}
      </span>
    </button>
  {/if}
  {#if advanced && stepper && !tracker.simpleWater && Boolean(unit) && (tracker.id !== 'lifestyle:water-intake' || ['l', 'ml'].includes(unit.toLowerCase()))}
    <div class="tile-steps">
      {#if amount !== undefined && amount > 0}
        <button type="button" class="icon-button" aria-label={t("Decrease ", $locale) + displayName(tracker, $locale)} onclick={() => adjust(-1)}><Minus size={16} /></button>
      {/if}
      <button type="button" class="icon-button" aria-label={t("Increase ", $locale) + displayName(tracker, $locale)} title={tracker.id === 'lifestyle:water-intake' ? t("Add 250 ml", $locale) : undefined} onclick={() => adjust(1)}><Plus size={16} /></button>
    </div>
  {/if}
</article>

{#if open}
<Sheet title={displayName(tracker, $locale)} close={() => { open = false; review = ''; editor = undefined; }}>
{#if groupedInputs[tracker.id]}<GroupedInput {tracker} {date} {mutate} close={()=>{open=false;}} />
{:else}
{#if ['lifestyle:fasting','meals:juice-cleanse'].includes(tracker.id)}<p>{t('Fasting and juice cleanses are observations, not recommendations or claims of benefit.', $locale)}</p>{/if}
{#if !tracker.goal && (tracker.id === 'lifestyle:walking' || tracker.sourceId === 'lifestyle:walking')}
<button onclick={() => changingTarget = !changingTarget}>{t('Recording mode', $locale)}</button>
{#if changingTarget}{@const source=defaultTrackers.find(t=>t.id==='lifestyle:walking')!}<WaterSetup tracker={source} previous={tracker} close={() => { changingTarget=false; open=false; }} />{/if}
{/if}
  {#if review}<p role="status">{t(review, $locale)}</p>{/if}
  {#if tracker.id === 'lifestyle:water-intake' && waterEnough !== undefined}<p class="journal-key">{t("Earlier check-in without a defined target:", $locale)} {waterEnough ? t("Yes", $locale) : t("No", $locale)}{t(". This is separate from measured amounts.", $locale)}</p>{/if}
  {#if tracker.goal}<button onclick={() => changingTarget = !changingTarget}>{t('Change target', $locale)}</button>{#if changingTarget}{@const source = defaultTrackers.find(t => t.id === tracker.goal?.source)}{#if source}<WaterSetup tracker={source} previous={tracker} close={() => { changingTarget = false; open = false; }} />{/if}{/if}<p>{tracker.goal.direction === 'minimum' ? '≥' : '≤'} {formatNumber(tracker.goal.amount, $locale)} {tracker.goal.unit}{t(". This personal target stays attached to this tracker and its history.", $locale)}</p>{/if}
  {#if !plantBatch && !presence}
    {#if incomplete}<p class="log-detail">{t("This earlier entry needs a value. Choose a value or update its status.", $locale)}</p>{/if}
    {#if !editor}
      <PrimaryTrackerInput {tracker} {observation} save={saveObservation} {addWater} />
    {/if}
    <details>
      <summary>{t("Change entry", $locale)}</summary>
      <div class="actions">
        <button type="button" aria-pressed={dailyState === 'unknown'} onclick={() => setState('unknown')}>{t("I don't know", $locale)}</button>
        <button type="button" aria-pressed={dailyState === 'missing'} onclick={() => setState('missing')}>{t('Remove entry', $locale)}</button>
      </div>
    </details>
    {#if observation?.note}<p class="log-detail">{observation.note}</p>{/if}
    {#if allowsEvents(tracker)}
      <button type="button" onclick={() => { editor = editor === 'new' ? undefined : 'new'; }}>{t("Add event", $locale)}</button>
      {#if editor === 'new'}<ObservationEditor {tracker} eventMode save={saveEvent} cancel={() => { editor = undefined; }} />{/if}
    {/if}
  {/if}
  {#if !plantBatch && presence}
  <p class="sheet-label">{t("Daily check-in", $locale)}</p>
  <div class="actions">
    <button class="quick-yes" type="button" aria-label={t("Yes: ", $locale) + displayName(tracker, $locale)}
      aria-pressed={dailyState === 'positive'} onclick={() => setState('positive')}>{t("Yes", $locale)}</button>
    {#each ['negative', 'unknown', 'missing'] as next}
      <button type="button" aria-pressed={dailyState === next} onclick={() => setState(next as typeof dailyState)}>
        {t(next === 'unknown' ? "I don't know" : next === 'missing' ? 'Remove entry' : observationLabels[next as typeof dailyState], $locale)}
      </button>
    {/each}
  </div>
  <div class="actions sheet-tools">
    <button type="button" aria-expanded={editor === 'daily'} onclick={() => { editor = editor === 'daily' ? undefined : 'daily'; }}>{t("Edit details", $locale)}</button>
    {#if allowsEvents(tracker)}
      <button type="button" aria-expanded={editor === 'new'}
        onclick={() => { editor = editor === 'new' ? undefined : 'new'; }}>{isFoodTracker(tracker) ? t("Add food event", $locale) : tracker.groupId === 'medication' || tracker.id.startsWith('medication:') ? t("Add intake", $locale) : t("Add event", $locale)}</button>
    {/if}
  </div>

  {#if observation && (detail(observation) || (observation.note && observation.note !== detail(observation)))}
    <p class="log-detail">{[detail(observation), observation.note === detail(observation) ? undefined : observation.note].filter(Boolean).join(' · ')}</p>
  {/if}
  {#if conflict || (positiveEvents && observation && observation.state !== 'positive')}
    <p class="log-detail">{t("The daily state and recorded events differ. Edit the daily state or the events below.", $locale)}</p>
  {/if}
  {#if linkedEvents.length}
    <p class="log-detail">{t("Also recorded under", $locale)} {linkedEvents.map((event) =>
      event.food?.name || sourceNames.get(event.trackerId) || event.trackerId).join(', ')}.</p>
  {/if}
  {#if assessment}
    <p class="log-detail">{t(assessment.definition, $locale)}</p>
    {#if assessment.status === 'contradicted'}
      <p class="log-detail"><strong>{assessment.claim === 'positive' ? t("Confirmation conflicts with logged consumption", $locale) : t("Logged consumption rules this out", $locale)}</strong>
        · {#each assessment.sources as id}<a href={resolve('/')+journalFragment(date,groupedParent(id)??id)}>{sourceNames.get(id)??id}</a> {/each}.</p>
    {:else if assessment.status === 'uncertain'}
      <p class="log-detail"><strong>{t("Unconfirmed", $locale)}</strong> {t("· ingredient information is incomplete.", $locale)}</p>
    {:else if assessment.status === 'personal'}
      <p class="log-detail">{t('Your answer · ingredient information is incomplete.',$locale)}</p>
    {:else if assessment.status === 'confirmed'}
      <p class="log-detail"><strong>{t("Confirmed by you", $locale)}</strong></p>
    {/if}
  {/if}

  {#if editor === 'daily'}
    <ObservationEditor {tracker} {observation} save={saveObservation} cancel={() => { editor = undefined; }} />
  {:else if editor === 'new'}
    <ObservationEditor {tracker} eventMode save={saveEvent} cancel={() => { editor = undefined; }} />
  {/if}

  {/if}
  {#if events.length}
    <ul class="plain-list events" aria-label={plantBatch ? t("Saved plant entries", $locale) : undefined}>
      {#each events as event, index (event.id)}
        <li>
          <strong>{event.medicationName || event.food?.name || t("Event ", $locale) + (index + 1)}</strong>
          <span>{[event.localTime, detail(event), event.meal?.occasion === 'main' ? t("Main meal", $locale) : event.meal?.occasion === 'snack' ? t("Snack", $locale) : undefined,
            event.meal?.ingredients ? t("Ingredients: ", $locale) + ingredientOptions[event.meal.ingredients] : undefined, event.note].filter(Boolean).join(' · ')}</span>
          <div class="actions">
            <button type="button" aria-label={t("Edit event ", $locale) + (index + 1)} onclick={() => { editor = event.id; }}>{t("Edit", $locale)}</button>
            <button type="button" aria-label={t("Remove event ", $locale) + (index + 1)} onclick={() => {
              if (editor === event.id) editor = undefined;
              void mutate(() => changeEvent(event.id), t("Event removed.", $locale));
            }}>{t("Remove", $locale)}</button>
          </div>
          {#if editor === event.id && plantBatch}
            <QuickPlantLog today={date} entry={event} close={() => { editor = undefined; }} />
          {:else if editor === event.id}
            <ObservationEditor {tracker} {event} eventMode save={saveEvent} cancel={() => { editor = undefined; }} />
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
  {#if undo}<button type="button" class="text-button" onclick={undoLast}>{t("Undo", $locale)}</button>{/if}
{/if}
<Evidence expanded heading explanation={trackerExplanation(tracker.goal?.source ?? tracker.sourceId ?? tracker.id)} />
</Sheet>
{/if}
