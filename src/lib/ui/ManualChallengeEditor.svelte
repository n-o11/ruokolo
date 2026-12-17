<script lang="ts">
  import { locale, translate as t } from '$lib/i18n';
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
      error = issue instanceof Error ? issue.message : t("Progress could not be saved.", $locale);
    } finally { busy = false; }
  }
</script>

<form class="editor" onsubmit={(event) => { event.preventDefault(); void persist(); }}>
  <div class="field-grid">
    <label>{t("Progress date", $locale)} <input type="date" required min={period.start} max={period.end && period.end < today ? period.end : today}
      bind:value={selected} readonly={fixedDate} onchange={(event) => load(event.currentTarget.value)} /></label>
    <label>{t("Observation", $locale)}
      <select bind:value={observationState}>
        <option value="positive">{rule.kind === 'abstinence' ? t("Confirmed abstinence", $locale) : rule.kind === 'limit' ? t("Recorded consumption", $locale) : t("Yes", $locale)}</option>
        <option value="negative">{rule.kind === 'abstinence' ? t("Did not abstain", $locale) : rule.kind === 'limit' ? t("Confirmed no consumption", $locale) : t("No", $locale)}</option>
        <option value="unknown">{t("Unknown", $locale)}</option>
      </select>
    </label>
    {#if observationState === 'positive' && numeric}
      <label>{rule.kind === 'events' || rule.limitBasis === 'events' ? t("Event count", $locale) : t("Amount (", $locale) + rule.unit + ')'}
        <input type="number" required min="0" step={rule.kind === 'events' || rule.limitBasis === 'events' ? '1' : 'any'} bind:value={amount} />
      </label>
    {:else if observationState === 'positive' && rule.kind === 'unique'}
      <label>{t("Items (comma separated)", $locale)} <input maxlength="600" bind:value={items} /></label>
    {/if}
  </div>
  {#if error}<p role="alert">{t(error, $locale)}</p>{/if}
  <div class="actions sheet-actions">
    <button type="submit" class="primary" disabled={busy}>{t("Save progress", $locale)}</button>
    <button type="button" disabled={busy || !selected} onclick={() => persist(true)}>{t("Clear entry", $locale)}</button>
  </div>
</form>
