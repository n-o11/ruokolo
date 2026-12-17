<script lang="ts">
 import {calendarGlyph} from "$lib/domain/calendar-states";
 import { unitSystem } from "$lib/i18n";
 import { convertUnit, preferredUnit } from "$lib/domain/units";
  import { locale, translate as t } from '$lib/i18n';
  import { displayName } from '$lib/presentation';
  import { getContext } from 'svelte';
  const review = getContext<((date: LocalDate, trackerId?: string) => void) | undefined>('review-day');
  import { resolve } from '$app/paths';
  import { journalFragment } from '$lib/domain/journal-navigation';
  import { displayNumber, type trackerDay } from '$lib/domain/analytics';
  import type { LocalDate } from '$lib/domain/local-date';
  import { formatDate } from '$lib/domain/periods';
  import { observationLabels, type TrackerDefinition } from '$lib/domain/trackers';

  let { date, tracker, cell, numbered = false, current = false, rowUnit }: { date: LocalDate; tracker: TrackerDefinition; cell: ReturnType<typeof trackerDay>; numbered?: boolean; current?: boolean; rowUnit?: string } = $props();
  const glyph=calendarGlyph;
  let level = $derived(cell.value?.measure === 'rating' || cell.value?.measure === 'severity' ? cell.value.amount : undefined);
  let showLabel = $derived(cell.incomplete || level !== undefined || tracker.kind === 'notes' || tracker.kind === 'unique-items');
  let label = $derived(cell.state === 'future' ? t("Future date", $locale) : cell.label ??
    (tracker.kind !== 'presence' && cell.state === 'positive' ? t("Recorded", $locale) : observationLabels[cell.state]));
  let water = $derived(cell.waterEnough === undefined ? '' : cell.waterEnough ? t("Yes", $locale) : t("No", $locale));
  let shownUnit=$derived(cell.value ? tracker.displayUnit || preferredUnit(cell.value.unit,$unitSystem) : '');
  let value = $derived(cell.value
    ? displayNumber(convertUnit(cell.value.amount,cell.value.unit,shownUnit) ?? cell.value.amount) : cell.eventCount ? String(cell.eventCount) + 'e' : water || glyph[cell.state]);
  let description = $derived([
    displayName(tracker, $locale), formatDate(date), water && cell.state === 'missing' ? t("Amount not recorded", $locale) : tracker.kind === 'notes' || tracker.kind === 'unique-items' ? label : t(label, $locale), water ? t("Enough water? ", $locale) + t(water, $locale) : '',
    cell.conflicting ? t("Conflicting entries; excluded from Patterns", $locale) : '',
    cell.value && !cell.label ? displayNumber(convertUnit(cell.value.amount,cell.value.unit,shownUnit) ?? cell.value.amount) + ' ' + shownUnit : '',
    cell.eventCount ? cell.eventCount + t(" events", $locale) : '',
    cell.assessment?.status === 'contradicted' ? t("Conflicting consumption recorded", $locale) :
      cell.assessment?.status === 'uncertain' ? t("Ingredient information incomplete", $locale) : ''
  ].filter(Boolean).join(' · '));
</script>

{#if cell.state === 'future'}
  <span class="day-mark" data-state="future" aria-label={t(description, $locale)} title={t(description, $locale)}>{#if numbered}{Number(date.slice(-2))}<small aria-hidden="true">{glyph.future}</small>{:else}{glyph.future}{/if}</span>
{:else}
  <a class="day-mark" class:symptom={tracker.groupId === 'symptoms' || tracker.id.startsWith('symptoms:')}
    aria-current={current ? 'date' : undefined} class:numeric={Boolean(cell.value)} data-state={cell.state} data-level={level} style:--tracker-colour={tracker.color}
    href={resolve('/') + journalFragment(date, tracker.id)} onclick={(event) => { if (review) { event.preventDefault(); review(date, tracker.id); } }}
    aria-label={description} title={description}>
    {#if numbered}{Number(date.slice(-2))}<small aria-hidden="true">{cell.conflicting ? '±' : cell.value ? value + ' ' + shownUnit : water || glyph[cell.state]}</small>
    {:else if cell.conflicting}<span>±</span>
    {:else if showLabel && cell.label}<span>{tracker.kind === 'notes' || tracker.kind === 'unique-items' ? cell.label : t(cell.label, $locale)}</span>
    {:else if cell.value}<span class="mark-number">{value}</span>{#if shownUnit !== rowUnit}<small>{shownUnit}</small>{/if}{:else}{value}{/if}
  </a>
{/if}
