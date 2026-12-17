<script lang="ts">
  import { locale, translate as t } from '$lib/i18n';
  let { color }: { color?: string } = $props();
  const entries = [
    { state: 'positive', mark: '✓', label: 'Yes' },
    { state: 'negative', mark: '✕', label: 'No' },
    { state: 'unknown', mark: '?', label: 'Unknown' },
    { state: 'missing', mark: '—', label: 'Not recorded' },
    { state: 'conflict', mark: '±', label: 'Conflict' },
    { state: 'future', mark: '◌', label: 'Future' }
  ];
</script>

<ul class="day-legend plain-list" aria-label={t("Calendar legend", $locale)}>
  {#each entries as { state, mark, label } (state)}
    {#if state !== 'conflict'}
    <li><span class="day-mark" data-state={state} style:--tracker-colour={color} aria-hidden="true">{mark}</span> {t(label, $locale)}</li>
    {/if}
  {/each}
</ul>
