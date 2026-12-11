<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { DayDetails } from '$lib/domain/daily';
  import type { LocalDate } from '$lib/domain/local-date';
  import { db } from '$lib/data/database';

  let { date, details, children }: { date: LocalDate; details?: DayDetails; children?: Snippet } = $props();
  let draft = $state<string>();
  let status = $state('');
  let error = $state('');
  let busy = $state(false);
  let note = $derived(draft ?? details?.note ?? '');

  async function save(patch: Partial<Omit<DayDetails, 'date'>>, message: string) {
    if (busy) return;
    busy = true;
    error = '';
    status = '';
    try {
      await db.updateDay(date, patch);
      status = message;
    } catch {
      error = 'Day details could not be saved. Try again.';
    } finally {
      busy = false;
    }
  }
</script>

<details class="day-notes">
  <summary>Review day {#if details?.reviewed}<span>Reviewed</span>{/if}</summary>
  <form onsubmit={(event) => {
    event.preventDefault();
    void save({ note }, 'Day note saved.');
  }}>
    <label class="sr-only" for="day-note">Day note</label>
    <textarea id="day-note" rows="3" maxlength="4000" value={note}
      oninput={(event) => { draft = event.currentTarget.value; status = ''; }}></textarea>
    <div class="actions">
      <button type="submit" disabled={busy || note === (details?.note ?? '')}>Save day note</button>
      <button type="button" disabled={busy} onclick={() =>
        save({ reviewed: !details?.reviewed }, details?.reviewed ? 'Day reopened.' : 'Day marked as reviewed.')}>
        {details?.reviewed ? 'Reopen day' : 'Finish day'}
      </button>
      {#if details?.reviewed}<span>Reviewed</span>{/if}
    </div>
  </form>
  {@render children?.()}
  {#if status}<p role="status">{status}</p>{/if}
  {#if error}<p role="alert">{error}</p>{/if}
</details>
