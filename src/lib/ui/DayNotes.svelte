<script lang="ts">
  import { locale, translate as t } from '$lib/i18n';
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
      <button class="text-button" onclick={() => { editing = true; }}><NotebookPen size={17} />{details?.note ? t("Edit note", $locale) : t("Add note", $locale)}</button>
    {/if}

  </div>
  {#if editing}
    <form onsubmit={(e) => { e.preventDefault(); void save({ note }, 'Day note saved.'); }}>
      <textarea aria-label={t("Day note", $locale)} rows="3" maxlength="4000" value={note} oninput={e => { draft = e.currentTarget.value; }}></textarea>
      <div class="actions">
        <button type="submit" class="primary" disabled={busy || note === (details?.note ?? '')}>{t("Save day note", $locale)}</button>
        <button type="button" disabled={busy} onclick={() => { editing = false; draft = undefined; }}>{t("Cancel", $locale)}</button>
      </div>
    </form>
  {:else if details?.note}<p class="day-copy">{details.note}</p>{/if}
  <span class="sr-only" role="status">{t(status, $locale)}</span>
  {#if error}<p role="alert">{t(error, $locale)}</p>{/if}
</div>
