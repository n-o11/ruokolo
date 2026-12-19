<script lang="ts">
 import { groupedChildren } from "$lib/domain/grouped-input";
 import { legacyCatalogueIds } from '$lib/domain/acceptance-catalogue';
  import TrackerGlyph from './TrackerGlyph.svelte';
  import { displayName, trackerSearchText } from '$lib/presentation';
  import { iconStyle, bilingual, locale, translate as t } from '$lib/i18n';
  import WaterSetup from './WaterSetup.svelte';

  let setup = $state<TrackerDefinition>();
  import { onMount, type Snippet } from 'svelte';
  import { liveQuery } from 'dexie';
  import { ArrowDown, ArrowUp, ChevronDown, Ellipsis, Plus, Search, Shapes, Star } from './icons';
  import { db } from '$lib/data/database';
  import { setTrackerEnabled, lockedTrackerInputs, moveGroup, moveTracker, readConfiguration } from '$lib/data/configuration';
  import { plantLogTrackerId } from '$lib/domain/plants';
  import { defaultTrackers, trackerGroups } from '$lib/domain/catalogue';
  import { sortTrackers } from '$lib/domain/daily';
  import type { TrackerDefinition } from '$lib/domain/trackers';
  import TrackerEditor from './TrackerEditor.svelte';
  import Sheet from './Sheet.svelte';
  import { groupIcons, trackerIcon } from './icons';

  let { children }: { children: Snippet } = $props();

  async function settingsConfiguration() {
    const [configuration, lockedInputs] = await Promise.all([readConfiguration(), lockedTrackerInputs()]);
    return { ...configuration, lockedInputs };
  }

  let config = $state<Awaited<ReturnType<typeof settingsConfiguration>>>();
  let error = $state('');
  let editor = $state<string>();
  let menu = $state<string>();
  let groupName = $state('');
  let search = $state('');
  let openModules = $state<Record<string, boolean>>({});
  let query = $derived(search.trim().toLowerCase());

  onMount(() => {
    const subscription = liveQuery(settingsConfiguration).subscribe({
      next: (value) => { config = value; },
      error: () => { error = 'Tracker settings could not be loaded.'; }
    });
    return () => subscription.unsubscribe();
  });

  async function write(action: () => Promise<unknown>) {
    error = '';
    try {
      await action();
    } catch (failure) {
      error = failure instanceof Error && failure.message.startsWith('This tracker has') ? failure.message :
        t("Tracker settings could not be saved. Try again.", $locale);
    }
  }

  function toggleTracker(tracker: TrackerDefinition) {
    if (!tracker.enabled && ['lifestyle:water-intake', 'lifestyle:walking', 'digital:recreational-screen-time'].includes(tracker.id)) { setup = tracker; return; }
    return write(() => db.transaction('rw', db.trackers, db.settings, async () => {
      const current = await db.trackers.get(tracker.id) ?? tracker;
      if (current.archived) return;
      await setTrackerEnabled(tracker,!tracker.enabled);
      if (!current.enabled) await db.updatePreferences({ onboardingComplete: true });
    }));
  }

  function update(id: string, patch: Partial<TrackerDefinition>) {
    return write(() => db.transaction('rw', db.trackers, db.settings, async () => {
      const tracker = config?.trackers.find((item) => item.id === id);
      if(tracker&&patch.enabled!==undefined)await setTrackerEnabled(tracker,patch.enabled);
      if (tracker && !await db.trackers.update(id, patch)) await db.trackers.add({ ...tracker, ...patch });
      if (patch.enabled) await db.updatePreferences({ onboardingComplete: true });
    }));
  }

  async function save(tracker: TrackerDefinition) {
    await write(async () => {
      await db.transaction('rw', [db.trackers, db.settings, db.dailyObservations, db.logEntries, db.challenges, db.patterns], async () => {
        const existing = await db.trackers.get(tracker.id);
        if (existing && (existing.kind !== tracker.kind ||
          JSON.stringify(existing.labels) !== JSON.stringify(tracker.labels) ||
          (existing.mode !== tracker.mode && existing.mode !== undefined)) &&
          (await lockedTrackerInputs()).has(tracker.id)) {
          throw new Error('This tracker has saved entries, linked challenges or saved patterns. Create a new tracker to use a different input type or scale.');
        }
        await db.trackers.put(existing ? {
          ...tracker, enabled: existing.enabled, pinned: existing.pinned, archived: existing.archived,
          order: tracker.groupId === existing.groupId ? existing.order : tracker.order
        } : tracker);
        if (!existing) await db.updatePreferences({ onboardingComplete: true });
      });
      editor = undefined;
    });
  }

  function addGroup(event: SubmitEvent) {
    event.preventDefault();
    const name = groupName.trim();
    if (!config || !name) return;
    const order = Math.max(-1, ...config.groups.map((group) => group.order)) + 1;
    void write(async () => {
      await db.groups.add({ id: crypto.randomUUID(), name, order });
      groupName = '';
    });
  }

  function matches(tracker: TrackerDefinition, group: string) {
    return tracker.id !== plantLogTrackerId && (!groupedChildren.has(tracker.id) && (!legacyCatalogueIds.has(tracker.id) || tracker.enabled)) && (!query || (trackerSearchText(tracker) + ' ' + bilingual(group)).toLowerCase().includes(query));
  }

  // Use catalogue order even when a new definition first moves into IndexedDB.
  const positions = new Map(defaultTrackers.map((tracker, index) => [tracker.id, index]));
  let managed = $derived(config?.trackers.filter((tracker) =>
    tracker.id !== plantLogTrackerId && !groupedChildren.has(tracker.id) && (tracker.enabled || tracker.archived || !defaultTrackers.some(item => item.id === tracker.id))) ?? []);
