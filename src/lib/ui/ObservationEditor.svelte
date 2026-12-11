<script lang="ts">
  import { untrack } from 'svelte';
  import { foodFacts, ingredientOptions, isFoodTracker, isMealOrigin } from '$lib/domain/daily';
  import { defaultTrackers } from '$lib/domain/catalogue';
  import type { LogEntry, Observation, ObservationValue, TrackerDefinition } from '$lib/domain/trackers';
  import { acceptsPresence, ratingLabels } from '$lib/domain/tracker-input';
  import PlantPicker from './PlantPicker.svelte';

  type Measure = NonNullable<Extract<ObservationValue, { kind: 'number' }>['measure']>;
  const measures: Record<Measure, string> = {
    count: 'Frequency', quantity: 'Quantity', duration: 'Duration', severity: 'Severity', rating: 'Rating'
  };
  const measureUnits: Record<Measure, string> = {
    count: 'count', quantity: '', duration: 'min', severity: 'score', rating: 'score'
  };
  const categories = defaultTrackers.filter(({ groupId }) => groupId === 'food');

  let { tracker, observation, event, eventMode = false, save, cancel }: {
    tracker: TrackerDefinition;
    observation?: Observation;
    event?: LogEntry;
    eventMode?: boolean;
    save: (observation: Observation, details: Pick<LogEntry, 'food' | 'meal' | 'localTime' | 'plantIds' | 'medicationName'>) => Promise<boolean>;
    cancel: () => void;
  } = $props();

  let note = $state('');
  let measure = $state<Measure | ''>('');
  let amount = $state<number | undefined>();
  let unit = $state('');
  let items = $state('');
  let foodName = $state('');
  let medicationName = $state('');
  let medication = $derived(tracker.groupId === 'medication' || tracker.id.startsWith('medication:'));
  let symptom = $derived(tracker.groupId === 'symptoms' || tracker.id.startsWith('symptoms:') || tracker.id.startsWith('menstruation:'));
  let plantIds = $state<string[]>([]);
  let categoryIds = $state<string[]>([]);
  let facts = $state<(keyof typeof foodFacts)[]>([]);
  let ingredients = $state<keyof typeof ingredientOptions | ''>('');
  let occasion = $state<'main' | 'snack' | ''>('');
  let time = $state('');
  let saving = $state(false);
  let error = $state('');
  let source = $derived(event ?? observation);
  let food = $derived(eventMode && isFoodTracker(tracker));
  let meal = $derived(eventMode && isMealOrigin(tracker.id));

  untrack(() => {
    const value = source?.state === 'positive' ? source.value : undefined;
    const configured = tracker.kind in measures ? tracker.kind as Measure : '';
    note = source?.note ?? (value?.kind === 'text' ? value.text : '');
    measure = value?.kind === 'number' && acceptsPresence(tracker) ? (value.measure ?? configured) || 'quantity' :
      configured || (symptom ? 'severity' : medication || isFoodTracker(tracker) ? 'quantity' : tracker.id.startsWith('lifestyle:') ? 'duration' : !tracker.id.includes(':') && tracker.unit ? 'quantity' : '');
    const compatible = value?.kind === 'number' && (acceptsPresence(tracker) || !value.measure || value.measure === configured);
    const score = measure === 'rating' || measure === 'severity';
    amount = compatible && (!score || value.unit === 'score') ? value.amount : undefined;
    unit = score ? 'score' : compatible ? value.unit : tracker.unit ?? (measure ? measureUnits[measure] : '');
    items = value?.kind === 'items' ? value.itemIds.join(', ') : '';
    foodName = event?.food?.name ?? '';
    medicationName = event?.medicationName ?? '';
    plantIds = [...(event?.plantIds ?? [])];
    categoryIds = event?.food?.categoryIds ?? [];
    facts = event?.food?.facts ?? [];
    ingredients = event?.meal?.ingredients ?? '';
    occasion = event?.meal?.occasion ?? '';
    time = event?.localTime ?? '';
  });

  async function submit(eventObject: SubmitEvent) {
    eventObject.preventDefault();
    if (saving) return;
    if (!acceptsPresence(tracker) && (amount === undefined ||
      ((tracker.kind === 'rating' || tracker.kind === 'severity') && !ratingLabels(tracker)[amount - 1]))) {
      error = 'Enter a value.';
      return;
    }
    if (amount !== undefined && measure && !unit.trim()) {
      error = 'Enter a unit for this value.';
      return;
    }

    let value: ObservationValue | undefined;
    if (amount !== undefined && measure) {
      value = { kind: 'number', amount, measure, unit: unit.trim() };
    } else if (items.trim()) {
      value = { kind: 'items', itemIds: [...new Set(items.split(',').map((item) => item.trim()).filter(Boolean))] };
    } else if (tracker.kind === 'notes' && note.trim()) {
      value = { kind: 'text', text: note.trim() };
    }

    const state = acceptsPresence(tracker) ? source?.state ?? 'positive' : 'positive';
    const comment = note.trim() || undefined;
    const observationValue: Observation = state === 'positive'
      ? { state, value, note: comment } : { state, note: comment };

    saving = true;
    try {
      await save(observationValue, {
        localTime: time || undefined,
        medicationName: medicationName.trim() || undefined,
        food: food || meal ? { name: foodName.trim() || undefined, categoryIds: [...categoryIds], facts: [...facts] } : $state.snapshot(event?.food),
        plantIds: plantIds.length ? [...plantIds] : undefined,
        meal: meal ? { ingredients: ingredients || undefined, occasion: occasion || undefined } : $state.snapshot(event?.meal)
      });
    } finally {
      saving = false;
    }
  }
