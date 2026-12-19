<script lang="ts">
 import {resolve} from '$app/paths';
  import {readGarden} from '$lib/garden/store';
  import {gardenAvailability} from '$lib/garden/availability';
 import { groupedChildren, groupedParent, groupedObservation } from "$lib/domain/grouped-input";
  import { locale, translate as t } from '$lib/i18n';
  import { isPhysicalSymptom } from '$lib/domain/acceptance-catalogue';
  import { displayName } from '$lib/presentation';
  import { formatDate } from '$lib/domain/periods';
  import { daySwipe } from '$lib/ui/day-swipe';
  import { Ellipsis, Leaf, Plus } from '$lib/ui/icons';
  import { onMount, tick } from 'svelte';
  import { page } from '$app/state';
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
  import Onboarding from '$lib/ui/Onboarding.svelte';
  import AddTrackers from '$lib/ui/AddTrackers.svelte';
  import WeekStrip from '$lib/ui/WeekStrip.svelte';
  import Sheet from '$lib/ui/Sheet.svelte';
  import { ChevronDown, ChevronRight, Shapes, X } from '$lib/ui/icons';
  import { groupIcons } from '$lib/ui/icons';

  let date = $state<LocalDate>();
  let today = $state<LocalDate>();
  let config = $state<Awaited<ReturnType<typeof readConfiguration>>>();
  let gardenNotification = $state(false);
  $effect(()=>{
    if(!config?.gardenEnabled){gardenNotification=false;return;}
    const subscription=liveQuery(readGarden).subscribe(progress=>{gardenNotification=gardenAvailability(progress.state).unseen.length>0;});
    return ()=>subscription.unsubscribe();
  });
  let snapshot = $state<{ date: LocalDate; day: DaySnapshot }>();
  type GardenReturn = { date: LocalDate; top: number; windowTop: number };
  let gardenReturn = $state<GardenReturn>();
  let error = $state('');
  let dayError = $state('');
  let announcement = $state('');
  let undo = $state<Undo>();
  $effect(()=>{if(announcement){const timer=setTimeout(()=>{announcement='';},10000);return ()=>clearTimeout(timer);}});
  let undoing = $state(false);
  let progress = $state.raw<{ date: LocalDate; rows: DayChallenge[] }>();
  let challenges = $derived(progress?.date === date ? progress?.rows ?? [] : []);
  let plantChallenge = $derived(challenges.find(row => row.period.rules.source.kind === 'plants'));
  let loggingPlants = $state(false);
  let addingTrackers = $state(false);
  let foodConfirmation = $state(false);
  let symptomConfirmation = $state(false);

  let day = $derived(snapshot?.date === date ? snapshot?.day : undefined);
  let active = $derived(config?.trackers.filter(t => t.enabled && !t.archived && !groupedChildren.has(t.id) || Object.keys(Object.fromEntries((config?.trackers ?? []).filter(c=>c.enabled && !c.archived).map(c=>[groupedParent(c.id),true]))).includes(t.id)) ?? []);
  let browserHash = $state('');
  let navigation = $derived(readJournalFragment(browserHash));
  let compactJournal = $derived(active.length <= 8 && !config?.advancedControls &&
    !config?.groups.some((group) => (group.collapsed || !trackerGroups.some(({ id }) => id === group.id)) && active.some(({ groupId }) => groupId === group.id)));
  let linkedDate = $derived(navigation.get('date'));
  let linkedTracker = $derived(date === linkedDate ? navigation.get('tracker') : null);
  let historical = $derived(date ? config?.trackers.filter((tracker) =>
    tracker.id !== plantLogTrackerId && !groupedChildren.has(tracker.id) &&
    (!tracker.enabled || tracker.archived) && ((tracker.id === 'lifestyle:water-intake' && day?.details?.waterEnough !== undefined) || day?.observations.some((record) => record.trackerId === tracker.id || groupedParent(record.trackerId)===tracker.id) ||
      day?.events.some((record) => record.trackerId === tracker.id || record.food?.categoryIds?.includes(tracker.id)))) ?? [] : []);
  let symptomTrackers = $derived(active.filter(t => t.kind === 'presence' && isPhysicalSymptom(t)));
  let symptomIds = $derived(new Set(config?.trackers.filter(isPhysicalSymptom).map(t => t.id)));
  let reportedSymptoms = $derived(day && [...day.observations, ...day.events].some(row => symptomIds.has(row.trackerId) && row.state === 'positive'));
  function sectionRank(id:string) { return id==='abstinence'?1:0; }
  let todayGroups=$derived([...(config?.groups ?? [])].sort((a,b)=>sectionRank(a.id)-sectionRank(b.id)||a.order-b.order));
  let lifestyleGroupCount=$derived(todayGroups.filter(g=>!['symptoms','mental','menstruation','abstinence'].includes(g.id)&&active.some(t=>t.groupId===g.id)).length);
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
    document.querySelector('main')?.scrollTo({top:0,behavior:'instant'});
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

  function rememberGardenReturn() {
    if (date && today) {
      replaceState(date === today ? location.pathname : journalFragment(date), {
        gardenReturn: { date, top: document.querySelector('main')?.scrollTop ?? 0, windowTop: window.scrollY }
      });
      updateHash();
    }
  }

  afterNavigate(updateHash);

  onMount(() => {
    updateHash();
    window.addEventListener('hashchange', updateHash);
    window.addEventListener('popstate', updateHash);
    today = toLocalDate();
    date = today;
    gardenReturn = (page.state as { gardenReturn?: GardenReturn }).gardenReturn;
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

  $effect(() => {
    if (!gardenReturn || !config || !day || date !== gardenReturn.date) return;
    const saved = gardenReturn;
    gardenReturn = undefined;
    void tick().then(() => {
      document.querySelector('main')?.scrollTo({ top: saved.top, behavior: 'instant' });
      window.scrollTo({ top: saved.windowTop, behavior: 'instant' });
    });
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

<svelte:head><title>{config?.onboardingComplete?t("Today · Ruokolo", $locale):$locale==='de'?'Ruokolo – Dein persönliches Tagebuch für dein Wohlbefinden':'Ruokolo – Your personal wellbeing journal'}</title></svelte:head>
{#if error}<p role="alert">{t(error, $locale)}</p>{/if}
{#if dayError}<p role="alert">{t(dayError,$locale)}</p>{/if}
{#if config && !config.onboardingComplete && !active.length && !linkedDate}
  <Onboarding trackers={config.trackers} />
{:else}
<div class="journal-surface" use:daySwipe={step}>
<div class="today-heading">
  <h1 aria-live="polite">{date && date !== today ? t("Past entry", $locale) : t("Today", $locale)}</h1>
  {#if date && today && date !== today}
    <button class="text-button" disabled={editingNote} onclick={() => choose(today!)}>{t("Today", $locale)}</button>
  {/if}
  {#if config?.gardenEnabled}<a class="button garden-entry" href={resolve('/garden')} onclick={rememberGardenReturn} aria-label={t('My garden',$locale)} aria-describedby={gardenNotification?'garden-availability-notice':undefined}><Leaf size={19}/><span>{t("My garden",$locale)}</span>{#if gardenNotification}<span class="garden-notification" aria-hidden="true"></span><span id="garden-availability-notice" class="sr-only">{t('A new companion is ready to join your garden.',$locale)}</span>{/if}</a>{/if}
  <button class="icon-button" aria-label={t("Day options", $locale)} aria-expanded={more} onclick={() => { more = !more; }}><Ellipsis /></button>
</div>
{#if date && today}
  <WeekStrip {date} {today} select={choose} locked={editingNote} />
  <span class="sr-only" aria-live="polite">{date}</span>
  {#if more}
    <div class="day-options actions">
      <button onclick={() => { more = false; addingTrackers = true; }}>{t("Add tracker", $locale)}</button>
      <button disabled={editingNote || date < '0001-01-08'} onclick={() => { more = false; step(-7); }}>{t("Previous week", $locale)}</button>
      <button disabled={editingNote || date === today} onclick={() => { more = false; step(7); }}>{t("Next week", $locale)}</button>
      {#if symptomTrackers.length}
        <button onclick={() => { more = false; symptomConfirmation = true; }}>{t("Confirm symptom absence", $locale)}</button>
      {/if}
      {#if remainingFood}
        <button onclick={() => { more = false; foodConfirmation = true; }}>{t("Confirm remaining food", $locale)}</button>
      {/if}
    </div>
  {/if}
{/if}
{#if config && addingTrackers}
  <Sheet title={t("Add tracker", $locale)} close={() => { addingTrackers = false; }}>
    <AddTrackers trackers={config.trackers} groups={config.groups} />
  </Sheet>
{/if}

{#if config && date && day}
  {#if !active.length && !historical.length && !config.showPlantLogging && !plantChallenge && !plantRecords.length}
    <section class="panel">
      <h2>{t("No trackers enabled", $locale)}</h2>
      <p>{t("Add trackers or leave a day note.", $locale)}</p>
    </section>
  {/if}

  {#key JSON.stringify([date, linkedTracker])}
    <section class="log-group wellbeing-section">
      <h2>{t("Wellbeing", $locale)}</h2><div class="symptom-actions">
      {#if symptomTrackers.length}
        <button class="text-button" onclick={markSymptoms}>{reportedSymptoms ? t("No other symptoms", $locale) : t("No symptoms today", $locale)}</button>
      {/if}
{#if announcement && undo}
  <aside class="undo-bar">
    <span role="status">{t(announcement, $locale)}</span>
    <button type="button" disabled={undoing} onclick={undoLast}>{t("Undo", $locale)}</button>
    <button class="icon-button" type="button" aria-label={t("Dismiss update", $locale)} onclick={() => { announcement = ''; undo = undefined; }}><X size={18} /></button>
  </aside>
{/if}
</div>
      <div class="tile-grid">
        {#each active.filter(t => t.groupId === 'symptoms' || (t.id.startsWith('symptoms:') && t.groupId !== 'mental') || false).sort(sortTrackers) as tracker (tracker.id)}{@render tile(tracker, date, day)}{/each}
        </div><div class="wellbeing-ratings">{#each ['lifestyle:energy-level', 'lifestyle:mood', 'lifestyle:stress-level'] as id}
          {#each active.filter(t => t.id === id) as tracker (tracker.id)}{@render tile(tracker, date, day)}{/each}
        {/each}

      </div>
      <DayNotes {date} details={day.details} bind:editing={editingNote} /><div class="tile-grid">        {#each active.filter(t => t.groupId === 'menstruation' || (t.groupId === 'mental' && !['lifestyle:energy-level','lifestyle:mood','lifestyle:stress-level'].includes(t.id))).sort(sortTrackers) as tracker (tracker.id)}{@render tile(tracker, date, day)}{/each}</div>
    </section>
    <div class="section-heading journal-heading">{#if active.some(t=>sectionRank(t.groupId)===0 && !['symptoms','mental','menstruation'].includes(t.groupId))}<h2>{t("Lifestyle", $locale)}</h2>{/if}{#if !more}<button class="text-button" onclick={() => { addingTrackers = true; }}><Plus size={16}/> {t("Add tracker", $locale)}</button>{/if}</div>
    {#each todayGroups as group, groupIndex (group.id)}
      {@const trackers = active.filter(t => t.groupId === group.id && !['symptoms','mental','menstruation'].includes(t.groupId) && !t.id.startsWith('symptoms:') && !['lifestyle:mood', 'lifestyle:energy-level', 'lifestyle:stress-level'].includes(t.id)).sort(sortTrackers)}
      {#if trackers.length}
        <section class="log-group">
          {#if group.id==='abstinence' || lifestyleGroupCount > 1 || config.advancedControls || group.collapsed !== undefined || !trackerGroups.some(item => item.id === group.id)}<h3><button class="group-toggle" aria-expanded={!group.collapsed} onclick={() => toggleGroup(group)}>{(group.id === 'meals' && group.name === 'Meal origin & ingredient knowledge' ? t('Meal origin', $locale) : displayName(group, $locale))}{#if group.collapsed}<ChevronRight size={17}/>{:else}<ChevronDown size={17}/>{/if}</button></h3>{/if}

          <div class="tile-grid" hidden={group.collapsed}>{#each trackers as tracker (tracker.id)}{@render tile(tracker, date, day)}{/each}</div>
        </section>
      {/if}
    {/each}
    {#if config.showPlantLogging || plantRecords.length || plantChallenge}
      <section class="plant-launch" aria-label={t("Plant logging", $locale)}>
        <div class="plant-summary">
          <h2><Leaf size={19} />{t("Plants", $locale)}</h2>
          <small aria-live="polite">{dailyPlants} {t("logged", $locale)} {date === today ? t("today", $locale) : t("on this day", $locale)}</small>
        </div>
        {#if plantRecords.length}
          {#each config.trackers.filter(({ id }) => id === plantLogTrackerId) as tracker}
            {@render tile(tracker, date, day)}
          {/each}
        {/if}
        <button class="primary" onclick={() => { loggingPlants = true; }}><Plus size={18} />{t("Add plants", $locale)}</button>
      </section>
    {/if}
    {#if historical.length}
      <details class="log-group historical-trackers" open={historical.some(tracker => tracker.id === linkedTracker)}>
        <summary>{t("Historical trackers", $locale)} ({historical.length})</summary><p>{t("This day has entries for trackers you no longer use.",$locale)}</p>
        <div class="tile-grid">
          {#each historical as tracker (tracker.id)}{@render tile(tracker, date, day)}{/each}
        </div>
      </details>
    {/if}
    {#if loggingPlants && today}
      <Sheet title={t("Add plants", $locale)} done close={() => { loggingPlants = false; }}>
        <QuickPlantLog {today} initialDate={date} close={() => { loggingPlants = false; }} />
      </Sheet>
    {/if}
  {/key}
{:else if !error && !dayError}
  <p>{t("Loading your log…", $locale)}</p>
{/if}
</div>
{/if}

{#snippet tile(tracker: TrackerDefinition, selected: LocalDate, snapshot: DaySnapshot)}
  <TrackerLog {tracker} date={selected} waterEnough={snapshot.details?.waterEnough} advanced={config?.advancedControls}
    iconStyle={config?.iconStyle} initialOpen={tracker.id === linkedTracker}
    observation={groupedObservation(tracker.id,selected,[...snapshot.observations,...snapshot.events.filter(r=>groupedParent(r.trackerId)===tracker.id)])}
    events={snapshot.events.filter(({ trackerId }) => trackerId === tracker.id)}
    selections={[...snapshot.observations,...snapshot.events]}
    linkedEvents={snapshot.events.filter((event) => event.state === 'positive' &&
      event.trackerId !== tracker.id && event.food?.categoryIds?.includes(tracker.id))}
    assessment={assessAbstinence(tracker.id, snapshot)} {sourceNames} {mutate} {undo} {undoLast} />
{/snippet}

{#if foodConfirmation}
  <Sheet title={t("Mark remaining food as No?", $locale)} close={() => { foodConfirmation = false; }}>
    <p>{date ? formatDate(date) : ''} {t("· Only blank foods will be marked No. Existing records will be kept.", $locale)}</p>
    <button class="primary" type="button" onclick={markFood}>{t("Confirm no remaining food", $locale)}</button>
  </Sheet>
{/if}

{#if symptomConfirmation}
  <Sheet title={t("Confirm symptom absence", $locale)} close={() => { symptomConfirmation = false; }}>
    <p>{date ? formatDate(date) : ''} {t("· Mark blank symptoms No. Existing records will be kept.", $locale)}</p>
    <button class="primary" type="button" onclick={markSymptoms}>{t("Confirm no symptoms", $locale)}</button>
  </Sheet>
{/if}
