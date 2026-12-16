<script lang="ts">
  import { patternInput, type Criterion } from '$lib/domain/patterns';
  import { patternUnits } from '$lib/domain/pattern-presentation';
  import { measurementUnit, ratingLabels } from '$lib/domain/tracker-input';
  import type { TrackerDefinition } from '$lib/domain/trackers';

  let { tracker, side, historicalUnits, criterion = $bindable() }: {
    tracker: TrackerDefinition; side: 'first' | 'outcome'; historicalUnits: string[]; criterion: Criterion;
  } = $props();
  let label = $derived(side === 'first' ? 'Compare' : 'With');
  let units = $derived(criterion.kind === 'threshold' ? patternUnits(tracker, criterion.unit, historicalUnits) : []);
  let levelPrompt = $derived(tracker.id === 'lifestyle:mood' ? 'Which moods?' :
    tracker.id === 'lifestyle:stress-level' ? 'Which stress levels?' :
    tracker.id === 'lifestyle:energy-level' ? 'Which energy levels?' :
    tracker.id === 'lifestyle:sleep-quality' ? 'Which sleep ratings?' : 'Which ratings for ' + tracker.name + '?');

  function toggle(level: number) {
    if (criterion.kind !== 'levels') return;
    const levels = criterion.levels;
    criterion = { kind: 'levels', levels: levels.includes(level) ? levels.filter((entry) => entry !== level) :
      [...levels, level].sort((a, b) => a - b) };
  }
</script>

{#if patternInput(tracker) !== 'presence'}
  <label class="inline-field">
    <input type="checkbox" checked={criterion.kind !== 'auto'} onchange={event => {
      criterion = !event.currentTarget.checked ? { kind: 'auto' } : patternInput(tracker) === 'levels'
        ? { kind: 'levels', levels: [] }
        : { kind: 'threshold', operator: 'atLeast', value: NaN, unit: measurementUnit(tracker) || historicalUnits[0] || '' };
    }} />
    {patternInput(tracker) === 'levels' ? 'Choose ratings for ' : 'Set a cutoff for '}{tracker.name}
  </label>
{/if}
{#if criterion.kind === 'levels'}
  <fieldset class="pattern-levels">
    <legend>{levelPrompt}</legend>
    <div class="actions">
      {#each ratingLabels(tracker) as text, index}
        <button type="button" aria-pressed={criterion.levels.includes(index + 1)} onclick={() => toggle(index + 1)}>{text}</button>
      {/each}
    </div>
  </fieldset>
{:else if criterion.kind === 'threshold'}
  <div class="pattern-condition" role="group" aria-label={tracker.name + ' condition'}>
    <strong>{tracker.name}</strong>
    <select aria-label={label + ' condition'} bind:value={criterion.operator}>
      <option value="below">below</option><option value="atLeast">at least</option>
    </select>
    <input aria-label={label + ' value'} type="number" min="0" step="any" bind:value={criterion.value} />
    {#if units.length > 1}
      <select aria-label={label + ' unit'} bind:value={criterion.unit}>
        {#each units as unit (unit)}<option value={unit}>{unit}</option>{/each}
      </select>
    {:else if units.length}
      <span>{units[0]}</span>
    {:else}
      <span class="journal-key">Add a value with a unit to {tracker.name} first.</span>
    {/if}
  </div>
{/if}

