<script lang="ts">
  import { onMount } from 'svelte';
  import { liveQuery } from 'dexie';
  import { addCustomPlant, addPlantAlias, readPlantPicker, togglePlantFavourite } from '$lib/data/plants';
  import { Star } from './icons';
  import { bundledPlants, plantCategories, searchPlants, type PlantCategory } from '$lib/domain/plants';

  let { selected = $bindable<string[]>([]), name = '' }: { selected?: string[]; name?: string } = $props();
  let catalogue = $state<Awaited<ReturnType<typeof readPlantPicker>>>({ plants: bundledPlants, aliases: [], recent: [], favourites: [] });
  let query = $state('');
  let custom = $state('');
  let category = $state<PlantCategory>('Vegetables');
  let alias = $state('');
  let aliasTarget = $state('');
  let message = $state('');
  let busy = $state(false);
  let term = $derived(query.trim() || name.trim());
  let matches = $derived(term ? searchPlants(catalogue.plants, catalogue.aliases, term)
    .filter(({ plant }) => !selected.includes(plant.id)).slice(0, 8) : []);

  onMount(() => {
    const subscription = liveQuery(readPlantPicker).subscribe({
      next: (value) => { catalogue = value; },
      error: () => { message = 'Local plant catalogue could not be loaded.'; }
    });
    return () => subscription.unsubscribe();
  });

  function select(id: string) {
    selected = [...new Set([...selected, id])];
    query = '';
  }

  async function favourite(id: string) {
    try { await togglePlantFavourite(id); }
    catch { message = 'The favourite could not be saved.'; }
  }

  async function create() {
    if (busy) return;
    busy = true;
    try {
      select(await addCustomPlant(custom, category));
      custom = '';
      message = 'Custom plant added.';
    } catch (error) {
      message = error instanceof Error ? error.message : 'The plant could not be saved.';
    } finally { busy = false; }
  }

  async function mapAlias() {
    if (busy) return;
    busy = true;
    try {
      await addPlantAlias(alias, aliasTarget);
      alias = '';
      message = 'Alias saved.';
    } catch (error) {
      message = error instanceof Error ? error.message : 'The alias could not be saved.';
    } finally { busy = false; }
  }
</script>

<fieldset class="plant-picker">
  <legend>Plants eaten</legend>
  <label>Search plants <input type="search" bind:value={query} placeholder="e.g. oatmeal, tofu, basil" /></label>
  {#if matches.length}
    <ul class="plain-list plant-suggestions" aria-label="Plant suggestions">
      {#each matches as { plant, match } (plant.id)}
        <li class="plant-option"><button type="button" aria-label={'Add plant ' + plant.name} onclick={() => select(plant.id)}>
          {plant.name}<small>{match !== plant.name ? match + ' · ' : ''}{plant.category}</small>
        </button>{@render star(plant.id, plant.name)}</li>
      {/each}
    </ul>
  {:else if term && query}
    <p class="journal-key">No matches. Try another name or add a custom plant.</p>
  {/if}
  {#if !query.trim()}
    {#each [{ label: 'Favourite plants', ids: catalogue.favourites }, { label: 'Recently used plants', ids: catalogue.recent.filter((id) => !catalogue.favourites.includes(id)) }] as group (group.label)}
      {#if group.ids.length}
        <p class="journal-key">{group.label}</p>
        <ul class="plain-list plant-selection" aria-label={group.label}>
          {#each group.ids as id (id)}
            {@const plant = catalogue.plants.find((row) => row.id === id)}
            {#if plant && !selected.includes(id)}
              <li><button type="button" aria-label={'Select ' + plant.name + ' from ' + group.label} onclick={() => select(id)}>{plant.name}</button></li>
            {/if}
          {/each}
        </ul>
      {/if}
    {/each}
  {/if}
  {#if selected.length}
    <ul class="plain-list plant-selection" aria-label="Selected plants">
      {#each selected as id (id)}
        {@const label = catalogue.plants.find((plant) => plant.id === id)?.name ?? id}
        <li class="plant-option"><button type="button" aria-label={'Remove plant ' + label} onclick={() => { selected = selected.filter((item) => item !== id); }}>
          {label} ×</button>{@render star(id, label)}</li>
      {/each}
    </ul>
  {/if}
  <details class="journal-picker">
    <summary>Custom plants and aliases</summary>
    <div class="field-grid">
      <label>Custom plant name <input maxlength="80" bind:value={custom} /></label>
      <label>Plant category
        <select bind:value={category}>{#each plantCategories as option}<option value={option}>{option}</option>{/each}</select>
      </label>
    </div>
    <button type="button" disabled={!custom.trim() || busy} onclick={create}>Add custom plant</button>
    <div class="field-grid">
      <label>Alias <input maxlength="80" bind:value={alias} /></label>
      <label>Canonical plant
        <select bind:value={aliasTarget}>
          <option value="">Select a plant</option>
          {#each [...catalogue.plants].sort((a, b) => a.name.localeCompare(b.name)) as plant (plant.id)}
            <option value={plant.id}>{plant.name}</option>
          {/each}
        </select>
      </label>
    </div>
    <button type="button" disabled={!alias.trim() || !aliasTarget || busy} onclick={mapAlias}>Map alias</button>
    {#if message}<p role="status">{message}</p>{/if}
  </details>
</fieldset>

{#snippet star(id: string, label: string)}
  <button type="button" class="icon-button plant-star" aria-label={'Favourite plant ' + label}
    aria-pressed={catalogue.favourites.includes(id)} onclick={() => favourite(id)}>
    <Star size={16} fill={catalogue.favourites.includes(id) ? 'currentColor' : 'none'} />
  </button>
{/snippet}
