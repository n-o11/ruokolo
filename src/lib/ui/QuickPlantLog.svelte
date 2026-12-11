<script lang="ts">
  import { untrack } from 'svelte';
  import { logPlants } from '$lib/data/plants';
  import { parseLocalDate, type LocalDate } from '$lib/domain/local-date';
  import type { LogEntry } from '$lib/domain/trackers';
  import PlantPicker from './PlantPicker.svelte';

  let { today, initialDate, entry, close }: { today: LocalDate; initialDate?: LocalDate; entry?: LogEntry; close: () => void } = $props();
  let date = $state<string>(untrack(() => entry?.date ?? initialDate ?? today));
  let plantIds = $state<string[]>(untrack(() => [...entry?.plantIds ?? []]));
  let error = $state('');
  let saving = $state(false);

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (saving || !plantIds.length) return;
    saving = true;
    try {
      const day = parseLocalDate(date);
      if (day > today) throw new Error('Choose today or a past date.');
      await logPlants(day, plantIds, entry?.id);
      close();
    } catch (issue) { error = issue instanceof Error ? issue.message : 'Plants could not be saved.'; }
    finally { saving = false; }
  }
</script>

<form class="editor" onsubmit={save}>
  <PlantPicker bind:selected={plantIds} />
  {#if !entry}<details>
    <summary>Change date</summary>
    <label>Entry date <input type="date" required max={today} bind:value={date} /></label>
  </details>{/if}
  {#if error}<p role="alert">{error}</p>{/if}
  <div class="actions sheet-actions"><button class="primary" type="submit" disabled={!plantIds.length || saving}>Save plants</button></div>
</form>
