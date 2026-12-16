<script lang="ts">
  import { NotebookPen, Check } from './icons';
  import type { DayDetails } from '$lib/domain/daily';
  import type { LocalDate } from '$lib/domain/local-date';
  import { db } from '$lib/data/database';

  let { date, details, editing = $bindable() }: { date: LocalDate; details?: DayDetails; editing: boolean } = $props();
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
      if ('note' in patch) { editing = false; draft = undefined; }
    } catch {
      error = 'Day details could not be saved. Try again.';
    } finally {
      busy = false;
    }
  }
</script>

<div class="day-footer">
  <div class="actions">
    {#if !editing}
      <button class="text-button" onclick={() => { editing = true; }}><NotebookPen size={17} />{details?.note ? 'Edit note' : 'Add note'}</button>
    {/if}
    <button class="text-button" disabled={busy} aria-pressed={!!details?.reviewed}
      onclick={() => save({ reviewed: !details?.reviewed }, details?.reviewed ? 'Day reopened.' : 'Day marked as reviewed.')}>
      <Check size={17} />{details?.reviewed ? 'Reviewed · Reopen' : 'Mark reviewed'}
    </button>
  </div>
  {#if editing}
    <form onsubmit={(e) => { e.preventDefault(); void save({ note }, 'Day note saved.'); }}>
      <textarea aria-label="Day note" rows="3" maxlength="4000" value={note} oninput={e => { draft = e.currentTarget.value; }}></textarea>
      <div class="actions">
        <button type="submit" class="primary" disabled={busy || note === (details?.note ?? '')}>Save day note</button>
        <button type="button" disabled={busy} onclick={() => { editing = false; draft = undefined; }}>Cancel</button>
      </div>
    </form>
  {:else if details?.note}<p class="day-copy">{details.note}</p>{/if}
  <span class="sr-only" role="status">{status}</span>
  {#if error}<p role="alert">{error}</p>{/if}
</div>
