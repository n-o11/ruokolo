<script lang="ts">
 import { convertUnit, unitDefinitions } from '$lib/domain/units';
  import { locale, translate as t } from '$lib/i18n';
  import { displayName } from '$lib/presentation';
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
  let fixed = $derived(inputLocked || predefined || Boolean(tracker?.goal));
  let score = $derived(kind === 'rating' || kind === 'severity');
  let repeatable = $derived(['presence', 'count', 'quantity', 'duration'].includes(kind));
  let compatibleUnits=$derived(unit.trim()?Object.keys(unitDefinitions).filter(candidate=>convertUnit(1,unit,candidate)!==undefined):[]);
  let hasUnit=$derived(['quantity','duration','count'].includes(kind));
  let displayUnit = $state('');
  let emoji = $state('');
  let color = $state('#51755b');
  let useColor = $state(false);
  let saving = $state(false);

  untrack(() => {
    displayUnit = tracker?.displayUnit ?? '';
    name = tracker ? displayName(tracker, $locale) : '';
    emoji = tracker?.emoji ?? '';
    groupId = tracker?.groupId ?? 'lifestyle';
    kind = tracker?.kind ?? 'presence';
    mode = tracker?.mode ?? (tracker ? defaultMode(tracker) : 'daily');
    simpleWater = tracker?.simpleWater ?? false;
    unit = tracker?.unit ?? '';
    labels = tracker && (tracker.kind === 'rating' || tracker.kind === 'severity') ? ratingLabels(tracker).map(label => predefined ? t(label, $locale) : label).join('\n') : '';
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
    const baseUnit = predefined ? tracker?.unit : unit;
    if(hasUnit && (displayUnit!==tracker?.displayUnit || baseUnit!==tracker?.unit) && displayUnit && baseUnit && convertUnit(1,baseUnit,displayUnit)===undefined) {error=t('Choose a compatible display unit.', $locale);return;}
    saving = true;
    try {
      await save({
        id: tracker?.id ?? crypto.randomUUID(),
        name: tracker && name.trim() === displayName(tracker, $locale) ? tracker.name : name.trim(), groupId, kind, displayUnit: hasUnit ? displayUnit || undefined : undefined, emoji: emoji.trim() || undefined, goal: tracker?.goal, sourceId: tracker?.sourceId,
        mode: fixed ? tracker?.mode : repeatable ? mode : 'daily',
        ...(simpleWater ? { simpleWater } : {}),
        unit: hasUnit ? (predefined ? tracker?.unit : unit.trim() || undefined) : undefined,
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
    {#if hasUnit}<label>{t("Display unit", $locale)}<select aria-label={t("Display unit",$locale)} bind:value={displayUnit}><option value="">{t("Default unit",$locale)}</option>{#each [...new Set([unit,...compatibleUnits,displayUnit].filter(Boolean))] as option}<option value={option}>{option}</option>{/each}</select></label>{/if}
    <label>{t("Custom emoji", $locale)} <input maxlength="16" bind:value={emoji} /></label>
    <label>{t("Name", $locale)} <input required maxlength="80" bind:value={name} /></label>
    <label>{t("Group", $locale)}
      <select bind:value={groupId}>
        {#each groups as group (group.id)}
          <option value={group.id}>{displayName(group, $locale)}</option>
        {/each}
      </select>
    </label>
    {#if tracker?.id === 'lifestyle:water-intake'}
      <label class="inline-field"><input type="checkbox" bind:checked={simpleWater} /> {t("Hide water quantity shortcuts in advanced mode", $locale)}</label>
    {/if}
    <label>{t("Tracking type", $locale)}
      <select bind:value={kind} disabled={fixed}>
        {#each Object.entries(trackerKinds) as [key, label] (key)}
          <option value={key}>{t(label, $locale)}</option>
        {/each}
      </select>
    </label>
    <label>{t("Entry mode", $locale)}
      <select bind:value={mode} disabled={fixed || !repeatable}>
        <option value="daily">{t("Daily observation", $locale)}</option>
        <option value="repeat">{t("Daily observation and repeat events", $locale)}</option>
      </select>
    </label>
    {#if score}
      <label>{t("Scale labels (one per line)", $locale)} <textarea rows="4" maxlength="400" bind:value={labels} disabled={fixed}
        placeholder={kind === 'severity' ? t("Mild, Moderate, Severe", $locale) : t("Leave blank to use the default five levels", $locale)}></textarea></label>
    {:else if hasUnit}
      <label>{t("Default unit", $locale)} <input maxlength="24" placeholder={t("e.g. minutes", $locale)} bind:value={unit} disabled={predefined} /></label>
      {#if inputLocked && !predefined}<p class="log-detail">{t("The default unit applies to new entries. Saved values keep their units.", $locale)}</p>{/if}
    {/if}
    <label class="inline-field"><input type="checkbox" bind:checked={useColor} /> {t("Use a tracker colour", $locale)}</label>
    {#if useColor}
      <label>{t("Tracker colour", $locale)} <input type="color" bind:value={color} /></label>
    {/if}
  </div>
  {#if inputLocked && !predefined}<p class="log-detail">{t("This tracker has saved entries, linked challenges or saved patterns. Create a new tracker to use a different input type or scale.", $locale)}</p>{/if}
  {#if error}<p role="alert">{t(error, $locale)}</p>{/if}
  <div class="actions">
    <button class="primary" type="submit" disabled={saving}>{t("Save tracker", $locale)}</button>
    <button type="button" onclick={cancel}>{t("Cancel", $locale)}</button>
  </div>
</form>
