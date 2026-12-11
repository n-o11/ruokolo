<script lang="ts">
  import { displayNumber, type ValueSummary } from '$lib/domain/analytics';
  let { values, compact = false }: { values: ValueSummary[]; compact?: boolean } = $props();
</script>

{#if values.length}
  <ul class="value-metrics plain-list">
    {#each values as value (value.source + ':' + value.measure + ':' + value.unit)}
      <li>
        <strong>{value.source} · {value.measure} ({value.unit || 'unit unspecified'})</strong>
        <span>
          {value.measure !== 'rating' && value.measure !== 'severity' ? 'Total ' + displayNumber(value.total) + ' · ' : ''}
          Average {displayNumber(value.average)}
          {#if !compact} · Min {displayNumber(value.min)} · Max {displayNumber(value.max)}{/if}
          · {value.samples} {value.samples === 1 ? 'value' : 'values'}
        </span>
      </li>
    {/each}
  </ul>
{/if}
