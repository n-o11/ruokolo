<script lang="ts">
  import { untrack } from 'svelte';
  import Frown from 'lucide-svelte/icons/frown';
  import Meh from 'lucide-svelte/icons/meh';
  import Smile from 'lucide-svelte/icons/smile';
  import Laugh from 'lucide-svelte/icons/laugh';
  import { measurementUnit, numericInput, ratingLabels } from '$lib/domain/tracker-input';
  import type { Observation, TrackerDefinition } from '$lib/domain/trackers';

  let { tracker, observation, save, addWater }: {
    tracker: TrackerDefinition;
    observation?: Observation;
    save: (value: Observation) => Promise<boolean>;
    addWater: (litres: number) => Promise<boolean>;
  } = $props();

  const faces = [Frown, Frown, Meh, Smile, Laugh];
  let score = $derived(tracker.kind === 'rating' || tracker.kind === 'severity');
  let sleep = $derived(tracker.id === 'lifestyle:sleep-duration');
  let water = $derived(tracker.id === 'lifestyle:water-intake');
  let fasting = $derived(tracker.id === 'lifestyle:fasting');
  let stored = $derived(numericInput(tracker, observation));
  let amount = $state<number | undefined>();
  let minutes = $state<number | undefined>();
  let unit = $state('');
  let content = $state('');
  let note = $state('');
  let saving = $state(false);

  function initialize(value = stored) {
    note = observation?.note ?? '';
    const defaultUnit = measurementUnit(tracker);
    const previousUnit = value?.unit.toLowerCase();
    const hours = previousUnit && ['min', 'minutes'].includes(previousUnit) ? (value?.amount ?? 0) / 60 : value?.amount;
    unit = fasting || sleep || water ? defaultUnit : value?.unit ?? defaultUnit;
    amount = water && previousUnit === 'ml' ? (value?.amount ?? 0) / 1000 : fasting ? hours : value?.amount;
    if (water && value && !['l', 'ml'].includes(previousUnit ?? '')) amount = undefined;
    if ((fasting || sleep) && value && !['min', 'minutes', 'h', 'hr', 'hours'].includes(previousUnit ?? '')) amount = undefined;
    if (sleep && amount !== undefined && hours !== undefined) {
      const total = Math.round(hours * 60);
      amount = Math.floor(total / 60);
      minutes = total % 60;
    }
    const valueField = observation?.state === 'positive' ? observation.value : undefined;
    content = valueField?.kind === 'text' ? valueField.text : valueField?.kind === 'items' ? valueField.itemIds.join(', ') : '';
  }
  untrack(() => initialize());

  async function record(value: NonNullable<Extract<Observation, { state: 'positive' }>['value']>) {
    if (saving) return;
    saving = true;
    try {
      await save({ state: 'positive', value, note: note.trim() || undefined });
    } finally {
      saving = false;
    }
  }

  function recordNumber(next: number, nextUnit = unit) {
    const measure = tracker.kind;
    if (!Number.isFinite(next) || next < 0 || !nextUnit.trim() || measure === 'presence' || measure === 'notes' || measure === 'unique-items') return;
    return record({ kind: 'number', amount: next, unit: nextUnit.trim(), measure });
  }

  async function increment(litres: number) {
    if (saving) return;
    saving = true;
    try {
      await addWater(litres);
    } finally {
      saving = false;
    }
  }

  $effect(() => {
    const value = stored;
    untrack(() => initialize(value));
  });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (tracker.kind === 'notes' && content.trim()) void record({ kind: 'text', text: content.trim() });
    else if (tracker.kind === 'unique-items' && content.trim()) {
      const itemIds = [...new Set(content.split(',').map((item) => item.trim()).filter(Boolean))];
      if (itemIds.length) void record({ kind: 'items', itemIds });
    } else if (sleep && (amount !== undefined || minutes !== undefined)) {
      void recordNumber((amount ?? 0) + (minutes ?? 0) / 60);
    } else if (amount !== undefined) void recordNumber(amount);
  }
</script>

{#if score}
  <div class="actions tracker-ratings" role="group" aria-label={tracker.name + ' scale'}>
    {#each ratingLabels(tracker) as label, index}
      {@const Face = faces[index]}
      <button type="button" disabled={saving} aria-pressed={stored?.amount === index + 1}
        onclick={() => recordNumber(index + 1, 'score')}>
        {#if tracker.id === 'lifestyle:mood'}<Face size={23} strokeWidth={index === 0 ? 2 : 1.5} aria-hidden="true" />{/if}
        {label}
      </button>
    {/each}
  </div>
{:else}
  {#if water}
    <div class="actions" role="group" aria-label="Add water">
      {#each [[0.25, '250 ml'], [0.5, '500 ml'], [1, '1 L']] as [litres, label]}
        <button type="button" disabled={saving || Boolean(stored && !['ml', 'l'].includes(stored.unit.toLowerCase()))}
          onclick={() => increment(Number(litres))}>+{label}</button>
      {/each}
    </div>
    {#if stored && !['ml', 'l'].includes(stored.unit.toLowerCase())}
      <p class="log-detail">Enter the total in litres to use quick additions on this day.</p>
    {/if}
  {:else if fasting}
    <div class="actions" role="group" aria-label="Fasting presets">
      {#each [12, 14, 16, 18] as hours}
        <button type="button" disabled={saving} onclick={() => recordNumber(hours, 'h')}>{hours} h</button>
      {/each}
    </div>
  {/if}
  <form class="editor" onsubmit={submit}>
    <div class="field-grid">
      {#if tracker.kind === 'notes'}
        <label>Text <textarea maxlength="2000" rows="3" bind:value={content} required></textarea></label>
      {:else if tracker.kind === 'unique-items'}
        <label>Items (comma separated) <input maxlength="500" bind:value={content} required /></label>
      {:else if sleep}
        <label>Hours <input type="number" min="0" step="1" bind:value={amount} /></label>
        <label>Minutes <input type="number" min="0" max="59" step="1" bind:value={minutes} /></label>
      {:else}
        <label>{water ? 'Total (L)' : fasting ? 'Hours' : tracker.kind === 'count' ? 'Frequency' : 'Value'}
          <input type="number" min="0" step={tracker.kind === 'count' ? '1' : 'any'} bind:value={amount} required />
        </label>
        {#if !water && !fasting && tracker.kind !== 'count'}
          <label>Unit <input maxlength="24" bind:value={unit} required /></label>
        {/if}
      {/if}
    </div>
    {#if !tracker.id.includes(':') && tracker.kind !== 'notes'}
      <label>Note <textarea rows="2" maxlength="2000" bind:value={note}></textarea></label>
    {/if}
    <div class="actions"><button type="submit" class="primary" disabled={saving}>Save {water ? 'total' : 'value'}</button></div>
  </form>
{/if}

