import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, expect, it } from 'vitest';
import { EatPatternDatabase } from '../../src/lib/data/database';
import { collectBackup, restoreBackup } from '../../src/lib/data/backup';
import { defaultTrackers, trackerGroups } from '../../src/lib/domain/catalogue';
import { templates } from '../../src/lib/domain/templates';
import { validateBackup } from '../../src/lib/domain/backup';
import { parseLocalDate } from '../../src/lib/domain/local-date';
import { locale, translate } from '../../src/lib/i18n';
import { displayName, displayDescription } from '../../src/lib/presentation';
import { bundledPlants, searchPlants } from '../../src/lib/domain/plants';
import de from '../../src/lib/locales/de.json';

const name = 'v093-upgrade';
const date = parseLocalDate('2026-12-16');
let database = new EatPatternDatabase(name);
afterEach(async () => { locale.set('en'); await database.delete(); database = new EatPatternDatabase(name); });

it('upgrades a real v4 journal with energy observations and saved rating criteria once', async () => {
  const old = new Dexie(name);
  old.version(4).stores({ trackers: 'id, groupId', dailyObservations: '[trackerId+date], date', logEntries: 'id, [trackerId+date], date', settings: 'id', days: 'date', groups: 'id', challenges: 'id', challengeProgress: '[challengeId+date], challengeId', plants: 'id', plantAliases: 'key', patterns: 'id' });
  const energy = { ...defaultTrackers.find(t => t.id === 'lifestyle:energy-level')! };
  delete energy.labels;
  await old.table('trackers').bulkAdd([energy, defaultTrackers.find(t => t.id === 'food:fruit')!]);
  await old.table('dailyObservations').put({ trackerId: energy.id, date, state: 'positive', value: { kind: 'number', amount: 2, unit: 'score' }, note: 'Original note' });
  await old.table('logEntries').put({ id: 'legacy', trackerId: energy.id, date, state: 'positive', value: { kind: 'number', amount: 3, unit: 'score', measure: 'rating' } });
  await old.table('patterns').put({ id: 'energy-pattern', name: 'Keep my name', first: { trackerId: energy.id, criterion: { kind: 'levels', levels: [1, 3] } }, outcome: { trackerId: 'food:fruit', criterion: { kind: 'presence' } }, offset: 2, period: 'days30', compareOffsets: true });
  await old.table('days').put({ date, waterEnough: true, note: 'My day' });
  old.close();
  await database.open();
  expect(await database.getDailyObservation(energy.id, date)).toMatchObject({ value: { amount: 3 }, note: 'Original note' });
  expect(await database.logEntries.get('legacy')).toMatchObject({ value: { amount: 4 } });
  expect(await database.patterns.get('energy-pattern')).toMatchObject({ first: { criterion: { levels: [2, 4] } }, name: 'Keep my name' });
  expect(await database.days.get(date)).toMatchObject({ waterEnough: true, note: 'My day' });
  const backup = await collectBackup(database);
  await restoreBackup(JSON.parse(JSON.stringify(backup)), database);
  expect((await collectBackup(database)).data).toEqual(backup.data);
});

it('imports older backups through the same energy upgrade without changing unknown, zero or water answers', async () => {
  const backup = await collectBackup(database);
  const energy = backup.data.trackers.find(t => t.id === 'lifestyle:energy-level')!;
  delete energy.labels;
  backup.appVersion = '0.9.2';
  backup.data.dailyObservations = [
    { trackerId: energy.id, date, state: 'positive', value: { kind: 'number', amount: 1, unit: 'score' } },
    { trackerId: 'symptoms:headache', date, state: 'unknown' },
    { trackerId: 'lifestyle:water-intake', date, state: 'positive', value: { kind: 'number', amount: 0, unit: 'ml' } }
  ];
  backup.data.days = [{ date, waterEnough: false }];
  await restoreBackup(backup, database);
  expect(await database.getDailyObservation(energy.id, date)).toMatchObject({ value: { amount: 2 } });
  expect(await database.getDailyObservation('symptoms:headache', date)).toMatchObject({ state: 'unknown' });
  expect(await database.getDailyObservation('lifestyle:water-intake', date)).toMatchObject({ value: { amount: 0, unit: 'ml' } });
  expect(await database.days.get(date)).toMatchObject({ waterEnough: false });
  expect(backup.data.dailyObservations[0]).toMatchObject({ value: { amount: 1 } });
});

it('round trips language, icons and distinct personal goals and rejects undefined targets', async () => {
  await database.updatePreferences({ language: 'de', iconStyle: 'none' });
  const water = defaultTrackers.find(t => t.id === 'lifestyle:water-intake')!;
  await database.trackers.add({ ...water, id: 'personal-water', kind: 'presence', name: 'My water', emoji: '💧', goal: { amount: 1.75, unit: 'L', direction: 'minimum', source: water.id } });
  const backup = await collectBackup(database);
  expect(() => validateBackup(backup)).not.toThrow();
  await restoreBackup(JSON.parse(JSON.stringify(backup)), database);
  expect((await collectBackup(database)).data).toEqual(backup.data);
  const invalid = structuredClone(backup);
  invalid.data.trackers.find(t => t.id === 'personal-water')!.goal!.amount = 0;
  expect(() => validateBackup(invalid)).toThrow();
});

it('localizes standard names while leaving custom names intact and finds every plant in both languages', () => {
  locale.set('de');
  expect(displayName(defaultTrackers.find(t => t.id === 'food:fruit')!, 'de')).toBe('Obst');
  expect(displayName({ id: 'custom-name', name: 'Fruit' }, 'de')).toBe('Fruit');
  expect(displayDescription({ name: 'Personal habit', description: 'Good' }, 'de')).toBe('Good');
  const previous = {id:'saved-exercise', name:'Daily exercise',description:'Track days with a workout or link a different activity.'};
  expect(displayDescription(previous,'de')).toBe('Erfasse Tage mit Training.');
  expect(displayName(previous,'de')).toBe(translate('Daily exercise','de'));
  expect(previous.description).toBe('Track days with a workout or link a different activity.');
  expect(searchPlants(bundledPlants, [], 'Hafermilch').some(hit => hit.plant.id === 'plant:oats')).toBe(true);
  expect(translate('No other symptoms')).toBe('Keine weiteren Beschwerden');
  for (const plant of bundledPlants) {
    expect(de, plant.name).toHaveProperty(plant.name);
    for (const query of [plant.name, translate(plant.name)]) expect(searchPlants(bundledPlants, [], query).some(hit => hit.plant.id === plant.id), query).toBe(true);
  }
  for (const item of [...defaultTrackers, ...trackerGroups, ...templates]) expect(de, item.name).toHaveProperty(item.name);
  for (const item of templates) expect(de, item.description).toHaveProperty(item.description);
});
