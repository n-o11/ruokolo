<script lang="ts">
  import { locale, translate as t } from '$lib/i18n';
  import { displayName } from '$lib/presentation';
  import { patternInput, type Criterion } from '$lib/domain/patterns';
  import { patternUnits } from '$lib/domain/pattern-presentation';
  import { measurementUnit, ratingLabels } from '$lib/domain/tracker-input';
  import type { TrackerDefinition } from '$lib/domain/trackers';

  let { tracker, side, historicalUnits, criterion = $bindable() }: {
    tracker: TrackerDefinition; side: 'first' | 'outcome'; historicalUnits: string[]; criterion: Criterion;
  } = $props();
  let label = $derived(side === 'first' ? t("Compare", $locale) : t("With", $locale));
  let units = $derived(criterion.kind === 'threshold' ? patternUnits(tracker, criterion.unit, historicalUnits) : []);
  let levelPrompt = $derived(tracker.id === 'lifestyle:mood' ? t("Which moods?", $locale) :
    tracker.id === 'lifestyle:stress-level' ? t("Which stress levels?", $locale) :
    tracker.id === 'lifestyle:energy-level' ? t("Which energy levels?", $locale) :
    tracker.id === 'lifestyle:sleep-quality' ? t("Which sleep ratings?", $locale) : t("Which ratings for ", $locale) + displayName(tracker, $locale) + '?');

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
    {patternInput(tracker) === 'levels' ? t("Choose ratings for ", $locale) : t("Set a cutoff for ", $locale)}{displayName(tracker, $locale)}
  </label>
{/if}
{#if criterion.kind === 'levels'}
  <fieldset class="pattern-levels">
    <legend>{t(levelPrompt, $locale)}</legend>
    <div class="actions">
      {#each ratingLabels(tracker) as text, index}
        <button type="button" aria-pressed={criterion.levels.includes(index + 1)} onclick={() => toggle(index + 1)}>{tracker.id === 'menstruation:period-bleeding' && text === 'Light' && $locale === 'de' ? 'Leicht' : tracker.id.includes(':') ? t(text, $locale) : text}</button>
      {/each}
    </div>
  </fieldset>
{:else if criterion.kind === 'threshold'}
  <div class="pattern-condition" role="group" aria-label={displayName(tracker, $locale) + t(" condition", $locale)}>
    <strong>{displayName(tracker, $locale)}</strong>
    <select aria-label={label + t(" condition", $locale)} bind:value={criterion.operator}>
      <option value="below">{t("below", $locale)}</option><option value="atLeast">{t("at least", $locale)}</option>
    </select>
    <input aria-label={label + t(" value", $locale)} type="number" min={['°c','°f'].includes(criterion.unit.toLowerCase()) ? undefined : 0} step="any" bind:value={criterion.value} />
    {#if units.length > 1}
      <select aria-label={label + t(" unit", $locale)} bind:value={criterion.unit}>
        {#each units as unit (unit)}<option value={unit}>{unit}</option>{/each}
      </select>
    {:else if units.length}
      <span>{units[0]}</span>
    {:else}
      <span class="journal-key">{t("Add a value with a unit to", $locale)} {displayName(tracker, $locale)} {t("first.", $locale)}</span>
    {/if}
  </div>
{/if}

