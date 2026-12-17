import { bundledPlants, plantLogTrackerId, lookupKey, plantKey, searchPlants, type PlantCategory } from '../domain/plants';
import { defaultTrackers } from '../domain/catalogue';
import type { LocalDate } from '../domain/local-date';
import { db } from './database';

const categoryTracker: Partial<Record<PlantCategory, string>> = {
  Fruits: 'food:fruit', Vegetables: 'food:vegetables', Legumes: 'food:legumes',
  Grains: 'food:grains', Nuts: 'food:nuts-and-seeds', Seeds: 'food:nuts-and-seeds',
  Herbs: 'food:herbs-and-spices', Spices: 'food:herbs-and-spices'
};

export function logPlants(date: LocalDate, plantIds: string[], entryId?: string, product = '') {
  return db.transaction('rw', db.trackers, db.logEntries, db.plants, async () => {
    const ids = [...new Set(plantIds)];
    const plants = [...bundledPlants, ...await db.plants.toArray()].filter(({ id }) => ids.includes(id));
    if (!ids.length || plants.length !== ids.length) throw new Error('Choose plants from the list.');
    if (!await db.trackers.get(plantLogTrackerId)) {
      await db.trackers.add({ id: plantLogTrackerId, name: 'Plants logged', groupId: 'food', kind: 'presence',
        enabled: false, pinned: false, archived: true, order: 999 });
    }

    const records = await db.logEntries.where('[trackerId+date]').equals([plantLogTrackerId, date]).toArray();
    const existing = records.find(({ id }) => id === entryId);
    if (entryId && !existing) throw new Error('This plant entry was already removed.');
    // A no-op edit must retain the original product, category links and source order.
    if (existing?.plantIds?.length === ids.length && ids.every(id => existing.plantIds?.includes(id))) return;
    const seen = new Set(records.filter(({ id, state }) => id !== entryId && state === 'positive')
      .flatMap((record) => record.plantIds ?? []));
    const additions = plants.filter(({ id }) => !seen.has(id));
    if (!additions.length) {
      if (existing) throw new Error('Already logged for this day. Remove the entry explicitly to clear it.');
      return;
    }
    const categoryIds = [...new Set(additions.flatMap(({ category, id }) => {
      const linked = categoryTracker[category];
      if (!linked) return [];
      return id === 'plant:oats' && !/milk|milch|drink/.test(lookupKey(product))
        ? [linked, 'food:whole-grains'] : [linked];
    }))];
    for (const id of categoryIds) {
      const definition = defaultTrackers.find((tracker) => tracker.id === id);
      if (definition && !await db.trackers.get(id)) await db.trackers.add(definition);
    }
    const record = {
      ...existing,
      id: existing?.id ?? crypto.randomUUID(), date, trackerId: plantLogTrackerId, state: 'positive' as const,
      createdAt: existing?.createdAt ?? Date.now(),
      plantIds: additions.map(({ id }) => id),
      food: { ...existing?.food, name: product || additions.map(({ name }) => name).join(', '),
        categoryIds }
    };
    await db.logEntries.put(record);
    return () => db.transaction('rw', db.logEntries, async () => {
      const current = await db.logEntries.get(record.id);
      if (JSON.stringify(current) !== JSON.stringify(record)) return false;
      if (existing) await db.logEntries.put(existing);
      else await db.logEntries.delete(record.id);
      return true;
    });
  });
}

export async function readPlants() {
  const [custom, aliases] = await Promise.all([db.plants.toArray(), db.plantAliases.toArray()]);
  return { plants: [...bundledPlants, ...custom], aliases };
}

export function addCustomPlant(name: string, category: PlantCategory) {
  return db.transaction('rw', db.plants, db.plantAliases, async () => {
    const { plants, aliases } = await readPlants();
    const label = name.trim();
    if (!label || searchPlants(plants, aliases, label).some(({ exact }) => exact)) {
      throw new Error('Enter a new plant name. This name may already be in the catalogue.');
    }
    const id = 'plant:custom:' + crypto.randomUUID();
    await db.plants.add({ id, name: label, category, aliases: [] });
    return id;
  });
}

export function addPlantAlias(label: string, plantId: string) {
  return db.transaction('rw', db.plants, db.plantAliases, async () => {
    const { plants, aliases } = await readPlants();
    const key = plantKey(label);
    if (!key || !plants.some(({ id }) => id === plantId)) throw new Error('Enter an alias and select its plant.');
    if (searchPlants(plants, aliases, label).some(({ exact, plant }) => exact && plant.id !== plantId)) {
      throw new Error('This alias already identifies a different plant.');
    }
    await db.plantAliases.put({ key, label: label.trim(), plantId });
  });
}

export async function readPlantPicker() {
  const [catalogue, records, preferences] = await Promise.all([
    readPlants(), db.logEntries.filter((entry) => entry.state === 'positive' && Boolean(entry.plantIds?.length)).toArray(),
    db.settings.get('preferences')
  ]);
  records.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0) || b.date.localeCompare(a.date));
  const recent = [...new Set(records.flatMap((entry) => entry.plantIds ?? []))].slice(0, 8);
  return { ...catalogue, recent, favourites: preferences?.favouritePlantIds ?? [] };
}

export function togglePlantFavourite(plantId: string) {
  return db.transaction('rw', db.settings, async () => {
    const saved = (await db.settings.get('preferences'))?.favouritePlantIds ?? [];
    await db.updatePreferences({ favouritePlantIds: saved.includes(plantId) ?
      saved.filter((id) => id !== plantId) : [...saved, plantId] });
  });
}
