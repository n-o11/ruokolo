<script lang="ts">
  import { untrack } from 'svelte';
  import { liveQuery } from 'dexie';
  import { db } from '$lib/data/database';
  import { logPlants } from '$lib/data/plants';
  import { plantLogTrackerId } from '$lib/domain/plants';
  import { parseLocalDate, type LocalDate } from '$lib/domain/local-date';
  import type { LogEntry } from '$lib/domain/trackers';
  import type { Undo } from '$lib/data/logging';
  import PlantPicker from './PlantPicker.svelte';

  let { today, initialDate, entry, close }: {
    today: LocalDate; initialDate?: LocalDate; entry?: LogEntry; close: () => void;
  } = $props();
  let date = $state<string>(untrack(() => entry?.date ?? initialDate ?? today));
  let plantIds = $state<string[]>(untrack(() => [...entry?.plantIds ?? []]));
  let logged = $state<string[]>([]);
  let message = $state('');
  let saving = $state(false);
  let undo = $state<Undo>();

  $effect(() => {
    if (entry || !date) return;
    const day = date;
    const subscription = liveQuery(() => db.logEntries.where('[trackerId+date]')
      .equals([plantLogTrackerId, day]).toArray()).subscribe({
        next: rows => { logged = rows.flatMap(row => row.state === 'positive' ? row.plantIds ?? [] : []); },
        error: () => { message = 'Could not read entries for this day.'; }
      });
    return () => subscription.unsubscribe();
  });

  async function add(ids: string[], product = '') {
    const day = parseLocalDate(date);
    if (day > today) throw new Error('Choose today or a past date.');
    saving = true;
    try {
      const reverse = await logPlants(day, ids, entry?.id, product);
      if (entry) { close(); return; }
      if (reverse) undo = reverse;
      message = reverse ? 'Added to ' + day : 'Already logged on ' + day;
    } finally { saving = false; }
  }

  async function reverse() {
    if (!undo || saving) return;
    saving = true;
    try {
      message = await undo() ? 'Addition undone.' : 'The record has changed.';
      undo = undefined;
    } catch { message = 'Could not undo. Try again.'; }
    finally { saving = false; }
  }
</script>

{#if entry}
  <PlantPicker bind:selected={plantIds} />
  <div class="actions">
    <button type="button" class="primary" disabled={!plantIds.length || saving}
      onclick={() => add(plantIds).catch(error => { message = error.message; })}>Save plants</button>
    <button type="button" disabled={saving} onclick={close}>Cancel</button>
  </div>
{:else}
  <div class="actions plant-date">
    <input aria-label="Entry date" type="date" min="0001-01-01" max={today} value={date} disabled={saving}
      onchange={({ currentTarget }) => {
        if (currentTarget.value && currentTarget.validity.valid) {
          date = currentTarget.value;
          message = '';
          undo = undefined;
        } else currentTarget.value = date;
      }} />
  </div>
{/if}
{#if message}
  <div class="actions"><span role="status">{message}</span>
    {#if undo}<button type="button" class="text-button" onclick={reverse} disabled={saving}>Undo</button>{/if}
  </div>
{/if}
{#if !entry}
  {#key date}<PlantPicker selected={logged} log={add} />{/key}
  <p class="journal-key">Tap a food to log it immediately.</p>
{/if}
