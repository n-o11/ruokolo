<script lang="ts">
  import { trackerDay } from '$lib/domain/analytics';
  import { symptomSummary } from '$lib/domain/insight-presentation';
  import { onMount } from 'svelte';
  import { afterNavigate } from '$app/navigation';
  import { readJournalFragment } from '$lib/domain/journal-navigation';
  import { liveQuery } from 'dexie';
  import { visibleOnToday, challengePeriods } from '$lib/domain/challenges';
  import { db } from '$lib/data/database';
  import { readConfiguration } from '$lib/data/configuration';
  import { plantLogTrackerId } from '$lib/domain/plants';
  import QuickPlantLog from '$lib/ui/QuickPlantLog.svelte';
  import { AvoidanceConflict, confirmRemainingFood, confirmNoSymptoms, type Undo } from '$lib/data/logging';
  import { assessAbstinence, isFoodTracker, journalGroupName, sortTrackers, type DaySnapshot, type TrackerGroup } from '$lib/domain/daily';
  import { trackerGroups } from '$lib/domain/catalogue';
  import { parseLocalDate, toLocalDate, type LocalDate } from '$lib/domain/local-date';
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
  let plantChallenge = $state(false);
  let dailyChallenge = $state(false);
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
  let historical = $derived(date && date === linkedDate ? config?.trackers.filter((tracker) =>
    (!tracker.enabled || tracker.archived) && (tracker.id === linkedTracker || day?.observations.some((record) => record.trackerId === tracker.id) ||
      day?.events.some((record) => record.trackerId === tracker.id || record.food?.categoryIds?.includes(tracker.id)))) ?? [] : []);
  let symptomTrackers = $derived(active.filter(({ groupId, id, kind }) =>
    kind === 'presence' && (groupId === 'symptoms' || id.startsWith('symptoms:'))));
  let symptomGroup = $derived(active.some(({ groupId, kind }) => groupId === 'symptoms' && kind === 'presence') ? 'symptoms' :
    active.find(({ id, kind }) => id.startsWith('symptoms:') && kind === 'presence')?.groupId);
  let plantRecords = $derived(day?.events.filter(({ trackerId }) => trackerId === plantLogTrackerId) ?? []);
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
    const subscription = liveQuery(() => db.challenges.toArray()).subscribe((challenges) => {
      const current = challenges.flatMap((challenge) => {
        if (challenge.status !== 'active' ||
          challenge.breaks.some(({ start, end }) => day >= start && (!end || day <= end))) return [];
        const period = [...challengePeriods(challenge.revisions, now)]
          .find(({ start, end }) => day >= start && (!end || day <= end));
        return period ? [{ rules: period.rules, showOnToday: challenge.showOnToday }] : [];
      });
      plantChallenge = current.some(({ rules }) => rules.source.kind === 'plants');
      dailyChallenge = current.some(({ rules, showOnToday }) => visibleOnToday(rules, showOnToday));
    });
    return () => subscription.unsubscribe();
  });

  function isNumeric({ kind }: TrackerDefinition) {
    return kind === 'count' || kind === 'duration' || kind === 'quantity';
  }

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
    try {
      undo = await action();
      announcement = message;
      return true;
    } catch (issue) {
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
    symptomConfirmation = false;
    try {
      const action = await confirmNoSymptoms(date);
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
<div class="today-heading"><h1>Today</h1>{#if config}<button class="text-button" type="button" onclick={() => { addingTrackers = true; }}>Add tracker</button>{/if}</div>
{#if config && addingTrackers}
  <Sheet title="Add tracker" close={() => { addingTrackers = false; }}>
    <AddTrackers trackers={config.trackers} groups={config.groups} />
  </Sheet>
{/if}
{#if date && today}<WeekStrip {date} {today} select={(value) => { date = value; }} />{/if}
{#if config && date && day}
  {#if !active.length && !historical.length && !config.showPlantLogging && !plantChallenge && !dailyChallenge && !plantRecords.length}
    <section class="panel">
      <h2>No trackers enabled</h2>
      <p>Add trackers or leave a day note.</p>
    </section>
  {/if}

  {#key JSON.stringify([date, linkedTracker])}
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
            {#each config.advancedControls ? [trackers.filter((tracker) => !isNumeric(tracker)), trackers.filter(isNumeric)] : [trackers] as tiles}
              {#if tiles.length}
                <div class="tile-grid">
                  {#each tiles as tracker (tracker.id)}
                    {@render tile(tracker, date, day)}
                  {/each}
                </div>
              {/if}
            {/each}
            {#if group.id === symptomGroup}
              {@const symptomDate = date}
              {@const symptomHistory = new Map([[symptomDate, day]])}
              {@const symptomStates = symptomTrackers.map((tracker) => trackerDay(symptomHistory, tracker, symptomDate, symptomDate).state)}
              <div class="symptom-row">
                <p class="journal-key">{symptomSummary(symptomStates.filter((state) => state !== 'future'))}</p>
                {#if symptomStates.some((state) => state === 'unknown' || state === 'missing')}
                  <button type="button" onclick={() => { symptomConfirmation = true; }}>Confirm symptom absence</button>
                {/if}
              </div>
            {/if}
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
    {#if today}<TodayChallenges {date} {today} advanced={config.advancedControls} />{/if}
    {#if config.showPlantLogging || plantChallenge || plantRecords.length}
      <section class="log-group">
        <h2>Plants</h2>
        <button type="button" onclick={() => { loggingPlants = true; }}>Log plants</button>
        {#if plantRecords.length && !historical.some(({ id }) => id === plantLogTrackerId)}
          {#each config.trackers.filter(({ id }) => id === plantLogTrackerId) as tracker (tracker.id)}
            {@render tile(tracker, date, day)}
          {/each}
        {/if}
      </section>
    {/if}
    <DayNotes {date} details={day.details}>
      {#if compactJournal && symptomTrackers.length}
        {@const reviewedDate = date}
        {@const states = symptomTrackers.map((tracker) => trackerDay(new Map([[reviewedDate, day]]), tracker, reviewedDate, reviewedDate).state)}
        <p class="journal-key">{symptomSummary(states.filter((state) => state !== 'future'))}</p>
        {#if states.some((state) => state === 'unknown' || state === 'missing')}
          <button type="button" onclick={() => { symptomConfirmation = true; }}>Confirm symptom absence</button>
        {/if}
      {/if}
      {#if remainingFood}
        <button type="button" onclick={() => { foodConfirmation = true; }}>Confirm remaining food</button>
      {/if}
    </DayNotes>
    {#if loggingPlants && today}
      <Sheet title="Log plants" close={() => { loggingPlants = false; }}>
        <QuickPlantLog {today} initialDate={date} close={() => { loggingPlants = false; }} />
      </Sheet>
    {/if}
  {/key}
{:else if !error && !dayError}
  <p>Loading your log…</p>
{/if}
{/if}

{#snippet tile(tracker: TrackerDefinition, selected: LocalDate, snapshot: DaySnapshot)}
  <TrackerLog {tracker} date={selected} advanced={config?.advancedControls}
    initialOpen={tracker.id === linkedTracker}
    observation={snapshot.observations.find(({ trackerId }) => trackerId === tracker.id)}
    events={snapshot.events.filter(({ trackerId }) => trackerId === tracker.id)}
    linkedEvents={snapshot.events.filter((event) => event.state === 'positive' &&
      event.trackerId !== tracker.id && event.food?.categoryIds?.includes(tracker.id))}
    assessment={assessAbstinence(tracker.id, snapshot)} {sourceNames} {mutate} {undo} {undoLast} />
{/snippet}

{#if foodConfirmation}
  <Sheet title="Mark remaining food as No?" close={() => { foodConfirmation = false; }}>
    <p>Only confirm if you know you had none of the foods still blank for this day. Existing records will be kept.</p>
    <button class="primary" type="button" onclick={markFood}>Confirm no remaining food</button>
  </Sheet>
{/if}

{#if symptomConfirmation}
  <Sheet title="Confirm symptom absence" close={() => { symptomConfirmation = false; }}>
    <p>Record No for enabled symptom trackers on this date. Symptoms you already reported will be kept.</p>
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
