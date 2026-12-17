<script lang="ts">
  import { locale, translate as t } from '$lib/i18n';
  import { untrack } from 'svelte';
  import { get } from 'svelte/store';
  import { unitSystem } from '$lib/i18n';
  import { db } from '$lib/data/database';
  import type { TrackerDefinition } from '$lib/domain/trackers';
  let { tracker, previous, close }: { tracker: TrackerDefinition; previous?: TrackerDefinition; close: () => void } = $props();
  let mode = $state(untrack(() => previous?.goal ? 'goal' : previous && previous.kind !== 'presence' ? 'amount' : tracker.id === 'digital:recreational-screen-time' ? 'amount' : 'presence'));
  let amount = $state<number | undefined>(untrack(() => previous?.goal?.amount));
  let unit = $state(untrack(() => previous?.goal?.unit ?? previous?.displayUnit ?? previous?.unit ?? (tracker.id === 'lifestyle:walking' ? 'steps' : tracker.id === 'lifestyle:water-intake' ? get(unitSystem) === 'us' ? 'US fl oz' : 'L' : 'h')));
  let error = $state('');
  let busy = $state(false);
  let walking = $derived(tracker.id === 'lifestyle:walking');
  let water = $derived(tracker.id === 'lifestyle:water-intake');
  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (busy || (mode === 'goal' && (!amount || !Number.isFinite(amount) || amount <= 0))) return;
    if(walking && unit==='steps' && mode==='goal' && !Number.isInteger(amount))return;
    busy = true;
    try {
      await db.transaction('rw', db.trackers, db.settings, async () => {
        const current = await db.trackers.get(tracker.id) ?? tracker;
        if(previous) await db.trackers.update(previous.id,{enabled:false});
        if (mode === 'amount' && !walking) await db.trackers.put({ ...current, displayUnit: water ? unit : current.displayUnit, enabled: true });
        else {
          const id = mode === 'presence' ? (walking ? tracker.id : 'water:drank') : crypto.randomUUID();
          const name = mode === 'presence' ? (walking ? tracker.name : 'Drank water') : mode === 'amount' ? tracker.name : tracker.name + (water || walking ? ' ≥ ' : ' ≤ ') + amount + ' ' + unit;
          const existing = mode === 'presence' ? await db.trackers.get(id) : undefined;
          await db.trackers.put(existing ? { ...existing, enabled: true } : { ...tracker, id, name, emoji: previous?.emoji ?? tracker.emoji, color: previous?.color ?? tracker.color, pinned: previous?.pinned ?? tracker.pinned, sourceId: tracker.id, kind: mode === 'amount' ? (walking && unit === 'steps' ? 'count' : 'quantity') : 'presence', unit: mode === 'amount' ? unit : undefined, enabled: true,
            ...(mode === 'goal' ? { goal: { amount: amount!, unit, direction: water || walking ? 'minimum' : 'maximum', source: tracker.id } } : {}) });
        }
        await db.updatePreferences({ onboardingComplete: true });
      });
      close();
    } catch { error = 'The tracker could not be saved.'; }
    finally { busy = false; }
  }
</script>
<form class="editor" onsubmit={save}>
  <label>{t("Recording mode", $locale)}<select bind:value={mode}>
    {#if water || walking}<option value="presence">{t(walking ? "Simple Yes / No" : "Whether I drank water (Yes / No)", $locale)}</option>{/if}
    <option value="goal">{t("Personal daily target (Yes / No)", $locale)}</option>
    <option value="amount">{t("Actual amount", $locale)}</option>
  </select></label>
  {#if mode === 'goal'}
    <label>{t("Personal target", $locale)}<input type="number" min="0.000001" step="any" required bind:value={amount} /></label>
  {/if}
  {#if mode !== 'presence'}
    <label>{t("Unit", $locale)}<select aria-label={t("Unit", $locale)} bind:value={unit}>{#if walking}<option value="steps">{t("Steps", $locale)}</option><option value="km">km</option><option value="mi">mi</option>{:else if water}<option value="US fl oz">US fl oz</option><option value="L">L</option><option value="ml">{t("ml", $locale)}</option>{:else}<option value="h">h</option><option value="min">{t("min", $locale)}</option>{/if}</select></label>
    {#if mode === 'goal'}<p>{t('Earlier answers keep their original target when you change it.', $locale)}</p>{/if}
  {/if}
  {#if !water && !walking}<p>{t("Recreational screen time is separate from work and study. Record it manually.", $locale)}</p>{/if}
  <button class="primary" disabled={busy}>{t("Save tracker", $locale)}</button>
  {#if error}<p role="alert">{t(error, $locale)}</p>{/if}
</form>
