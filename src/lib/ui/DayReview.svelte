<script lang="ts">
 import { ordinaryTrackers, groupedParent } from "$lib/domain/grouped-input";
 import GroupedSummary from "./GroupedSummary.svelte";
  import { locale, translate as t } from '$lib/i18n';
  import { displayName } from '$lib/presentation';
  import { liveQuery } from 'dexie';
  import { resolve } from '$app/paths';
  import { bundledPlants } from '$lib/domain/plants';
  import { db } from '$lib/data/database';
  import { journalFragment } from '$lib/domain/journal-navigation';
  import { formatDate } from '$lib/domain/periods';
  import { shiftLocalDate, type LocalDate } from '$lib/domain/local-date';
  import { recordedLabel } from '$lib/domain/tracker-input';
  import { observationLabels, type TrackerDefinition } from '$lib/domain/trackers';
  import type { DaySnapshot } from '$lib/domain/daily';
  import { foodFacts, ingredientOptions } from '$lib/domain/daily';
  import Sheet from './Sheet.svelte';
  import { daySwipe } from './day-swipe';
  let { date = $bindable(), today, trackers, trackerId, close }: { date: LocalDate; today: LocalDate; trackers: TrackerDefinition[]; trackerId?: string; close: () => void } = $props();
  let snapshot = $state<{ date: LocalDate; day: DaySnapshot }>();
  let error = $state('');
  let plants = $state(bundledPlants);
  $effect(() => { const sub = liveQuery(() => db.plants.toArray()).subscribe(custom => { plants = [...bundledPlants, ...custom]; }); return () => sub.unsubscribe(); });
  let day = $derived(snapshot?.date === date ? snapshot.day : undefined);
  $effect(() => {
    const selected = date;
    const sub = liveQuery(() => db.readDay(selected)).subscribe({ next: day => { snapshot = { date: selected, day }; error = ''; }, error: () => { error = 'This day could not be loaded.'; } });
    return () => sub.unsubscribe();
  });
  const sectionFor=(group:string)=>['symptoms','mental','menstruation'].includes(group)?'Wellbeing':group==='abstinence'?'Abstinence':'Lifestyle';
  function step(delta: number) { if ((delta < 0 && date === '0001-01-01') || (delta > 0 && date >= today)) return; date = shiftLocalDate(date, delta); }
</script>
<Sheet title={formatDate(date)} {close}>
  <div class="day-review" use:daySwipe={step}>
    <div class="actions"><button disabled={date === '0001-01-01'} onclick={() => step(-1)}>{t("Previous day", $locale)}</button><button disabled={date >= today} onclick={() => step(1)}>{t("Next day", $locale)}</button><a class="button" href={resolve('/') + journalFragment(date, trackerId)}>{t("Edit entry", $locale)}</a></div>
    {#if error}<p role="alert">{t(error, $locale)}</p>{:else if day}
      {#each ['Wellbeing', 'Lifestyle', 'Context', 'Abstinence'] as section}
        {@const rows=ordinaryTrackers(trackers).filter(tracker=>sectionFor(tracker.groupId)===section && [...day.observations,...day.events].some(r=>r.trackerId===tracker.id || groupedParent(r.trackerId)===tracker.id))}
        {#if rows.length}<h3>{t(section, $locale)}</h3>
        <ul class="plain-list">
        {#each rows as tracker}
          {#each day.observations.filter(r => r.trackerId === tracker.id) as row}<li><strong>{displayName(tracker, $locale)}</strong> {(tracker.kind === 'notes' || tracker.kind === 'unique-items' ? recordedLabel(tracker, row) : t(recordedLabel(tracker, row) || '', $locale)) || t(row.state==='positive'&&row.noteOnly?'Not recorded':observationLabels[row.state], $locale)}{#if row.note}<p>{row.note}</p>{/if}</li>{/each}
          {#each day.events.filter(r => r.trackerId === tracker.id) as row}
            <li><strong>{displayName(tracker, $locale)}</strong> {row.localTime || ''} {row.food?.name || row.medicationName || ''} {(tracker.kind === 'notes' || tracker.kind === 'unique-items' ? recordedLabel(tracker, row) : t(recordedLabel(tracker, row) || '', $locale)) || t(observationLabels[row.state], $locale)}
              {#if row.food?.categoryIds?.length}<p>{row.food.categoryIds.map(id => displayName(trackers.find(t => t.id === id), $locale) ?? id).join(', ')}</p>{/if}
              {#if row.food?.facts?.length}<p>{row.food.facts.map(fact => t(foodFacts[fact], $locale)).join(', ')}</p>{/if}
              {#if row.meal?.ingredients}<p>{t('Ingredients:', $locale)} {t(ingredientOptions[row.meal.ingredients], $locale)}</p>{/if}
              {#if row.meal?.occasion}<p>{t(row.meal.occasion === 'main' ? 'Main meal' : 'Snack', $locale)}</p>{/if}
              {#if row.plantIds?.length}<p>{row.plantIds.map(id => displayName(plants.find(p => p.id === id), $locale) ?? id).join(', ')}</p>{/if}
              {#if row.note}<p>{row.note}</p>{/if}
            </li>
          {/each}
          <GroupedSummary parent={tracker.id} {trackers} days={[day]} />
        {/each}
        </ul>{/if}
      {/each}
      {#if day.details?.waterEnough !== undefined}<p>{t("Earlier check-in without a defined target:", $locale)} {day.details.waterEnough ? t("Yes", $locale) : t("No", $locale)}</p>{/if}
      {#if day.details?.note}<h3>{t("Day note", $locale)}</h3><p class="preserve-lines">{day.details.note}</p>{/if}

      {#if !day.observations.length && !day.events.length && !day.details?.note}<p>{t("No observations", $locale)}</p>{/if}
    {:else}<p>{t("Loading\u2026", $locale)}</p>{/if}
  </div>
</Sheet>
