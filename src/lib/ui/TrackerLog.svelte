<script lang="ts">
  import { untrack } from 'svelte';
  import { plantLogTrackerId } from '$lib/domain/plants';
  import type { LocalDate } from '$lib/domain/local-date';
  import { allowsEvents, ingredientOptions, isFoodTracker, type assessAbstinence } from '$lib/domain/daily';
  import { observationLabels, observationState, type DailyObservation, type LogEntry, type Observation, type TrackerDefinition } from '$lib/domain/trackers';
  import { changeEvent, changeObservation, updateObservation, type Undo } from '$lib/data/logging';
  import QuickPlantLog from './QuickPlantLog.svelte';
  import ObservationEditor from './ObservationEditor.svelte';
  import Sheet from './Sheet.svelte';
  import PrimaryTrackerInput from './PrimaryTrackerInput.svelte';
  import { hydrationGoal, acceptsPresence, needsValue, numericInput, recordedLabel } from '$lib/domain/tracker-input';
  import { Check, Ellipsis, Minus, Plus } from './icons';
  import { stateIcons, trackerIcon } from './icons';

  let { tracker, date, observation, events, linkedEvents, assessment, sourceNames, mutate, undo, undoLast, advanced = false, initialOpen = false }: {
    tracker: TrackerDefinition;
    date: LocalDate;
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
  let plantBatch = $derived(tracker.id === plantLogTrackerId);
  let editor = $state<string>();
  let open = $state(untrack(() => initialOpen));
  let dailyState = $derived(observationState(observation));
  let positiveEvents = $derived(linkedEvents.length > 0 || events.some((event) => event.state === 'positive'));
  let presence = $derived(acceptsPresence(tracker));
  let incomplete = $derived(needsValue(tracker, observation));
  let shownState = $derived(incomplete ? 'unknown' : !presence ? dailyState : assessment?.status === 'contradicted' ? 'negative' : assessment?.status === 'uncertain' ? 'unknown' :
    positiveEvents ? 'positive' : dailyState);
  let label = $derived(recordedLabel(tracker, observation));
  let waterCheck = $derived(tracker.id === 'lifestyle:water-intake' && dailyState === 'missing');
  let canQuickLog = $derived(presence && !plantBatch && !positiveEvents && (dailyState === 'missing' || (!advanced && dailyState !== 'positive')));
  let Icon = $derived(trackerIcon(tracker));
  let symptom = $derived(tracker.groupId === 'symptoms' || tracker.id.startsWith('symptoms:'));
  let StateIcon = $derived(!advanced && !symptom && shownState === 'positive' ? Check : stateIcons[shownState]);
  let measurement = $derived(numericInput(tracker, observation));
  let stepper = $derived(tracker.kind === 'count' || tracker.kind === 'quantity' || tracker.kind === 'duration');
  let amount = $derived(measurement?.amount);
  let unit = $derived(measurement?.unit ?? tracker.unit ?? (tracker.kind === 'duration' ? 'min' : tracker.kind === 'count' ? 'count' : ''));
  const hourUnits = ['h', 'hr', 'hours'];
  const minuteUnits = ['min', 'minutes'];
  let compactValue = $derived(amount !== undefined
    ? (tracker.kind === 'duration' && [...hourUnits, ...minuteUnits].includes(unit.toLowerCase())
      ? formatDuration(amount, unit) : amount + (unit === 'count' ? '' : ' ' + unit))
    : events.length + linkedEvents.length > 0 ? (events.length + linkedEvents.length) + ' events' : '');

  let visibleValue = $derived(presence ? label || (advanced ? compactValue : '') :
    incomplete ? 'Needs a value' : stepper && amount !== undefined ? compactValue : label);

  function formatDuration(value: number, storedUnit: string) {
    const mins = Math.round(minuteUnits.includes(storedUnit.toLowerCase()) ? value : value * 60);
    return mins < 60 ? mins + 'm' : Math.floor(mins / 60) + 'h' + (mins % 60 ? ' ' + (mins % 60) + 'm' : '');
  }

  function showDetails() {
    open = true;
  }

  function quickLog() {
    if (waterCheck) {
      void mutate(() => updateObservation(tracker.id, date, current => current ?? {
        state: 'positive', value: { kind: 'text', text: hydrationGoal }
      }), hydrationGoal);
    } else if (canQuickLog) setState('positive');
    else showDetails();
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
    }), tracker.name + ' updated.');
  }

  function setState(next: 'positive' | 'negative' | 'unknown' | 'missing') {
    if ((!presence && (next === 'positive' || next === 'negative')) || next === dailyState) return;
    editor = undefined;
    void mutate(() => updateObservation(tracker.id, date, (current) => {
      if (current?.state === next) return current;
      return next === 'missing' ? undefined : { state: next, note: current?.note };
    }), tracker.name + (next === 'positive' ? ' recorded.' : ' updated.'));
  }

  async function addWater(litres: number) {
    return mutate(() => updateObservation(tracker.id, date, (previous) => {
      const current = numericInput(tracker, previous);
      const unit = current?.unit.toLowerCase();
      if (current && unit !== 'ml' && unit !== 'l') return previous;
      const total = (current?.amount ?? 0) / (unit === 'ml' ? 1000 : 1) + litres;
      return { state: 'positive', value: { kind: 'number', amount: Math.round(total * 1e6) / 1e6, unit: 'L', measure: 'quantity' }, note: previous?.note };
    }), tracker.name + ' updated.');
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
      existing ? 'Event updated.' : 'Event recorded.');
    if (saved) editor = undefined;
    return saved;
  }

  async function saveObservation(value: Observation) {
    const saved = await mutate(() => changeObservation(tracker.id, date, value), tracker.name + ' updated.');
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

<article class="tracker-tile" class:simple-tile={!advanced} class:symptom-tile={symptom} aria-label={tracker.name} data-observation={shownState}>
  <button class="tile-main" type="button" aria-label={waterCheck ? "Complete water goal" : canQuickLog ? 'Yes: ' + tracker.name : 'Open ' + tracker.name + ' details'}
    aria-describedby={visibleValue ? stateId + ' ' + stateId + '-value' : stateId} onclick={quickLog}>
    <span class="tile-icon" style:color={tracker.color}><Icon size={21} strokeWidth={1.7} /></span>
    <strong>{tracker.name.replaceAll('/', '/\u200b')}</strong>
    <span class="tile-state" id={stateId} aria-hidden={!presence && Boolean(visibleValue)}>
      <StateIcon size={14} aria-hidden="true" />
      {presence || shownState !== 'positive' ? observationLabels[shownState] : 'Recorded'}
    </span>
    {#if waterCheck}<span class="tile-value water-action"><Check size={15} />Complete goal</span>{/if}
    {#if visibleValue}<span class="tile-value" id={stateId + '-value'}>{visibleValue}</span>{/if}
    {#if assessment?.status === 'contradicted' || assessment?.status === 'uncertain'}
      <span class="tile-value">{assessment.status === 'contradicted' ? 'Conflicting records' : 'Unconfirmed'}</span>
    {/if}
  </button>
  {#if waterCheck}
    <button class="icon-button tile-menu" type="button" aria-label="Open Water intake details" title="Measure intake" onclick={showDetails}><Ellipsis size={19} /></button>
  {:else}
    <button class="icon-button tile-menu" type="button" aria-label={'Details for ' + tracker.name} onclick={showDetails}><Ellipsis size={19} /></button>
  {/if}
  {#if advanced && stepper && !tracker.simpleWater && Boolean(unit) && (tracker.id !== 'lifestyle:water-intake' || ['l', 'ml'].includes(unit.toLowerCase()))}
    <div class="tile-steps">
      {#if amount !== undefined && amount > 0}
        <button type="button" class="icon-button" aria-label={'Decrease ' + tracker.name} onclick={() => adjust(-1)}><Minus size={16} /></button>
      {/if}
      <button type="button" class="icon-button" aria-label={'Increase ' + tracker.name} title={tracker.id === 'lifestyle:water-intake' ? 'Add 250 ml' : undefined} onclick={() => adjust(1)}><Plus size={16} /></button>
    </div>
  {/if}
</article>

{#if open}
<Sheet title={tracker.name} close={() => { open = false; editor = undefined; }}>
  {#if !plantBatch && !presence}
    {#if incomplete}<p class="log-detail">This earlier entry needs a value. Choose a value or update its status.</p>{/if}
    {#if !editor}
      <PrimaryTrackerInput {tracker} {observation} save={saveObservation} {addWater} />
    {/if}
    <details>
      <summary>Recording status</summary>
      <div class="actions">
        <button type="button" aria-pressed={dailyState === 'unknown'} onclick={() => setState('unknown')}>Unknown</button>
        <button type="button" aria-pressed={dailyState === 'missing'} onclick={() => setState('missing')}>Not recorded</button>
      </div>
    </details>
    {#if observation?.note}<p class="log-detail">{observation.note}</p>{/if}
    {#if allowsEvents(tracker)}
      <button type="button" onclick={() => { editor = editor === 'new' ? undefined : 'new'; }}>Add event</button>
      {#if editor === 'new'}<ObservationEditor {tracker} eventMode save={saveEvent} cancel={() => { editor = undefined; }} />{/if}
    {/if}
  {/if}
  {#if !plantBatch && presence}
  <p class="sheet-label">Daily check-in</p>
  <div class="actions">
    <button class="quick-yes" type="button" aria-label={'Yes: ' + tracker.name}
      aria-pressed={dailyState === 'positive'} onclick={() => setState('positive')}>Yes</button>
    {#each ['negative', 'unknown', 'missing'] as next}
      <button type="button" aria-pressed={dailyState === next} onclick={() => setState(next as typeof dailyState)}>
        {observationLabels[next as typeof dailyState]}
      </button>
    {/each}
  </div>
  <div class="actions sheet-tools">
    <button type="button" aria-expanded={editor === 'daily'} onclick={() => { editor = editor === 'daily' ? undefined : 'daily'; }}>Edit details</button>
    {#if allowsEvents(tracker)}
      <button type="button" aria-expanded={editor === 'new'}
        onclick={() => { editor = editor === 'new' ? undefined : 'new'; }}>{isFoodTracker(tracker) ? 'Add food event' : tracker.groupId === 'medication' || tracker.id.startsWith('medication:') ? 'Add intake' : 'Add event'}</button>
    {/if}
  </div>

  {#if observation && (detail(observation) || (observation.note && observation.note !== detail(observation)))}
    <p class="log-detail">{[detail(observation), observation.note === detail(observation) ? undefined : observation.note].filter(Boolean).join(' · ')}</p>
  {/if}
  {#if positiveEvents && observation && observation.state !== 'positive'}
    <p class="log-detail">The daily state and recorded events differ. Edit the daily state or the events below.</p>
  {/if}
  {#if linkedEvents.length}
    <p class="log-detail">Also recorded under {linkedEvents.map((event) =>
      event.food?.name || sourceNames.get(event.trackerId) || event.trackerId).join(', ')}.</p>
  {/if}
  {#if assessment}
    <p class="log-detail">{assessment.definition}</p>
    {#if assessment.status === 'contradicted'}
      <p class="log-detail"><strong>{assessment.claim === 'positive' ? 'Confirmation conflicts with logged consumption' : 'Logged consumption rules this out'}</strong>
        · {assessment.sources.map((id) => sourceNames.get(id) ?? id).join(', ')}.</p>
    {:else if assessment.status === 'uncertain'}
      <p class="log-detail"><strong>Unconfirmed</strong> · ingredient information is incomplete.</p>
    {:else if assessment.status === 'confirmed'}
      <p class="log-detail"><strong>Confirmed by you</strong></p>
    {/if}
  {/if}

  {#if editor === 'daily'}
    <ObservationEditor {tracker} {observation} save={saveObservation} cancel={() => { editor = undefined; }} />
  {:else if editor === 'new'}
    <ObservationEditor {tracker} eventMode save={saveEvent} cancel={() => { editor = undefined; }} />
  {/if}

  {/if}
  {#if events.length}
    <ul class="plain-list events" aria-label={plantBatch ? 'Saved plant entries' : undefined}>
      {#each events as event, index (event.id)}
        <li>
          <strong>{event.medicationName || event.food?.name || 'Event ' + (index + 1)}</strong>
          <span>{[event.localTime, detail(event), event.meal?.occasion === 'main' ? 'Main meal' : event.meal?.occasion === 'snack' ? 'Snack' : undefined,
            event.meal?.ingredients ? 'Ingredients: ' + ingredientOptions[event.meal.ingredients] : undefined, event.note].filter(Boolean).join(' · ')}</span>
          <div class="actions">
            <button type="button" aria-label={'Edit event ' + (index + 1)} onclick={() => { editor = event.id; }}>Edit</button>
            <button type="button" aria-label={'Remove event ' + (index + 1)} onclick={() => {
              if (editor === event.id) editor = undefined;
              void mutate(() => changeEvent(event.id), 'Event removed.');
            }}>Remove</button>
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
  {#if undo}<button type="button" class="text-button" onclick={undoLast}>Undo</button>{/if}
</Sheet>
{/if}
