<script lang="ts">
  let { color }: { color?: string } = $props();
  const entries = [
    { state: 'positive', mark: '●', label: 'Yes' },
    { state: 'negative', mark: '−', label: 'No' },
    { state: 'unknown', mark: '?', label: 'Unknown' },
    { state: 'missing', mark: '·', label: 'Not recorded' },
    { state: 'conflict', mark: '±', label: 'Conflict' },
    { state: 'future', mark: '◌', label: 'Future' }
  ];
</script>

<ul class="day-legend plain-list" aria-label="Calendar legend">
  {#each entries as { state, mark, label } (state)}
    <li><span class="day-mark" data-state={state} style:--tracker-colour={color} aria-hidden="true">{mark}</span> {label}</li>
  {/each}
</ul>
