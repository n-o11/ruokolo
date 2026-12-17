<script lang="ts">
  import { locale, translate as t } from '$lib/i18n';
  import { displayName } from '$lib/presentation';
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
      message = issue instanceof Error ? issue.message : t("Could not save. Try again.", $locale);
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
      if (message) { message = t("Name saved. ", $locale) + message; return; }
      if (log) customOpen = false;
      custom = '';
      if (!log) message = 'Custom plant added.';
    } catch (error) {
      message = error instanceof Error ? error.message : t("The plant could not be saved.", $locale);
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
      message = error instanceof Error ? error.message : t("The alias could not be saved.", $locale);
    } finally { busy = false; }
  }
</script>

<div class="plant-picker">
  <label><span class="sr-only">{t("Search plants", $locale)}</span>
    <input type="search" bind:value={query} placeholder={t("Search foods", $locale)} disabled={!ready}
      oninput={() => { limit = 8; ingredients = []; message = ''; }} />
  </label>
  {#if !ready && !message}<p role="status">{t("Loading foods…", $locale)}</p>{/if}
  {#if choices}
    <fieldset class="ingredients">
      <legend>{t("Which ingredients did you have?", $locale)}</legend>
      {#each catalogue.plants.filter(p => choices?.includes(p.id)) as plant}
        <label class="inline-field"><input type="checkbox" value={plant.id} bind:group={ingredients}
          disabled={selected.includes(plant.id)} />{displayName(plant, $locale)}{selected.includes(plant.id) ? t(" · Already added", $locale) : ''}</label>
      {/each}
      <button type="button" class="primary" disabled={!ingredients.length || busy}
        onclick={() => choose(ingredients, product)}>{t("Add ingredients", $locale)}</button>
    </fieldset>
  {/if}
  {#if matches.length}
    <ul class="plain-list plant-suggestions" aria-label={t("Plant suggestions", $locale)}>
      {#each matches.slice(0, limit) as { plant, match } (plant.id)}
        {@const isCocoa = plant.id === 'plant:cocoa' && lookupKey(match).includes('dark chocolate')}
        {@const chosen = selected.includes(plant.id)}
        <li class="plant-option">
          <button type="button" disabled={busy || chosen} aria-label={(chosen ? t("Already added ", $locale) : t("Add plant ", $locale)) + displayName(plant, $locale) + (isCocoa ? t(" · Confirm 70% cocoa or higher", $locale) : '')}
            onclick={() => choose([plant.id], match === plant.name ? '' : match)}>
            {isCocoa ? t("Dark chocolate · Confirm 70% cocoa or higher", $locale) : displayName(plant, $locale)}
            <small>{match !== plant.name ? displayName(plant, $locale) + ' · ' : ''}{t(plant.category, $locale)}{plant.id.startsWith('plant:custom:') ? t(" · Custom", $locale) : ''}{chosen ? log ? t(" · Logged", $locale) : t(" · Selected", $locale) : ''}</small>
          </button>{@render star(plant.id, displayName(plant, $locale))}
        </li>
      {/each}
    </ul>
    {#if matches.length > limit}<button type="button" class="text-button" onclick={() => limit += 8}>{t("More matches", $locale)}</button>{/if}
  {:else if ready && term && query && !choices}
    <button class="text-button" type="button" onclick={() => { custom = product; alias = product; customOpen = true; }}>{t("Add “", $locale)}{product}”</button>
  {/if}
  {#if !term}
    {#each [{ label: 'Favourite plants', ids: catalogue.favourites }, { label: 'Recently used plants', ids: catalogue.recent.filter((id) => !catalogue.favourites.includes(id)) }] as group (group.label)}
      {#if group.ids.some(id => !selected.includes(id))}
        <p class="journal-key">{t(group.label, $locale)}</p>
        <ul class="plain-list plant-selection" aria-label={t(group.label, $locale)}>
          {#each group.ids as id (id)}
            {@const plant = catalogue.plants.find((row) => row.id === id)}
            {#if plant && !selected.includes(id)}
              <li class="plant-option"><button type="button" aria-label={t("Select ", $locale) + displayName(plant, $locale) + t(" from ", $locale) + group.label} disabled={busy} onclick={() => choose([id])}>{displayName(plant, $locale)}</button>{@render star(id, displayName(plant, $locale))}</li>
            {/if}
          {/each}
        </ul>
      {/if}
    {/each}
  {/if}
  {#if !log && selected.length}
    <ul class="plain-list plant-selection" aria-label={t("Selected plants", $locale)}>
      {#each selected as id (id)}
        {@const label = displayName(catalogue.plants.find((plant) => plant.id === id), $locale) ?? id}
        <li class="plant-option"><button type="button" aria-label={t("Remove plant ", $locale) + label} onclick={() => { selected = selected.filter((item) => item !== id); }}>
          {t(label, $locale)} ×</button>{@render star(id, label)}</li>
      {/each}
    </ul>
  {/if}
  <details class="journal-picker" bind:open={customOpen}>
    <summary>{t("Manage names", $locale)}</summary>
    <div class="field-grid">
      <label>{t("Custom plant name", $locale)} <input maxlength="80" bind:value={custom} /></label>
      <label>{t("Plant category", $locale)}
        <select bind:value={category}>{#each plantCategories as option}<option value={option}>{t(option, $locale)}</option>{/each}</select>
      </label>
    </div>
    <button type="button" disabled={!custom.trim() || busy} onclick={create}>{t("Add custom plant", $locale)}</button>
    <div class="field-grid">
      <label>{t("Alias", $locale)} <input maxlength="80" bind:value={alias} /></label>
      <label>{t("Canonical plant", $locale)}
        <select bind:value={aliasTarget}>
          <option value="">{t("Select a plant", $locale)}</option>
          {#each [...catalogue.plants].sort((a, b) => displayName(a, $locale).localeCompare(displayName(b, $locale))) as plant (plant.id)}
            <option value={plant.id}>{displayName(plant, $locale)}</option>
          {/each}
        </select>
      </label>
    </div>
    <button type="button" disabled={!alias.trim() || !aliasTarget || busy} onclick={mapAlias}>{t("Map alias", $locale)}</button>
  </details>
  {#if message}<p role="status">{t(message, $locale)}</p>{/if}
</div>

{#snippet star(id: string, label: string)}
  <button type="button" class="icon-button plant-star" aria-label={t("Favourite plant ", $locale) + label}
    aria-pressed={catalogue.favourites.includes(id)} onclick={() => favourite(id)}>
    <Star size={16} fill={catalogue.favourites.includes(id) ? 'currentColor' : 'none'} />
  </button>
{/snippet}