</script>

<form class="editor" onsubmit={submit}>
  <h4>{medication ? (event ? 'Edit intake' : eventMode ? 'Add intake' : 'Intake details') : symptom ? 'Symptom details' : food ? 'Food details' : meal ? 'Meal details' : eventMode ? (event ? 'Edit entry' : 'Add entry') : tracker.name + ' details'}</h4>
  <div class="field-grid">
    {#if food || meal}
      <label>{food ? 'Food or ingredient' : 'Meal or ingredient name'} <input maxlength="120" bind:value={foodName} /></label>
      <details>
        <summary>Additional food categories</summary>
        {#each categories.filter(({ id }) => id !== tracker.id) as category (category.id)}
          <label class="inline-field"><input type="checkbox" value={category.id} bind:group={categoryIds} /> {category.name}</label>
        {/each}
      </details>
      <details>
        <summary>Known ingredients</summary>
        {#each Object.entries(foodFacts) as [key, label] (key)}
          <label class="inline-field"><input type="checkbox" value={key} bind:group={facts} /> {label}</label>
        {/each}
      </details>
    {/if}
    {#if meal}
      <label>Ingredient knowledge
        <select bind:value={ingredients}>
          <option value="">Not recorded</option>
          {#each Object.entries(ingredientOptions) as [key, label] (key)}
            <option value={key}>{label}</option>
          {/each}
        </select>
      </label>
      <label>Meal or snack
        <select bind:value={occasion}>
          <option value="">Not recorded</option>
          <option value="main">Main meal</option>
          <option value="snack">Snack</option>
        </select>
      </label>
    {/if}
    {#if food || meal}<PlantPicker bind:selected={plantIds} name={foodName} />{/if}
    {#if eventMode && medication}
      <label>Medication or supplement name (optional) <input maxlength="120" bind:value={medicationName} /></label>
    {/if}
    {#if eventMode}
      <label>Local time <input type="time" bind:value={time} /></label>
    {/if}
    {#if !acceptsPresence(tracker) || source?.state === undefined || source.state === 'positive'}
      {#if tracker.kind === 'unique-items'}
        <label>Items (comma separated) <input maxlength="500" bind:value={items} /></label>
      {:else if tracker.kind !== 'notes'}
        {#if measure === 'rating' || measure === 'severity'}
          {@const levels = ratingLabels(measure === 'rating' ? tracker : { ...tracker, kind: 'severity' })}
          <label>{measure === 'rating' ? 'Rating' : tracker.id.startsWith('menstruation:') ? 'Flow intensity' : 'Severity'}
            <select bind:value={amount}>
              <option value={undefined}>Not recorded</option>
              {#each levels as label, index}
                <option value={index + 1}>{label}</option>
              {/each}
              {#if acceptsPresence(tracker) && amount !== undefined && !levels[amount - 1]}
                <option value={amount}>Earlier value ({amount})</option>
              {/if}
            </select>
          </label>
        {:else if measure}
          {#if ['lifestyle:walking', 'lifestyle:cycling', 'lifestyle:swimming'].includes(tracker.id)}
            <label>Measure
              <select bind:value={measure} onchange={() => { amount = undefined; unit = measure === 'quantity' ? 'km' : 'min'; }}>
                <option value="duration">Duration</option>
                <option value="quantity">Distance</option>
              </select>
            </label>
          {/if}
          <label>{medication ? 'Dose (optional)' : measure === 'quantity' && tracker.id.startsWith('lifestyle:') ? 'Distance' : measures[measure]}
            <input type="number" min="0" step={measure === 'count' ? '1' : 'any'} bind:value={amount} required={!acceptsPresence(tracker)} />
          </label>
          {#if tracker.kind === 'presence' || tracker.kind !== 'count'}
            <label>Unit <input maxlength="24" bind:value={unit} /></label>
          {/if}
        {/if}
      {/if}
    {/if}
    <label>Note <textarea rows="2" maxlength="2000" bind:value={note}></textarea></label>
  </div>
  {#if error}<p role="alert">{error}</p>{/if}
  <div class="actions">
    <button type="submit" class="primary" disabled={saving}>{eventMode ? 'Save event' : 'Save observation'}</button>
    <button type="button" onclick={cancel}>Cancel</button>
  </div>
</form>
