<script lang="ts">
  import type { ObservationState } from '$lib/domain/trackers';
  import { Check } from './icons';

  let { name, state, answer, describedBy }: {
    name: string;
    state?: ObservationState;
    answer: (value: 'positive' | 'negative') => void;
    describedBy?: string;
  } = $props();
</script>

<div class="answer-pair">
  {#each ['positive', 'negative'] as value}
    {@const label = value === 'positive' ? 'Yes' : 'No'}
    <button type="button" aria-label={label + ': ' + name} aria-pressed={state === value}
      aria-describedby={describedBy} onclick={() => answer(value === 'positive' ? 'positive' : 'negative')}>
      {#if state === value}<Check size={15} strokeWidth={2.5} />{/if}{label}
    </button>
  {/each}
</div>
