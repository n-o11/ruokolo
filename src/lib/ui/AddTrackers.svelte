<script lang="ts">
 import { groupedChildren } from "$lib/domain/grouped-input";
 import { legacyCatalogueIds } from '$lib/domain/acceptance-catalogue';
  import TrackerGlyph from '$lib/ui/TrackerGlyph.svelte';
  import { displayName, trackerSearchText } from '$lib/presentation';
  import { bilingual, locale, translate as t } from '$lib/i18n';
  import WaterSetup from './WaterSetup.svelte';
  import Sheet from './Sheet.svelte';
  let setup = $state<TrackerDefinition>();
  import { untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import { setTrackerEnabled } from '$lib/data/configuration';
  import { db } from '$lib/data/database';
  import type { TrackerGroup } from '$lib/domain/daily';
  import { journalGroupName } from '$lib/domain/daily';
  import { starterTrackers } from '$lib/domain/first-experience';
  import { plantLogTrackerId } from '$lib/domain/plants';
  import type { TrackerDefinition } from '$lib/domain/trackers';
  import { trackerIcon } from './icons';
  import TrackerEditor from './TrackerEditor.svelte';

  let { trackers, groups }: { trackers: TrackerDefinition[]; groups: TrackerGroup[] } = $props();
  let query = $state('');
  let group = $state('');
  let all = $state(false);
  let custom = $state(false);
  let busy = $state(false);
  let error = $state('');
  let status = $state('');
  const suggestions = [...new Set([...starterTrackers, 'lifestyle:mood', 'lifestyle:sleep-duration', 'lifestyle:workout', 'meals:home-cooked-main-meals'])];
  const initial = untrack(() => suggestions.filter(id => trackers.some(t => t.id === id && !t.enabled && !t.archived)).slice(0, 5));
  let available = $derived(trackers.filter((tracker) => !tracker.archived && !groupedChildren.has(tracker.id) && !legacyCatalogueIds.has(tracker.id) && tracker.id !== plantLogTrackerId)
    .sort((a,b)=>groups.findIndex(g=>g.id===a.groupId)-groups.findIndex(g=>g.id===b.groupId)||a.name.localeCompare(b.name)));
  let search = $derived(query.trim().toLowerCase());
  let matches = $derived(available.filter((tracker) => (!group || tracker.groupId === group) &&
    (!search || trackerSearchText(tracker).includes(search))));
  let shown = $derived(all || group || search ? matches :
    initial.flatMap((id) => matches.filter((tracker) => tracker.id === id)).slice(0, 5));

  async function add(tracker: TrackerDefinition, newTracker = false) {
    if (!newTracker && !tracker.enabled && ['lifestyle:water-intake', 'lifestyle:walking', 'digital:recreational-screen-time'].includes(tracker.id)) { setup = tracker; return; }
    if (newTracker && busy) return;
    busy = true;
    error = '';
    try {
      await db.transaction('rw', db.trackers, db.settings, async () => {
        const current = await db.trackers.get(tracker.id) ?? tracker;
        if (current.archived) throw new Error('Restore archived trackers in Settings first.');
        const enabled = newTracker || !tracker.enabled;
        if (newTracker) await db.trackers.add({ ...current, enabled });
        else await setTrackerEnabled(tracker,enabled);
        status = displayName(tracker, $locale) + (enabled ? t(" added to Today.", $locale) : t(" removed from Today.", $locale));
        await db.updatePreferences({ onboardingComplete: true });
      });
      custom = false;
    } catch {
      error = 'The tracker could not be added. If it is archived, restore it in Settings.';
    } finally { busy = false; }
  }
</script>

{#if custom}
  <TrackerEditor {groups} save={(tracker) => add(tracker, true)} cancel={() => { custom = false; }} />
{:else}
  <label class="picker-search">{t("Search trackers", $locale)} <input type="search" bind:value={query} /></label>
  <div class="actions picker-options">
    <label>{t("Category", $locale)}
      <select bind:value={group}>
        <option value="">{t("All categories", $locale)}</option>
        {#each groups as option (option.id)}
          <option value={option.id}>{(option.id === 'meals' && option.name === 'Meal origin & ingredient knowledge' ? t('Meal origin', $locale) : displayName(option, $locale))}</option>
        {/each}
      </select>
    </label>
    <button type="button" aria-pressed={all} onclick={() => { all = !all; group = ''; query = ''; }}>{t("Full catalogue", $locale)}</button>
  </div>
  {#if !query && !group && !all && shown.length}<h3>{t("Suggestions", $locale)}</h3>{/if}
  {#if shown.length}
    <ul class="plain-list add-trackers-list">
      {#each shown as tracker (tracker.id)}
        {@const Icon = trackerIcon(tracker)}
        <li><button type="button" class="catalogue-choice" aria-label={(tracker.enabled ? t("Remove ", $locale) : t("Add ", $locale)) + displayName(tracker, $locale)} aria-pressed={tracker.enabled} onclick={() => add(tracker)}>
          <TrackerGlyph {tracker} size={17} /><span>{displayName(tracker, $locale)}</span><i class="tracker-switch" aria-hidden="true"></i>
        </button></li>
      {/each}
    </ul>
  {:else}
    <p>{search || all || group ? t("No available trackers match this selection.", $locale) : t("Search or browse the catalogue for more trackers.", $locale)}</p>
  {/if}
  <div class="actions">
    <button type="button" onclick={() => { custom = true; }}>{t("Create custom tracker", $locale)}</button>
    <a class="button" href={resolve('/settings') + '#trackers'}>{t("Manage trackers", $locale)}</a>
  </div>
{/if}
<p class="sr-only" role="status">{t(status, $locale)}</p>
{#if error}<p role="alert">{t(error, $locale)}</p>{/if}

{#if setup}<Sheet title={displayName(setup, $locale)} close={() => { setup = undefined; }}><WaterSetup tracker={setup} close={() => { setup = undefined; }} /></Sheet>{/if}
