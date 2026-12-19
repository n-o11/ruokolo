import {repairWellbeingDefaults} from '../../src/lib/data/wellbeing-defaults';
import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { db } from '../../src/lib/data/database';
import { addCustomPlant, addPlantAlias, logPlants, togglePlantFavourite } from '../../src/lib/data/plants';
import { bundledPlants, searchPlants, productChoices, plantDiversity } from '../../src/lib/domain/plants';
import { collectBackup, restoreBackup } from '../../src/lib/data/backup';
import { validateBackup } from '../../src/lib/domain/backup';
import { parseLocalDate } from '../../src/lib/domain/local-date';
import { indexHistory } from '../../src/lib/domain/analytics';

const find = (label: string) => searchPlants(bundledPlants, [], label)[0]?.plant.id;
it.each([
  ['AVOCADOS', 'avocado'], ['  avo ', 'avocado'], ['Avocado', 'avocado'],
  ['maracujá', 'passion-fruit'], ['Maracuja', 'passion-fruit'], ['passion fruits', 'passion-fruit'],
  ['couscous', 'wheat'], ['wheat semolina', 'wheat'],
  ['pasta', 'wheat'], ['rice pasta', 'rice'], ['dark chocolate 85%', 'cocoa'],
  ['cocoa powder', 'cocoa'], ['coffee', 'coffee'], ['black tea', 'tea'],
  ['tofu', 'soy'], ['tempeh', 'soy'], ['tahini', 'sesame'], ['oat milk', 'oats'],
  ['portobello', 'button-mushroom'], ['shiitake mushrooms', 'shiitake'],
  ['oyster mushrooms', 'oyster-mushroom'], ['tomatoes', 'tomato'], ['blueberries', 'blueberry']
])('links %s to its source', (label, id) => {
  expect(find(label!)).toBe(id && 'plant:' + id);
});

it('keeps ambiguity explicit and preserves personal name matches', () => {
  expect(find('dark chocolate 60%')).toBeUndefined();
  expect(find('85% dark chocolate')).toBe('plant:cocoa');
  expect(productChoices('constructor')).toBeUndefined();
  expect(productChoices('couscous')).toContain('plant:wheat');
  expect(productChoices('pasta')).toContain('plant:chickpea');
  expect(productChoices('plant-based milk')).toContain('plant:soy');
  expect(searchPlants(bundledPlants, [], 'mushrooms').length).toBeGreaterThan(4);
  expect(searchPlants(bundledPlants, [{ key: 'pasta', label: 'Pasta', plantId: 'plant:rice' }], 'pasta')
    .map(hit => hit.plant.id).slice(0, 2)).toEqual(['plant:rice', 'plant:wheat']);
  expect(new Set(bundledPlants.map(item => item.id)).size).toBe(bundledPlants.length);
});

it('round trips custom fungi, aliases, favourites and product entries without double counting', async () => {
  const start = parseLocalDate('2026-12-14');
  const end = parseLocalDate('2026-12-15');
  const custom = await addCustomPlant('Lion’s mane', 'Fungi');
  await addPlantAlias('Pom pom', custom);
  await togglePlantFavourite(custom);
  await logPlants(start, ['plant:soy', 'plant:soy', 'plant:oats'], undefined, 'oat milk');
  const original = await db.logEntries.where('date').equals(start).first();
  await logPlants(start, ['plant:oats', 'plant:soy'], original!.id);
  expect(await db.logEntries.get(original!.id)).toEqual(original);
  await logPlants(start, ['plant:soy']);
  await logPlants(end, ['plant:soy'], undefined, 'tempeh');
  await logPlants(end, [custom, 'plant:shiitake']);
  const batch = await db.logEntries.where('date').equals(end).filter(item => item.plantIds?.includes(custom) ?? false).first();
  await expect(logPlants(end, ['plant:soy'], batch!.id)).rejects.toThrow(/Already logged/);
  await repairWellbeingDefaults(db);
  const backup = JSON.parse(JSON.stringify(await collectBackup()));
  validateBackup(backup);
  await restoreBackup(backup);
  expect((await collectBackup()).data).toEqual(backup.data);
  const { logEntries, plants } = backup.data;
  expect(logEntries).toHaveLength(3);
  const counts = plantDiversity(indexHistory([], logEntries, []), [...bundledPlants, ...plants], { start, end });
  expect(counts).toHaveLength(4);
  expect(counts.find(item => item.plant.id === 'plant:soy')?.sources).toHaveLength(2);
  expect((await db.logEntries.get(batch!.id))?.food?.categoryIds).toEqual([]);
  expect((await db.logEntries.where('date').equals(start).first())?.food?.categoryIds).toEqual(['food:legumes', 'food:grains']);
  const undo = await logPlants(end, ['plant:coffee']);
  expect(await undo?.()).toBe(true);
  expect(await db.logEntries.count()).toBe(3);
});
