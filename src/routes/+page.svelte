<script lang="ts">
  import { formatDate } from '$lib/domain/periods';
  import { daySwipe } from '$lib/ui/day-swipe';
  import { Ellipsis, Leaf, Plus } from '$lib/ui/icons';
  import { onMount } from 'svelte';
  import { afterNavigate, replaceState } from '$app/navigation';
  import { journalFragment, readJournalFragment } from '$lib/domain/journal-navigation';
  import { liveQuery } from 'dexie';
  import { readDayChallenges, type DayChallenge } from '$lib/data/challenges';
  import { db } from '$lib/data/database';
  import { readConfiguration } from '$lib/data/configuration';
  import { plantLogTrackerId } from '$lib/domain/plants';
  import QuickPlantLog from '$lib/ui/QuickPlantLog.svelte';
  import { ReviewEntry, AvoidanceConflict, confirmRemainingFood, confirmNoSymptoms, type Undo } from '$lib/data/logging';
  import { assessAbstinence, isFoodTracker, journalGroupName, sortTrackers, type DaySnapshot, type TrackerGroup } from '$lib/domain/daily';
  import { trackerGroups } from '$lib/domain/catalogue';
  import { parseLocalDate, shiftLocalDate, toLocalDate, type LocalDate } from '$lib/domain/local-date';
  import type { TrackerDefinition } from '$lib/domain/trackers';
  import TrackerLog from '$lib/ui/TrackerLog.svelte';
  import DayNotes from '$lib/ui/DayNotes.svelte';
  import TodayChallenges from '$lib/ui/TodayChallenges.svelte';
  import Onboarding from '$lib/ui/Onboarding.svelte';
  import AddTrackers from '$lib/ui/AddTrackers.svelte';
  import WeekStrip from '$lib/ui/WeekStrip.svelte';
  import Sheet from '$lib/ui/Sheet.svelte';
  import { ChevronDown, ChevronRight, Shapes, X } from '$lib/ui/icons';
  import { groupIcons } from '$lib/ui/icons';

  let date = $state<LocalDate>();
  let today = $state<LocalDate>();
  let config = $state<Awaited<ReturnType<typeof readConfiguration>>>();
  let snapshot = $state<{ date: LocalDate; day: DaySnapshot }>();
  let error = $state('');
  let dayError = $state('');
  let announcement = $state('');
  let undo = $state<Undo>();
  let undoing = $state(false);
  let progress = $state.raw<{ date: LocalDate; rows: DayChallenge[] }>();
  let challenges = $derived(progress?.date === date ? progress?.rows ?? [] : []);
  let plantChallenge = $derived(challenges.find(row => row.period.rules.source.kind === 'plants'));
  let loggingPlants = $state(false);
  let addingTrackers = $state(false);
  let foodConfirmation = $state(false);
  let symptomConfirmation = $state(false);

  let day = $derived(snapshot?.date === date ? snapshot?.day : undefined);
  let active = $derived(config?.trackers.filter(({ enabled, archived }) => enabled && !archived) ?? []);
  let browserHash = $state('');
  let navigation = $derived(readJournalFragment(browserHash));
  let compactJournal = $derived(active.length <= 8 && !config?.advancedControls &&
    !config?.groups.some((group) => (group.collapsed || !trackerGroups.some(({ id }) => id === group.id)) && active.some(({ groupId }) => groupId === group.id)));
  let linkedDate = $derived(navigation.get('date'));
  let linkedTracker = $derived(date === linkedDate ? navigation.get('tracker') : null);
  let historical = $derived(date && (date !== today || linkedDate === date) ? config?.trackers.filter((tracker) =>
    tracker.id !== plantLogTrackerId &&
    (!tracker.enabled || tracker.archived) && (tracker.id === linkedTracker || (tracker.id === 'lifestyle:water-intake' && day?.details?.waterEnough !== undefined) || day?.observations.some((record) => record.trackerId === tracker.id) ||
      day?.events.some((record) => record.trackerId === tracker.id || record.food?.categoryIds?.includes(tracker.id)))) ?? [] : []);
  // A challenge can use a disabled tracker without changing the saved tracker selection.
  let challengeTrackers = $derived(config?.trackers.filter(tracker => !tracker.enabled && !tracker.archived &&
    !historical.some(item => item.id === tracker.id) && challenges.some(row => row.trackerId === tracker.id)) ?? []);
  let symptomTrackers = $derived(active.filter(({ groupId, id, kind }) =>
    kind === 'presence' && (groupId === 'symptoms' || id.startsWith('symptoms:'))));
  let editingNote = $state(false);
  let more = $state(false);
  function choose(next: LocalDate) {
    if (!today || editingNote || next > today || next === date) return;
    more = false;
    announcement = '';
    undo = undefined;
    date = next;
    // Replace a Calendar deep link so reload cannot reopen a different day or editor.
    if (linkedDate) {
      replaceState(next === today ? location.pathname : journalFragment(next), {});
      updateHash();
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function step(delta: number) {
    if (!date || !today || more || editingNote || loggingPlants || addingTrackers ||
        foodConfirmation || symptomConfirmation || (date < '0001-01-08' && delta === -7) ||
        (date === '0001-01-01' && delta < 0)) return;
    const next = shiftLocalDate(date, delta);
    choose(next > today ? today : next);
  }
  let plantRecords = $derived(day?.events.filter(({ trackerId }) => trackerId === plantLogTrackerId) ?? []);
  let dailyPlants = $derived(new Set(day?.events.flatMap(event => event.state === 'positive' ? event.plantIds ?? [] : [])).size);
  let remainingFood = $derived(active.some((tracker) => tracker.kind === 'presence' && isFoodTracker(tracker) &&
    !day?.observations.some(({ trackerId }) => trackerId === tracker.id) &&
    !day?.events.some(({ trackerId, food }) => trackerId === tracker.id || food?.categoryIds?.includes(tracker.id))));
  let sourceNames = $derived(new Map(config?.trackers.map(({ id, name }) => [id, name])));

  function updateHash() {
    browserHash = window.location.hash;
  }

  afterNavigate(updateHash);

  onMount(() => {
    updateHash();
    window.addEventListener('hashchange', updateHash);
    window.addEventListener('popstate', updateHash);
    today = toLocalDate();
    date = today;
    const subscription = liveQuery(readConfiguration).subscribe({
      next: (value) => { config = value; },
      error: () => { error = 'Tracker settings could not be loaded.'; }
    });
    return () => {
      window.removeEventListener('hashchange', updateHash);
      window.removeEventListener('popstate', updateHash);
      subscription.unsubscribe();
    };
  });

  $effect(() => {
    if (!today) return;
    try {
      const requested = linkedDate ? parseLocalDate(linkedDate) : today;
      date = requested <= today ? requested : today;
    } catch {
      date = today;
    }
  });

  $effect(() => {
    const day = date, now = today;
    if (!day || !now) return;
    const subscription = liveQuery(() => readDayChallenges(day, now)).subscribe({
      next: rows => { progress = { date: day, rows }; },
      error: () => { error = 'Challenge progress could not be loaded.'; }
    });
    return () => subscription.unsubscribe();
  });

  $effect(() => {
    const selected = date;
    if (!selected) return;
    dayError = '';
    const subscription = liveQuery(() => db.readDay(selected)).subscribe({
      next: (value) => { snapshot = { date: selected, day: value }; },
      error: () => { dayError = 'This day could not be loaded.'; }
    });
    return () => subscription.unsubscribe();
  });

  async function mutate(action: () => Promise<Undo>, message: string) {
    error = '';
    const selected = date;
    try {
      const reverse = await action();
      if (date !== selected) return true;
      undo = reverse;
      announcement = message;
      return true;
    } catch (issue) {
      if (issue instanceof ReviewEntry) return false;
      error = issue instanceof AvoidanceConflict ? issue.message : 'This change could not be saved. Try again.';
      return false;
    }
  }

  async function undoLast() {
    const action = undo;
    if (!action || undoing) return;
    undoing = true;
    error = '';
    try {
      announcement = await action() ? 'Change undone.' : 'This record has changed since your last edit.';
      if (undo === action) undo = undefined;
    } catch {
      error = 'The change could not be undone. Try again.';
    } finally {
      undoing = false;
    }
  }

  async function markFood() {
    if (!date) return;
    try {
      undo = await confirmRemainingFood(date);
      announcement = undo ? 'Remaining food marked No.' : 'No remaining food to mark.';
      foodConfirmation = false;
    } catch { error = 'Food records could not be saved.'; }
  }

  async function markSymptoms() {
    if (!date) return;
    try {
      const action = await confirmNoSymptoms(date);
      symptomConfirmation = false;
      undo = action;
      announcement = action ? 'Symptoms marked No.' : 'No additional symptoms to mark.';
    } catch {
      error = 'Symptom observations could not be saved. Try again.';
    }
  }

  async function toggleGroup(group: TrackerGroup) {
    try {
      await db.groups.put({ ...group, collapsed: !group.collapsed });
    } catch {
      error = 'Group preference could not be saved. Try again.';
    }
  }
</script>

<svelte:head><title>Today · Ruokolo</title></svelte:head>
{#if error}<p role="alert">{error}</p>{/if}
{#if dayError}<p role="alert">{dayError}</p>{/if}
{#if config && !config.onboardingComplete && !active.length && !linkedDate}
  <Onboarding trackers={config.trackers} />
{:else}
<div class="journal-surface" use:daySwipe={step}>
<div class="today-heading">
  <h1 aria-live="polite">{date && date !== today ? 'Past entry' : 'Today'}</h1>
  {#if date && today && date !== today}
    <button class="text-button" disabled={editingNote} onclick={() => choose(today!)}>Today</button>
  {/if}
  <button class="icon-button" aria-label="Day options" aria-expanded={more} onclick={() => { more = !more; }}><Ellipsis /></button>
</div>
{#if date && today}
  <WeekStrip {date} {today} select={choose} locked={editingNote} />
  <span class="sr-only" aria-live="polite">{date}</span>
  {#if more}
    <div class="day-options actions">
      <button onclick={() => { more = false; addingTrackers = true; }}>Add tracker</button>
      <button disabled={editingNote || date < '0001-01-08'} onclick={() => { more = false; step(-7); }}>Previous week</button>
      <button disabled={editingNote || date === today} onclick={() => { more = false; step(7); }}>Next week</button>
      {#if symptomTrackers.length}
        <button onclick={() => { more = false; symptomConfirmation = true; }}>Confirm symptom absence</button>
      {/if}
      {#if remainingFood}
        <button onclick={() => { more = false; foodConfirmation = true; }}>Confirm remaining food</button>
      {/if}
    </div>
  {/if}
{/if}
{#if config && addingTrackers}
  <Sheet title="Add tracker" close={() => { addingTrackers = false; }}>
    <AddTrackers trackers={config.trackers} groups={config.groups} />
  </Sheet>
{/if}

{#if config && date && day}
  {#if !active.length && !historical.length && !config.showPlantLogging && !plantChallenge && !challenges.length && !plantRecords.length}
    <section class="panel">
      <h2>No trackers enabled</h2>
      <p>Add trackers or leave a day note.</p>
    </section>
  {/if}

  {#key JSON.stringify([date, linkedTracker])}
    {#if active.length}
      <div class="section-heading journal-heading">
        <h2>Journal</h2>
        {#if !more}<button class="text-button" onclick={() => { addingTrackers = true; }}><Plus size={16}/> Add tracker</button>{/if}
      </div>
    {/if}
    {#if config.showPlantLogging || plantChallenge || plantRecords.length}
      <section class="plant-launch" aria-label="Plant logging">
        <div class="plant-summary">
          <h2><Leaf size={19} />Plants</h2>
          <small aria-live="polite">{dailyPlants} logged {date === today ? 'today' : 'on this day'}</small>
          {#if plantChallenge}
            <small>{plantChallenge.total} of {plantChallenge.target} {plantChallenge.period.rules.recurrence === 'week' ? 'this week' : 'distinct plants'}</small>
          {/if}
        </div>
        {#if plantRecords.length}
          {#each config.trackers.filter(({ id }) => id === plantLogTrackerId) as tracker}
            {@render tile(tracker, date, day)}
          {/each}
        {/if}
        <button class="primary" onclick={() => { loggingPlants = true; }}><Plus size={18} />Add plants</button>
      </section>
    {/if}
    {#if compactJournal && active.length}
      <div class="tile-grid compact-journal">
        {#each config.groups as group (group.id)}
          {#each active.filter(({ groupId }) => groupId === group.id).sort(sortTrackers) as tracker (tracker.id)}
            {@render tile(tracker, date, day)}
          {/each}
        {/each}
      </div>
    {:else}
      {#each config.groups as group (group.id)}
        {@const trackers = active.filter(({ groupId }) => groupId === group.id).sort(sortTrackers)}
        {@const Icon = groupIcons[group.id] ?? Shapes}
        {@const expanded = !group.collapsed || trackers.some(({ id }) => id === linkedTracker)}
        {#if trackers.length}
          <section class="log-group">
            <h2><button class="group-toggle" type="button" aria-expanded={expanded}
              aria-controls={'group-' + group.id} onclick={() => toggleGroup(group)}>
              <Icon size={19} /><span>{journalGroupName(group)}</span>
              {#if expanded}<ChevronDown size={17} />{:else}<ChevronRight size={17} />{/if}
            </button></h2>
            <div id={'group-' + group.id} hidden={!expanded}>
              <div class="tile-grid">
                {#each trackers as tracker (tracker.id)}
                  {@render tile(tracker, date, day)}
                {/each}
              </div>
            </div>
          </section>
        {/if}
      {/each}
    {/if}
    {#if historical.length}
      <section class="log-group">
        <h2>Historical trackers</h2>
        <div class="tile-grid">
          {#each historical as tracker (tracker.id)}{@render tile(tracker, date, day)}{/each}
        </div>
      </section>
    {/if}
    {#if challengeTrackers.length}
      <section class="log-group">
        <h2>Challenge check-ins</h2>
        <div class="tile-grid">
          {#each challengeTrackers as tracker (tracker.id)}{@render tile(tracker, date, day)}{/each}
        </div>
      </section>
    {/if}
    {#if today}
      <TodayChallenges {date} {today} {mutate} advanced={config.advancedControls}
        rows={challenges.filter(row => row.period.rules.source.kind === 'manual')} />
    {/if}
    <DayNotes {date} details={day.details} bind:editing={editingNote} />
    {#if loggingPlants && today}
      <Sheet title="Add plants" done close={() => { loggingPlants = false; }}>
        <QuickPlantLog {today} initialDate={date} close={() => { loggingPlants = false; }} />
      </Sheet>
    {/if}
  {/key}
{:else if !error && !dayError}
  <p>Loading your log…</p>
{/if}
</div>
{/if}

{#snippet tile(tracker: TrackerDefinition, selected: LocalDate, snapshot: DaySnapshot)}
  <TrackerLog {tracker} date={selected} waterEnough={snapshot.details?.waterEnough} advanced={config?.advancedControls}
    initialOpen={tracker.id === linkedTracker}
    progress={challenges.filter(row => row.trackerId === tracker.id)}
    observation={snapshot.observations.find(({ trackerId }) => trackerId === tracker.id)}
    events={snapshot.events.filter(({ trackerId }) => trackerId === tracker.id)}
    linkedEvents={snapshot.events.filter((event) => event.state === 'positive' &&
      event.trackerId !== tracker.id && event.food?.categoryIds?.includes(tracker.id))}
    assessment={assessAbstinence(tracker.id, snapshot)} {sourceNames} {mutate} {undo} {undoLast} />
{/snippet}

{#if foodConfirmation}
  <Sheet title="Mark remaining food as No?" close={() => { foodConfirmation = false; }}>
    <p>{date ? formatDate(date) : ''} · Only blank foods will be marked No. Existing records will be kept.</p>
    <button class="primary" type="button" onclick={markFood}>Confirm no remaining food</button>
  </Sheet>
{/if}

{#if symptomConfirmation}
  <Sheet title="Confirm symptom absence" close={() => { symptomConfirmation = false; }}>
    <p>{date ? formatDate(date) : ''} · Mark blank symptoms No. Existing records will be kept.</p>
    <button class="primary" type="button" onclick={markSymptoms}>Confirm no symptoms</button>
  </Sheet>
{/if}

{#if announcement}
  <aside class="undo-bar">
    <span role="status">{announcement}</span>
    {#if undo}<button type="button" disabled={undoing} onclick={undoLast}>Undo</button>{/if}
    <button class="icon-button" type="button" aria-label="Dismiss update" onclick={() => { announcement = ''; undo = undefined; }}><X size={18} /></button>
  </aside>
{/if}
