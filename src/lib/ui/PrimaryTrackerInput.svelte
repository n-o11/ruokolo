<script lang="ts">
 import { get } from 'svelte/store';
 import { unitSystem } from '$lib/i18n';
 import { convertUnit, preferredUnit } from '$lib/domain/units';
  import { locale, translate as t } from '$lib/i18n';
  import { displayName } from '$lib/presentation';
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
  let form = $state<HTMLFormElement>();

  function initialize(value = stored) {
    note = observation?.note ?? '';
    const defaultUnit = water ? tracker.displayUnit || preferredUnit('L',get(unitSystem)) : measurementUnit(tracker);
    const previousUnit = value?.unit.toLowerCase();
    const hours = previousUnit && ['min', 'minutes'].includes(previousUnit) ? (value?.amount ?? 0) / 60 : value?.amount;
    unit = fasting || sleep || water ? defaultUnit : value?.unit ?? defaultUnit;
    amount = water && value ? convertUnit(value.amount,value.unit,defaultUnit) : fasting ? hours : value?.amount;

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
      if (await save({ state: 'positive', value, note: note.trim() || undefined })) {
        form?.dispatchEvent(new CustomEvent('ruokolo:saved', { bubbles: true }));
      }
    } finally {
      saving = false;
    }
  }

  function recordNumber(next: number, nextUnit = unit) {
    if(nextUnit === 'steps' && !Number.isInteger(next))return;
    const measure = tracker.kind;
    if (!Number.isFinite(next) || (next < 0 && !['°c','°f'].includes(nextUnit.toLowerCase())) || !nextUnit.trim() || measure === 'presence' || measure === 'notes' || measure === 'unique-items') return;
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
  <div class="actions tracker-ratings" role="group" aria-label={displayName(tracker, $locale) + t(" scale", $locale)}>
    {#each ratingLabels(tracker) as label, index}
      {@const Face = faces[index]}
      <button type="button" disabled={saving} aria-pressed={stored?.amount === index + 1}
        onclick={() => recordNumber(index + 1, 'score')}>
        {#if tracker.id === 'lifestyle:mood'}<Face size={23} strokeWidth={index === 0 ? 2 : 1.5} aria-hidden="true" />{/if}
        {tracker.id==='menstruation:period-bleeding' && label==='Light' ? ($locale==='de'?'Leicht':'Light') : tracker.id.includes(':') ? t(label,$locale):label}
      </button>
    {/each}
  </div>
{:else}
  {#if water}
    <div class="actions" role="group" aria-label={t("Add water", $locale)}>
      {#each [[0.25, '250 ml'], [0.5, '500 ml'], [1, '1 L']] as [litres, label]}
        <button type="button" disabled={saving || Boolean(stored && convertUnit(stored.amount, stored.unit, 'L') === undefined)}
          onclick={() => increment(Number(litres))}>+{label}</button>
      {/each}
    </div>
    {#if stored && convertUnit(stored.amount, stored.unit, 'L') === undefined}
      <p class="log-detail">{t("Enter the total in litres to use quick additions on this day.", $locale)}</p>
    {/if}
  {:else if fasting}
    <div class="actions" role="group" aria-label={t("Fasting presets", $locale)}>
      {#each [12, 14, 16, 18] as hours}
        <button type="button" disabled={saving} onclick={() => recordNumber(hours, 'h')}>{hours} h</button>
      {/each}
    </div>
  {/if}
  <form bind:this={form} class="editor" onsubmit={submit}>
    <div class="field-grid">
      {#if tracker.kind === 'notes'}
        <label>{t("Text", $locale)} <textarea maxlength="2000" rows="3" bind:value={content} required></textarea></label>
      {:else if tracker.kind === 'unique-items'}
        <label>{t("Items (comma separated)", $locale)} <input maxlength="500" bind:value={content} required /></label>
      {:else if sleep}
        <label>{t("Hours", $locale)} <input type="number" min="0" step="1" bind:value={amount} /></label>
        <label>{t("Minutes", $locale)} <input type="number" min="0" max="59" step="1" bind:value={minutes} /></label>
      {:else}
        <label>{water ? t("Total ", $locale) + '(' + unit + ')' : fasting ? t("Hours", $locale) : tracker.kind === 'count' ? t(unit === 'steps' ? 'Steps' : 'Frequency', $locale) : t("Value", $locale)}
          <input type="number" min={['°c','°f'].includes(unit.toLowerCase()) ? undefined : 0} step={tracker.kind === 'count' || unit === 'steps' ? '1' : 'any'} bind:value={amount} required />
        </label>
        {#if water}
          <label>{t('Unit', $locale)}<select aria-label={t("Unit", $locale)} value={unit} onchange={event => {
            const nextUnit = event.currentTarget.value;
            if (amount !== undefined) amount = convertUnit(amount, unit, nextUnit);
            unit = nextUnit;
          }}><option value="L">L</option><option value="ml">ml</option><option value="US fl oz">US fl oz</option></select></label>
        {:else if !fasting && tracker.kind !== 'count'}
          <label>{t("Unit", $locale)} <input maxlength="24" bind:value={unit} required /></label>
        {/if}
      {/if}
    </div>
    {#if !tracker.id.includes(':') && tracker.kind !== 'notes'}
      <label>{t("Note", $locale)} <textarea rows="2" maxlength="2000" bind:value={note}></textarea></label>
    {/if}
    <div class="actions"><button type="submit" class="primary" disabled={saving}>{t(water ? "Save total" : "Save value", $locale)}</button></div>
  </form>
{/if}
