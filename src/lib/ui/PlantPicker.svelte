<script lang="ts">
  import { onMount } from 'svelte';
  import { liveQuery } from 'dexie';
  import { addCustomPlant, addPlantAlias, readPlantPicker, togglePlantFavourite } from '$lib/data/plants';
  import { Star } from './icons';
  import { bundledPlants, plantCategories, productChoices, lookupKey, searchPlants, type PlantCategory } from '$lib/domain/plants';

  let { selected = $bindable<string[]>([]), name = '', log }: { selected?: string[]; name?: string; log?: (ids: string[], product: string) => Promise<void> } = $props();
  let catalogue = $state<Awaited<ReturnType<typeof readPlantPicker>>>({ plants: bundledPlants, aliases: [], recent: [], favourites: [] });
  let query = $state('');
  let custom = $state('');
  let category = $state<PlantCategory>('Vegetables');
  let alias = $state('');
  let aliasTarget = $state('');
  let message = $state('');
  let busy = $state(false);
  let term = $derived(query.trim() || name.trim());
  let ready = $state(false);
  let customOpen = $state(false);
  let limit = $state(8);
  let ingredients = $state<string[]>([]);
  let choices = $derived(productChoices(term));
  let hits = $derived(searchPlants(catalogue.plants, catalogue.aliases, term));
  let matches = $derived(choices ? hits.filter(hit => !choices?.includes(hit.plant.id)) : hits);
  let product = $derived(term.trim());

  onMount(() => {
    const subscription = liveQuery(readPlantPicker).subscribe({
      next: (value) => { catalogue = value; ready = true; },
      error: () => { ready = false; message = 'Local plant catalogue could not be loaded.'; }
    });
    return () => subscription.unsubscribe();
  });

  async function choose(ids: string[], label = '') {
    if (busy || !ready) return;
    busy = true;
    message = '';
    const originalQuery = query;
    try {
      if (log) await log(ids, label);
      else selected = [...new Set([...selected, ...ids])];
      // A quick next search can arrive while IndexedDB is finishing the prior entry.
      if (query === originalQuery) {
        query = '';
        ingredients = [];
        limit = 8;
      }
    } catch (issue) {
      message = issue instanceof Error ? issue.message : 'Could not save. Try again.';
    } finally { busy = false; }
  }

  async function favourite(id: string) {
    try { await togglePlantFavourite(id); }
    catch { message = 'The favourite could not be saved.'; }
  }

  async function create() {
    if (busy) return;
    busy = true;
    try {
      const id = await addCustomPlant(custom, category);
      busy = false;
      await choose([id]);
      if (message) { message = 'Name saved. ' + message; return; }
      if (log) customOpen = false;
      custom = '';
      if (!log) message = 'Custom plant added.';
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

<div class="plant-picker">
  <label><span class="sr-only">Search plants</span>
    <input type="search" bind:value={query} placeholder="Search foods" disabled={!ready}
      oninput={() => { limit = 8; ingredients = []; message = ''; }} />
  </label>
  {#if !ready && !message}<p role="status">Loading foods…</p>{/if}
  {#if choices}
    <fieldset class="ingredients">
      <legend>Which ingredients did you have?</legend>
      {#each catalogue.plants.filter(p => choices?.includes(p.id)) as plant}
        <label class="inline-field"><input type="checkbox" value={plant.id} bind:group={ingredients}
          disabled={selected.includes(plant.id)} />{plant.name}{selected.includes(plant.id) ? ' · Already added' : ''}</label>
      {/each}
      <button type="button" class="primary" disabled={!ingredients.length || busy}
        onclick={() => choose(ingredients, product)}>Add ingredients</button>
    </fieldset>
  {/if}
  {#if matches.length}
    <ul class="plain-list plant-suggestions" aria-label="Plant suggestions">
      {#each matches.slice(0, limit) as { plant, match } (plant.id)}
        {@const isCocoa = plant.id === 'plant:cocoa' && lookupKey(match).includes('dark chocolate')}
        {@const chosen = selected.includes(plant.id)}
        <li class="plant-option">
          <button type="button" disabled={busy || chosen} aria-label={(chosen ? 'Already added ' : 'Add plant ') + plant.name + (isCocoa ? ' · Confirm 70% cocoa or higher' : '')}
            onclick={() => choose([plant.id], match === plant.name ? '' : match)}>
            {isCocoa ? 'Dark chocolate · Confirm 70% cocoa or higher' : match}
            <small>{match !== plant.name ? plant.name + ' · ' : ''}{plant.category}{plant.id.startsWith('plant:custom:') ? ' · Custom' : ''}{chosen ? log ? ' · Logged' : ' · Selected' : ''}</small>
          </button>{@render star(plant.id, plant.name)}
        </li>
      {/each}
    </ul>
    {#if matches.length > limit}<button type="button" class="text-button" onclick={() => limit += 8}>More matches</button>{/if}
  {:else if ready && term && query && !choices}
    <button class="text-button" type="button" onclick={() => { custom = product; alias = product; customOpen = true; }}>Add “{product}”</button>
  {/if}
  {#if !term}
    {#each [{ label: 'Favourite plants', ids: catalogue.favourites }, { label: 'Recently used plants', ids: catalogue.recent.filter((id) => !catalogue.favourites.includes(id)) }] as group (group.label)}
      {#if group.ids.some(id => !selected.includes(id))}
        <p class="journal-key">{group.label}</p>
        <ul class="plain-list plant-selection" aria-label={group.label}>
          {#each group.ids as id (id)}
            {@const plant = catalogue.plants.find((row) => row.id === id)}
            {#if plant && !selected.includes(id)}
              <li class="plant-option"><button type="button" aria-label={'Select ' + plant.name + ' from ' + group.label} disabled={busy} onclick={() => choose([id])}>{plant.name}</button>{@render star(id, plant.name)}</li>
            {/if}
          {/each}
        </ul>
      {/if}
    {/each}
  {/if}
  {#if !log && selected.length}
    <ul class="plain-list plant-selection" aria-label="Selected plants">
      {#each selected as id (id)}
        {@const label = catalogue.plants.find((plant) => plant.id === id)?.name ?? id}
        <li class="plant-option"><button type="button" aria-label={'Remove plant ' + label} onclick={() => { selected = selected.filter((item) => item !== id); }}>
          {label} ×</button>{@render star(id, label)}</li>
      {/each}
    </ul>
  {/if}
  <details class="journal-picker" bind:open={customOpen}>
    <summary>Manage names</summary>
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
  </details>
  {#if message}<p role="status">{message}</p>{/if}
</div>

{#snippet star(id: string, label: string)}
  <button type="button" class="icon-button plant-star" aria-label={'Favourite plant ' + label}
    aria-pressed={catalogue.favourites.includes(id)} onclick={() => favourite(id)}>
    <Star size={16} fill={catalogue.favourites.includes(id) ? 'currentColor' : 'none'} />
  </button>
{/snippet}
