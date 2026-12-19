<script lang="ts">
  import { locale, translate as t } from '$lib/i18n';
  import type { ObservationState } from '$lib/domain/trackers';
  import { Check, X } from './icons';

  let { name, state, answer, describedBy, yesLabel='Yes', noLabel='No' }: {
    name: string;
    state?: ObservationState;
    answer: (value: 'positive' | 'negative') => void;
    describedBy?: string;
    yesLabel?: string;
    noLabel?: string;
  } = $props();
</script>

<div class="answer-pair">
  {#each ['positive', 'negative'] as value}
    {@const label = t(value === 'positive' ? yesLabel : noLabel, $locale)}
    <button type="button" aria-label={label + ': ' + name} aria-pressed={state === value}
      aria-describedby={describedBy} onclick={() => answer(value === 'positive' ? 'positive' : 'negative')}>
      {#if value === 'positive'}<Check size={18} strokeWidth={state === value ? 3 : 1.5} />{:else}<X size={18} strokeWidth={state === value ? 3 : 1.5} />{/if}<span class="sr-only">{t(label, $locale)}</span>
    </button>
  {/each}
</div>
