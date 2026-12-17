<script lang="ts">
  import { locale, translate as t } from '$lib/i18n';
  import { displayNumber, type ValueSummary } from '$lib/domain/analytics';
  let { values, compact = false }: { values: ValueSummary[]; compact?: boolean } = $props();
</script>

{#if values.length}
  <ul class="value-metrics plain-list">
    {#each values as value (value.source + ':' + value.measure + ':' + value.unit)}
      <li>
        <strong>{t(value.source, $locale)} · {t(value.measure, $locale)} ({value.unit || t("unit unspecified", $locale)})</strong>
        <span>
          {value.measure !== 'rating' && value.measure !== 'severity' ? t("Total ", $locale) + displayNumber(value.total) + ' · ' : ''}
          {t("Average", $locale)} {displayNumber(value.average)}
          {#if !compact}{t("· Min", $locale)} {displayNumber(value.min)} {t("· Max", $locale)} {displayNumber(value.max)}{/if}
          · {value.samples} {value.samples === 1 ? t("value", $locale) : t("values", $locale)}
        </span>
      </li>
    {/each}
  </ul>
{/if}
