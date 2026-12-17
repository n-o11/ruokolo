<script lang="ts">
  import { locale, translate as t } from '$lib/i18n';
  import { onMount } from 'svelte';
  import { liveQuery } from 'dexie';
  import { readPlants } from '$lib/data/plants';
  import type { History } from '$lib/domain/analytics';
  import { bundledPlants, plantCategories, plantDiversity, type Plant } from '$lib/domain/plants';
  import type { DateRange } from '$lib/domain/periods';

  let { history, range }: { history: History; range: DateRange } = $props();
  let plants = $state<Plant[]>(bundledPlants);
  let entries = $derived(plantDiversity(history, plants, range));
  onMount(() => {
    const subscription = liveQuery(readPlants).subscribe({
      next: (value) => { plants = value.plants; },
      error: () => { plants = bundledPlants; }
    });
    return () => subscription.unsubscribe();
  });
</script>

{#if entries.length}
  <section class="journal-panel">
    <h2>{t("Plant diversity", $locale)}</h2>
    <p>{entries.length} {entries.length === 1 ? t("distinct source", $locale) : t("distinct sources", $locale)} {t("in this period.", $locale)}</p>
    <ul class="plain-list plant-selection">
      {#each plantCategories as category}
        {@const count = entries.filter(({ plant }) => plant.category === category).length}
        {#if count}<li>{category}: {count}</li>{/if}
      {/each}
    </ul>
  </section>
{/if}