</script>

{#if error}<p role="alert">{t(error, $locale)}</p>{/if}
  <section class="settings-section" id="trackers">
    <header class="section-heading">
      <h2>{t("My trackers", $locale)} <span class="count">{managed.filter((tracker) => tracker.enabled && !tracker.archived).length}</span></h2>
      <button class="primary" type="button" aria-label={t("Create custom tracker", $locale)} disabled={!config} onclick={() => { editor = 'new'; }}>
        <Plus size={17} /> {t("New tracker", $locale)}
      </button>
    </header>
  </section>

  <section class="settings-section" id="catalogue">
    <h2>{t("Default tracker catalogue", $locale)}</h2>
    {#if config}
    <label class="catalogue-search">
      <Search size={19} /><span class="sr-only">{t("Search trackers", $locale)}</span>
      <input type="search" placeholder={t("Search trackers", $locale)} bind:value={search} oninput={() => { openModules = {}; }} />
    </label>
    {#if query && !trackerGroups.some((group) => config?.trackers.some((tracker) => tracker.groupId === group.id && matches(tracker, displayName(group, $locale))))}
      <p>{t("No trackers match your search.", $locale)}</p>
    {/if}
    {#each trackerGroups as group (group.id)}
      {@const Icon = groupIcons[group.id] ?? Shapes}
      {@const trackers = config.trackers.filter((tracker) => tracker.groupId === group.id && matches(tracker, displayName(group, $locale)))
        .sort((a, b) => (positions.get(a.id) ?? Infinity) - (positions.get(b.id) ?? Infinity) || a.id.localeCompare(b.id))}
      {@const expanded = openModules[group.id] ?? Boolean(query)}
      {#if trackers.length}
        <details open={expanded} class="catalogue-module">
          <summary onclick={(event) => {
            event.preventDefault();
            openModules[group.id] = !expanded;
          }}>{#if $iconStyle === 'line'}<Icon size={18} />{/if}<span>{displayName(group, $locale)}</span><small>{trackers.length}</small><ChevronDown size={16} /></summary>
          {#if group.id === 'travel'}
            <p class="journal-key">{t("Choose what to record manually. No location access. Compare with sleep, symptoms, food or habits in Insights → Patterns.", $locale)}</p>
          {/if}
{#if group.id === 'substances'}<p class="journal-key">{t("Prescribed medicines can be tracked under Medication & supplements.", $locale)}</p>{/if}
{#if group.id === 'abstinence'}<p class="journal-key">{t("Optional trackers for a personal abstinence goal. Between-meal eating can include an apple; salty snacks and sweets are separate. Legacy Snack-free means no snack occasions or salty snacks.", $locale)}</p>{/if}
{#if group.id === 'social'}<p class="journal-key">{t("Choose any contact types and contexts that apply. Every choice is optional and can be compared separately.", $locale)}</p>{/if}
{#if group.id === 'meals'}<p class="journal-key">{t("Fasting and juice cleanses are observations, not recommendations or claims of benefit.", $locale)}</p>{/if}
          <div class="catalogue-grid">
            {#each trackers as tracker (tracker.id)}
              {@const ItemIcon = trackerIcon(tracker)}
              <button type="button" class="catalogue-choice" aria-pressed={tracker.enabled && !tracker.archived} disabled={tracker.archived}
                onclick={() => toggleTracker(tracker)}>
                <TrackerGlyph {tracker} size={17} /><span>{displayName(tracker, $locale)}</span>
                {#if tracker.archived}<small>{t("Archived", $locale)}</small>{:else}<i class="tracker-switch" aria-hidden="true"></i>{/if}
              </button>
            {/each}
          </div>
        </details>
      {/if}
    {/each}
    {/if}
  </section>

  <section class="settings-section" aria-label={t("Manage trackers", $locale)}>
    <h2>{t("Manage trackers", $locale)}</h2>
    {#if config}
    {#if !managed.length}<p>{t("Choose trackers from the catalogue to add them to Today.", $locale)}</p>{/if}
    {#each config.groups as group (group.id)}
      {@const trackers = managed.filter(({ groupId }) => groupId === group.id).sort(sortTrackers)}
      {#if trackers.length}
        <h3 class="settings-group-name">{displayName(group, $locale)}</h3>
        <ul class="plain-list settings-list">
          {#each trackers as tracker (tracker.id)}
            {@const Icon = trackerIcon(tracker)}
            {@const peers = trackers.filter((item) => item.enabled && !item.archived && item.pinned === tracker.pinned)}
            {@const index = peers.findIndex(({ id }) => id === tracker.id)}
            <li>
              <div class="manage-row">
                <TrackerGlyph {tracker} size={18} />
                <span class="manage-name">{displayName(tracker, $locale)}
                  {#if tracker.archived}<small>{t("Archived", $locale)}</small>{:else if !tracker.enabled}<small>{t("Disabled", $locale)}</small>{/if}
                </span>
                {#if tracker.archived}
                  <button type="button" aria-label={t("Restore ", $locale) + displayName(tracker, $locale)} onclick={() => update(tracker.id, { archived: false })}>{t("Restore", $locale)}</button>
                {:else}
                  <button class="icon-button favourite" type="button" aria-label={t("Favourite ", $locale) + displayName(tracker, $locale)}
                    aria-pressed={tracker.pinned} onclick={() => update(tracker.id, { pinned: !tracker.pinned })}>
                    <Star size={19} fill={tracker.pinned ? 'currentColor' : 'none'} />
                  </button>
                  <button class="icon-button" type="button" aria-label={t("Actions for ", $locale) + displayName(tracker, $locale)} aria-expanded={menu === tracker.id}
                    onclick={() => { menu = menu === tracker.id ? undefined : tracker.id; }}><Ellipsis size={20} /></button>
                {/if}
              </div>
              {#if menu === tracker.id && !tracker.archived}
                <div class="actions tracker-actions">
                  <button type="button" aria-label={t("Edit ", $locale) + displayName(tracker, $locale)} onclick={() => { editor = tracker.id; }}>{t("Edit", $locale)}</button>
                  <button type="button" aria-label={(tracker.enabled ? t("Disable ", $locale) : t("Enable ", $locale)) + displayName(tracker, $locale)}
                    onclick={() => { menu = undefined; void update(tracker.id, { enabled: !tracker.enabled }); }}>
                    {tracker.enabled ? t("Disable", $locale) : t("Enable", $locale)}
                  </button>
                  <button type="button" aria-label={t("Archive ", $locale) + displayName(tracker, $locale)}
                    onclick={() => { menu = undefined; void update(tracker.id, { archived: true, enabled: false }); }}>{t("Archive", $locale)}</button>
                  {#if index >= 0}
                    <button class="icon-button" type="button" disabled={index === 0} onclick={() => write(() => moveTracker(tracker.id, -1))}
                      aria-label={t("Move ", $locale) + displayName(tracker, $locale) + t(" up", $locale)}><ArrowUp size={17} /></button>
                    <button class="icon-button" type="button" disabled={index === peers.length - 1} onclick={() => write(() => moveTracker(tracker.id, 1))}
                      aria-label={t("Move ", $locale) + displayName(tracker, $locale) + t(" down", $locale)}><ArrowDown size={17} /></button>
                  {/if}
                </div>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    {/each}
    {:else if !error}<p>{t("Loading tracker settings…", $locale)}</p>{/if}
  </section>

  <section class="settings-section" id="preferences">
  <h2>{t("Preferences", $locale)}</h2>
  {@render children()}
  {#if config}
  <details class="group-settings">
    <summary>{t("Tracker groups", $locale)} <ChevronDown size={17} /></summary>
    <form class="actions" onsubmit={addGroup}>
      <label>{t("New group name", $locale)} <input required maxlength="60" bind:value={groupName} /></label>
      <button type="submit"><Plus size={16} /> {t("Add group", $locale)}</button>
    </form>
    <ul class="plain-list settings-list">
      {#each config.groups as group, index (group.id)}
        <li class="manage-row">
          <span class="manage-name">{displayName(group, $locale)}</span>
          <button class="icon-button" type="button" disabled={trackerGroups.some(g=>g.id===group.id) || index===0 || trackerGroups.some(g=>g.id===config?.groups[index-1]?.id)} onclick={() => write(() => moveGroup(group.id, -1))}
            aria-label={t("Move group ", $locale) + displayName(group, $locale) + t(" up", $locale)}><ArrowUp size={17} /></button>
          <button class="icon-button" type="button" disabled={trackerGroups.some(g=>g.id===group.id) || index===(config?.groups.length??0)-1 || trackerGroups.some(g=>g.id===config?.groups[index+1]?.id)} onclick={() => write(() => moveGroup(group.id, 1))}
            aria-label={t("Move group ", $locale) + displayName(group, $locale) + t(" down", $locale)}><ArrowDown size={17} /></button>
        </li>
      {/each}
    </ul>
  </details>
  {/if}
  </section>
  {#if editor && config}
    {#key editor}
      <Sheet title={editor === 'new' ? t("New tracker", $locale) : t("Edit tracker", $locale)} close={() => { editor = undefined; }}>
        {#if error}<p role="alert">{t(error, $locale)}</p>{/if}
        <TrackerEditor tracker={config.trackers.find(({ id }) => id === editor)} groups={config.groups} inputLocked={config.lockedInputs.has(editor)} {save}
          cancel={() => { editor = undefined; }} />
      </Sheet>
    {/key}
  {/if}

{#if setup}<Sheet title={displayName(setup, $locale)} close={() => { setup = undefined; }}><WaterSetup tracker={setup} close={() => { setup = undefined; }} /></Sheet>{/if}
