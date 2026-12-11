<script lang="ts">
  import { resolve } from '$app/paths';
  import { db } from '$lib/data/database';
  import type { TrackerGroup } from '$lib/domain/daily';
  import { journalGroupName } from '$lib/domain/daily';
  import { starterTrackers } from '$lib/domain/first-experience';
  import { plantLogTrackerId } from '$lib/domain/plants';
  import type { TrackerDefinition } from '$lib/domain/trackers';
  import { Plus, trackerIcon } from './icons';
  import TrackerEditor from './TrackerEditor.svelte';

  let { trackers, groups }: { trackers: TrackerDefinition[]; groups: TrackerGroup[] } = $props();
  let query = $state('');
  let group = $state('');
  let all = $state(false);
  let custom = $state(false);
  let busy = $state(false);
  let error = $state('');
  let lastAdded = $state('');
  const suggestions = [...starterTrackers, 'lifestyle:mood', 'lifestyle:sleep-duration', 'lifestyle:workout', 'meals:home-cooked-main-meals'];
  let available = $derived(trackers.filter((tracker) => !tracker.enabled && !tracker.archived && tracker.id !== plantLogTrackerId));
  let search = $derived(query.trim().toLowerCase());
  let matches = $derived(available.filter((tracker) => (!group || tracker.groupId === group) &&
    (!search || tracker.name.toLowerCase().includes(search))));
  let shown = $derived(all || group || search ? matches :
    suggestions.flatMap((id) => matches.filter((tracker) => tracker.id === id)).slice(0, 5));

  async function add(tracker: TrackerDefinition, newTracker = false) {
    if (busy) return;
    busy = true;
    error = '';
    try {
      await db.transaction('rw', db.trackers, db.settings, async () => {
        const current = await db.trackers.get(tracker.id) ?? tracker;
        if (current.archived) throw new Error('Restore archived trackers in Settings first.');
        if (newTracker) await db.trackers.add({ ...current, enabled: true });
        else await db.trackers.put({ ...current, enabled: true });
        await db.updatePreferences({ onboardingComplete: true });
      });
      lastAdded = tracker.name;
      custom = false;
    } catch {
      error = 'The tracker could not be added. If it is archived, restore it in Settings.';
    } finally { busy = false; }
  }
</script>

{#if custom}
  <TrackerEditor {groups} save={(tracker) => add(tracker, true)} cancel={() => { custom = false; }} />
{:else}
  <label class="picker-search">Search trackers <input type="search" bind:value={query} /></label>
  <div class="actions picker-options">
    <label>Category
      <select bind:value={group}>
        <option value="">All categories</option>
        {#each groups as option (option.id)}
          <option value={option.id}>{journalGroupName(option)}</option>
        {/each}
      </select>
    </label>
    <button type="button" aria-pressed={all} onclick={() => { all = !all; group = ''; query = ''; }}>Full catalogue</button>
  </div>
  {#if !query && !group && !all && shown.length}<h3>Suggestions</h3>{/if}
  {#if shown.length}
    <ul class="plain-list add-trackers-list">
      {#each shown as tracker (tracker.id)}
        {@const Icon = trackerIcon(tracker)}
        <li><button type="button" class="catalogue-choice" aria-label={'Add ' + tracker.name} disabled={busy} onclick={() => add(tracker)}>
          <Icon size={17} /><span>{tracker.name}</span><Plus size={16} aria-hidden="true" />
        </button></li>
      {/each}
    </ul>
  {:else}
    <p>{search || all || group ? 'No available trackers match this selection.' : 'Search or browse the catalogue for more trackers.'}</p>
  {/if}
  <div class="actions">
    <button type="button" onclick={() => { custom = true; }}>Create custom tracker</button>
    <a class="button" href={resolve('/settings') + '#trackers'}>Manage trackers</a>
  </div>
{/if}
{#if lastAdded}<p role="status">{lastAdded} added to Today.</p>{/if}
{#if error}<p role="alert">{error}</p>{/if}
