<script lang="ts">
  import { untrack } from 'svelte';
  import { ratingLabels } from '$lib/domain/tracker-input';
  import { defaultMode } from '$lib/domain/daily';
  import type { TrackerGroup } from '$lib/domain/daily';
  import { trackerKinds, type TrackerDefinition, type TrackerKind } from '$lib/domain/trackers';

  let { tracker, groups, inputLocked = false, save, cancel }: {
    tracker?: TrackerDefinition;
    groups: TrackerGroup[];
    inputLocked?: boolean;
    save: (tracker: TrackerDefinition) => Promise<void>;
    cancel: () => void;
  } = $props();

  // The parent keys the editor by tracker identity so its draft stays local.
  let name = $state('');
  let groupId = $state('lifestyle');
  let kind = $state<TrackerKind>('presence');
  let mode = $state<'daily' | 'repeat'>('daily');
  let simpleWater = $state(false);
  let unit = $state('');
  let labels = $state('');
  let error = $state('');
  let predefined = $derived(Boolean(tracker?.id.includes(':')));
  let fixed = $derived(inputLocked || predefined);
  let score = $derived(kind === 'rating' || kind === 'severity');
  let repeatable = $derived(['presence', 'count', 'quantity', 'duration'].includes(kind));
  let color = $state('#51755b');
  let useColor = $state(false);
  let saving = $state(false);

  untrack(() => {
    name = tracker?.name ?? '';
    groupId = tracker?.groupId ?? 'lifestyle';
    kind = tracker?.kind ?? 'presence';
    mode = tracker?.mode ?? (tracker ? defaultMode(tracker) : 'daily');
    simpleWater = tracker?.simpleWater ?? false;
    unit = tracker?.unit ?? '';
    labels = tracker && (tracker.kind === 'rating' || tracker.kind === 'severity') ? ratingLabels(tracker).join('\n') : '';
    color = tracker?.color ?? '#51755b';
    useColor = Boolean(tracker?.color);
  });

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!name.trim() || saving) return;
    const entries = labels.split('\n').map((label) => label.trim()).filter(Boolean);
    error = '';
    if (!fixed && score && labels.trim() && (entries.length < 2 || entries.length > 10 || new Set(entries).size !== entries.length)) {
      error = 'Enter 2 to 10 different labels, one per line.';
      return;
    }
    saving = true;
    try {
      await save({
        id: tracker?.id ?? crypto.randomUUID(),
        name: name.trim(), groupId, kind,
        mode: fixed ? tracker?.mode : repeatable ? mode : 'daily',
        ...(simpleWater ? { simpleWater } : {}),
        unit: predefined ? tracker?.unit : unit.trim() || undefined,
        labels: fixed ? tracker?.labels : score && entries.length ? entries : undefined,
        color: useColor ? color : undefined,
        order: tracker?.groupId === groupId ? tracker.order : Number.MAX_SAFE_INTEGER,
        pinned: tracker?.pinned ?? false,
        enabled: tracker?.enabled ?? true,
        archived: tracker?.archived ?? false
      });
    } finally {
      saving = false;
    }
  }
</script>

<form class="editor tracker-editor" onsubmit={submit}>
  <div class="field-grid">
    <label>Name <input required maxlength="80" bind:value={name} /></label>
    <label>Group
      <select bind:value={groupId}>
        {#each groups as group (group.id)}
          <option value={group.id}>{group.name}</option>
        {/each}
      </select>
    </label>
    {#if tracker?.id === 'lifestyle:water-intake'}
      <label class="inline-field"><input type="checkbox" bind:checked={simpleWater} /> Hide water quantity shortcuts in advanced mode</label>
    {/if}
    <label>Tracking type
      <select bind:value={kind} disabled={fixed}>
        {#each Object.entries(trackerKinds) as [key, label] (key)}
          <option value={key}>{label}</option>
        {/each}
      </select>
    </label>
    <label>Entry mode
      <select bind:value={mode} disabled={fixed || !repeatable}>
        <option value="daily">Daily observation</option>
        <option value="repeat">Daily observation and repeat events</option>
      </select>
    </label>
    {#if score}
      <label>Scale labels (one per line) <textarea rows="4" maxlength="400" bind:value={labels} disabled={fixed}
        placeholder={kind === 'severity' ? 'Mild, Moderate, Severe' : 'Leave blank to use the default five levels'}></textarea></label>
    {:else if ['duration', 'quantity', 'count', 'presence'].includes(kind)}
      <label>Default unit <input maxlength="24" placeholder="e.g. minutes" bind:value={unit} disabled={predefined} /></label>
      {#if inputLocked && !predefined}<p class="log-detail">The default unit applies to new entries. Saved values keep their units.</p>{/if}
    {/if}
    <label class="inline-field"><input type="checkbox" bind:checked={useColor} /> Use a tracker colour</label>
    {#if useColor}
      <label>Tracker colour <input type="color" bind:value={color} /></label>
    {/if}
  </div>
  {#if inputLocked && !predefined}<p class="log-detail">This tracker has saved entries, linked challenges or saved patterns. Create a new tracker to use a different input type or scale.</p>{/if}
  {#if error}<p role="alert">{error}</p>{/if}
  <div class="actions">
    <button class="primary" type="submit" disabled={saving}>Save tracker</button>
    <button type="button" onclick={cancel}>Cancel</button>
  </div>
</form>
