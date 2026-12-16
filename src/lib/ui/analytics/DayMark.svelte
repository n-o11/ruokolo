<script lang="ts">
  import { resolve } from '$app/paths';
  import { journalFragment } from '$lib/domain/journal-navigation';
  import { displayNumber, type trackerDay } from '$lib/domain/analytics';
  import type { LocalDate } from '$lib/domain/local-date';
  import { formatDate } from '$lib/domain/periods';
  import { observationLabels, type TrackerDefinition } from '$lib/domain/trackers';

  let { date, tracker, cell, numbered = false, current = false, rowUnit }: { date: LocalDate; tracker: TrackerDefinition; cell: ReturnType<typeof trackerDay>; numbered?: boolean; current?: boolean; rowUnit?: string } = $props();
  const glyph = { positive: '●', negative: '−', unknown: '?', missing: '·', future: '◌' };
  let level = $derived(cell.value?.measure === 'rating' || cell.value?.measure === 'severity' ? cell.value.amount : undefined);
  let showLabel = $derived(cell.incomplete || level !== undefined || tracker.kind === 'notes' || tracker.kind === 'unique-items');
  let label = $derived(cell.state === 'future' ? 'Future date' : cell.label ??
    (tracker.kind !== 'presence' && cell.state === 'positive' ? 'Recorded' : observationLabels[cell.state]));
  let water = $derived(cell.waterEnough === undefined ? '' : cell.waterEnough ? 'Yes' : 'No');
  let value = $derived(cell.value
    ? displayNumber(cell.value.amount) : cell.eventCount ? String(cell.eventCount) + 'e' : water || glyph[cell.state]);
  let description = $derived([
    tracker.name, formatDate(date), water && cell.state === 'missing' ? 'Amount not recorded' : label, water ? 'Enough water? ' + water : '',
    cell.conflicting ? 'Conflicting entries; excluded from Patterns' : '',
    cell.value && !cell.label ? displayNumber(cell.value.amount) + ' ' + cell.value.unit : '',
    cell.eventCount ? cell.eventCount + ' events' : '',
    cell.assessment?.status === 'contradicted' ? 'Conflicting consumption recorded' :
      cell.assessment?.status === 'uncertain' ? 'Ingredient information incomplete' : ''
  ].filter(Boolean).join(' · '));
</script>

{#if cell.state === 'future'}
  <span class="day-mark" data-state="future" aria-label={description} title={description}>{numbered ? Number(date.slice(-2)) : glyph.future}</span>
{:else}
  <a class="day-mark" class:symptom={tracker.groupId === 'symptoms' || tracker.id.startsWith('symptoms:')}
    aria-current={current ? 'date' : undefined} class:numeric={Boolean(cell.value)} data-state={cell.state} data-level={level} style:--tracker-colour={tracker.color}
    href={resolve('/') + journalFragment(date, tracker.id)}
    aria-label={description} title={description}>
    {#if numbered}{Number(date.slice(-2))}<small aria-hidden="true">{cell.conflicting ? '±' : cell.value ? value + ' ' + cell.value.unit : water || glyph[cell.state]}</small>
    {:else if cell.conflicting}<span>±</span>
    {:else if showLabel && cell.label}<span>{cell.label}</span>
    {:else if cell.value}<span class="mark-number">{value}</span>{#if cell.value.unit !== rowUnit}<small>{cell.value.unit}</small>{/if}{:else}{value}{/if}
  </a>
{/if}
