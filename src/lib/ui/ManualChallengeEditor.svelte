<script lang="ts">
  import { untrack } from 'svelte';
  import { saveManualProgress } from '$lib/data/challenges';
  import { manualRecordedAmount, type Challenge, type ChallengePeriod, type ManualProgress } from '$lib/domain/challenges';
  import { parseLocalDate, type LocalDate } from '$lib/domain/local-date';

  let { challenge, period, date, today, records, close, fixedDate = false }: {
    challenge: Challenge; period: ChallengePeriod; date: LocalDate; today: LocalDate;
    records: Map<LocalDate, ManualProgress>; close: () => void; fixedDate?: boolean;
  } = $props();
  let selected = $state<string>(untrack(() => date));
  let observationState = $state<ManualProgress['state']>('positive');
  let amount = $state<number | undefined>();
  let items = $state('');
  let error = $state('');
  let busy = $state(false);
  let rule = $derived(period.rules);
  let numeric = $derived(['events', 'quantity', 'minimum'].includes(rule.kind) ||
    (rule.kind === 'limit' && rule.limitBasis !== 'days'));

  function load(value: string) {
    let record: ManualProgress | undefined;
    try { record = records.get(parseLocalDate(value)); } catch { /* date is still being edited */ }
    observationState = record?.state ?? 'positive';
    amount = manualRecordedAmount(record, rule);
    items = record?.items?.join(', ') ?? '';
  }
  untrack(() => load(date));

  async function persist(clear = false) {
    if (busy) return;
    busy = true;
    error = '';
    try {
      const day = parseLocalDate(selected);
      if (!clear && observationState === 'positive' && numeric &&
        (amount === undefined || !Number.isFinite(amount) || amount < 0 ||
          ((rule.kind === 'events' || rule.limitBasis === 'events') && !Number.isInteger(amount)))) {
        throw new Error('Enter a valid recorded value.');
      }
      await saveManualProgress(challenge.id, day, today, clear ? undefined : {
        state: observationState, amount: observationState === 'positive' && numeric ? amount : undefined,
        unit: observationState === 'positive' && numeric ? rule.unit : undefined,
        metric: observationState === 'positive' && numeric ? (rule.kind === 'events' || rule.limitBasis === 'events' ? 'events' : 'measurement') : undefined,
        items: observationState === 'positive' && rule.kind === 'unique' ? [...new Set(items.split(',').map((item) => item.trim()).filter(Boolean))] : undefined
      });
      close();
    } catch (issue) {
      error = issue instanceof Error ? issue.message : 'Progress could not be saved.';
    } finally { busy = false; }
  }
</script>

<form class="editor" onsubmit={(event) => { event.preventDefault(); void persist(); }}>
  <div class="field-grid">
    <label>Progress date <input type="date" required min={period.start} max={period.end && period.end < today ? period.end : today}
      bind:value={selected} readonly={fixedDate} onchange={(event) => load(event.currentTarget.value)} /></label>
    <label>Observation
      <select bind:value={observationState}>
        <option value="positive">{rule.kind === 'abstinence' ? 'Confirmed abstinence' : rule.kind === 'limit' ? 'Recorded consumption' : 'Yes'}</option>
        <option value="negative">{rule.kind === 'abstinence' ? 'Did not abstain' : rule.kind === 'limit' ? 'Confirmed no consumption' : 'No'}</option>
        <option value="unknown">Unknown</option>
      </select>
    </label>
    {#if observationState === 'positive' && numeric}
      <label>{rule.kind === 'events' || rule.limitBasis === 'events' ? 'Event count' : 'Amount (' + rule.unit + ')'}
        <input type="number" required min="0" step={rule.kind === 'events' || rule.limitBasis === 'events' ? '1' : 'any'} bind:value={amount} />
      </label>
    {:else if observationState === 'positive' && rule.kind === 'unique'}
      <label>Items (comma separated) <input maxlength="600" bind:value={items} /></label>
    {/if}
  </div>
  {#if error}<p role="alert">{error}</p>{/if}
  <div class="actions sheet-actions">
    <button type="submit" class="primary" disabled={busy}>Save progress</button>
    <button type="button" disabled={busy || !selected} onclick={() => persist(true)}>Clear entry</button>
  </div>
</form>
