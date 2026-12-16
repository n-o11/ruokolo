<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { liveQuery } from 'dexie';
  import { ArrowDown, ArrowUp, ChevronDown, Ellipsis, Plus, Search, Shapes, Star } from './icons';
  import { db } from '$lib/data/database';
  import { lockedTrackerInputs, moveGroup, moveTracker, readConfiguration } from '$lib/data/configuration';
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
        'Tracker settings could not be saved. Try again.';
    }
  }

  function toggleTracker(tracker: TrackerDefinition) {
    return write(() => db.transaction('rw', db.trackers, db.settings, async () => {
      const current = await db.trackers.get(tracker.id) ?? tracker;
      if (current.archived) return;
      await db.trackers.put({ ...current, enabled: !current.enabled });
      if (!current.enabled) await db.updatePreferences({ onboardingComplete: true });
    }));
  }

  function update(id: string, patch: Partial<TrackerDefinition>) {
    return write(() => db.transaction('rw', db.trackers, db.settings, async () => {
      const tracker = config?.trackers.find((item) => item.id === id);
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
    return tracker.id !== plantLogTrackerId && (!query || (tracker.name + ' ' + group).toLowerCase().includes(query));
  }

  // Use catalogue order even when a new definition first moves into IndexedDB.
  const positions = new Map(defaultTrackers.map((tracker, index) => [tracker.id, index]));
  let managed = $derived(config?.trackers.filter((tracker) =>
    tracker.id !== plantLogTrackerId && (tracker.enabled || tracker.archived || !tracker.id.includes(':'))) ?? []);
</script>

{#if error}<p role="alert">{error}</p>{/if}
  <section class="settings-section" id="trackers">
    <header class="section-heading">
      <h2>My trackers <span class="count">{managed.filter((tracker) => tracker.enabled && !tracker.archived).length}</span></h2>
      <button class="primary" type="button" aria-label="Create custom tracker" disabled={!config} onclick={() => { editor = 'new'; }}>
        <Plus size={17} /> New tracker
      </button>
    </header>
  </section>

  <section class="settings-section" id="catalogue">
    <h2>Default tracker catalogue</h2>
    {#if config}
    <label class="catalogue-search">
      <Search size={19} /><span class="sr-only">Search trackers</span>
      <input type="search" placeholder="Search trackers" bind:value={search} oninput={() => { openModules = {}; }} />
    </label>
    {#if query && !trackerGroups.some((group) => config?.trackers.some((tracker) => tracker.id.startsWith(group.id + ':') && matches(tracker, group.name)))}
      <p>No trackers match your search.</p>
    {/if}
    {#each trackerGroups as group (group.id)}
      {@const Icon = groupIcons[group.id] ?? Shapes}
      {@const trackers = config.trackers.filter((tracker) => tracker.id.startsWith(group.id + ':') && matches(tracker, group.name))
        .sort((a, b) => (positions.get(a.id) ?? Infinity) - (positions.get(b.id) ?? Infinity) || a.id.localeCompare(b.id))}
      {@const expanded = openModules[group.id] ?? Boolean(query)}
      {#if trackers.length}
        <details open={expanded} class="catalogue-module">
          <summary onclick={(event) => {
            event.preventDefault();
            openModules[group.id] = !expanded;
          }}><Icon size={18} /><span>{group.name}</span><small>{trackers.length}</small><ChevronDown size={16} /></summary>
          {#if group.id === 'travel'}
            <p class="journal-key">Choose what to record manually. No location access. Compare with sleep, symptoms, food or habits in Insights → Patterns.</p>
          {/if}
          <div class="catalogue-grid">
            {#each trackers as tracker (tracker.id)}
              {@const ItemIcon = trackerIcon(tracker)}
              <button type="button" class="catalogue-choice" aria-pressed={tracker.enabled && !tracker.archived} disabled={tracker.archived}
                onclick={() => toggleTracker(tracker)}>
                <ItemIcon size={17} /><span>{tracker.name}</span>
                {#if tracker.archived}<small>Archived</small>{:else}<i class="tracker-switch" aria-hidden="true"></i>{/if}
              </button>
            {/each}
          </div>
        </details>
      {/if}
    {/each}
    {/if}
  </section>

  <section class="settings-section" aria-label="Manage trackers">
    <h2>Manage trackers</h2>
    {#if config}
    {#if !managed.length}<p>Choose trackers from the catalogue to add them to Today.</p>{/if}
    {#each config.groups as group (group.id)}
      {@const trackers = managed.filter(({ groupId }) => groupId === group.id).sort(sortTrackers)}
      {#if trackers.length}
        <h3 class="settings-group-name">{group.name}</h3>
        <ul class="plain-list settings-list">
          {#each trackers as tracker (tracker.id)}
            {@const Icon = trackerIcon(tracker)}
            {@const peers = trackers.filter((item) => item.enabled && !item.archived && item.pinned === tracker.pinned)}
            {@const index = peers.findIndex(({ id }) => id === tracker.id)}
            <li>
              <div class="manage-row">
                <Icon size={18} />
                <span class="manage-name">{tracker.name}
                  {#if tracker.archived}<small>Archived</small>{:else if !tracker.enabled}<small>Disabled</small>{/if}
                </span>
                {#if tracker.archived}
                  <button type="button" aria-label={'Restore ' + tracker.name} onclick={() => update(tracker.id, { archived: false })}>Restore</button>
                {:else}
                  <button class="icon-button favourite" type="button" aria-label={'Favourite ' + tracker.name}
                    aria-pressed={tracker.pinned} onclick={() => update(tracker.id, { pinned: !tracker.pinned })}>
                    <Star size={19} fill={tracker.pinned ? 'currentColor' : 'none'} />
                  </button>
                  <button class="icon-button" type="button" aria-label={'Actions for ' + tracker.name} aria-expanded={menu === tracker.id}
                    onclick={() => { menu = menu === tracker.id ? undefined : tracker.id; }}><Ellipsis size={20} /></button>
                {/if}
              </div>
              {#if menu === tracker.id && !tracker.archived}
                <div class="actions tracker-actions">
                  <button type="button" aria-label={'Edit ' + tracker.name} onclick={() => { editor = tracker.id; }}>Edit</button>
                  <button type="button" aria-label={(tracker.enabled ? 'Disable ' : 'Enable ') + tracker.name}
                    onclick={() => { menu = undefined; void update(tracker.id, { enabled: !tracker.enabled }); }}>
                    {tracker.enabled ? 'Disable' : 'Enable'}
                  </button>
                  <button type="button" aria-label={'Archive ' + tracker.name}
                    onclick={() => { menu = undefined; void update(tracker.id, { archived: true, enabled: false }); }}>Archive</button>
                  {#if index >= 0}
                    <button class="icon-button" type="button" disabled={index === 0} onclick={() => write(() => moveTracker(tracker.id, -1))}
                      aria-label={'Move ' + tracker.name + ' up'}><ArrowUp size={17} /></button>
                    <button class="icon-button" type="button" disabled={index === peers.length - 1} onclick={() => write(() => moveTracker(tracker.id, 1))}
                      aria-label={'Move ' + tracker.name + ' down'}><ArrowDown size={17} /></button>
                  {/if}
                </div>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    {/each}
    {:else if !error}<p>Loading tracker settings…</p>{/if}
  </section>

  <section class="settings-section" id="preferences">
  <h2>Preferences</h2>
  {@render children()}
  {#if config}
  <details class="group-settings">
    <summary>Tracker groups <ChevronDown size={17} /></summary>
    <form class="actions" onsubmit={addGroup}>
      <label>New group name <input required maxlength="60" bind:value={groupName} /></label>
      <button type="submit"><Plus size={16} /> Add group</button>
    </form>
    <ul class="plain-list settings-list">
      {#each config.groups as group, index (group.id)}
        <li class="manage-row">
          <span class="manage-name">{group.name}</span>
          <button class="icon-button" type="button" disabled={index === 0} onclick={() => write(() => moveGroup(group.id, -1))}
            aria-label={'Move group ' + group.name + ' up'}><ArrowUp size={17} /></button>
          <button class="icon-button" type="button" disabled={index === (config?.groups.length ?? 0) - 1} onclick={() => write(() => moveGroup(group.id, 1))}
            aria-label={'Move group ' + group.name + ' down'}><ArrowDown size={17} /></button>
        </li>
      {/each}
    </ul>
  </details>
  {/if}
  </section>
  {#if editor && config}
    {#key editor}
      <Sheet title={editor === 'new' ? 'New tracker' : 'Edit tracker'} close={() => { editor = undefined; }}>
        {#if error}<p role="alert">{error}</p>{/if}
        <TrackerEditor tracker={config.trackers.find(({ id }) => id === editor)} groups={config.groups} inputLocked={config.lockedInputs.has(editor)} {save}
          cancel={() => { editor = undefined; }} />
      </Sheet>
    {/key}
  {/if}
