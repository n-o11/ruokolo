import 'fake-indexeddb/auto';
import { afterEach, expect, it } from 'vitest';
import { EatPatternDatabase } from '../../src/lib/data/database';
import { defaultTrackers, trackerGroups } from '../../src/lib/domain/catalogue';
import { parseLocalDate, toLocalDate } from '../../src/lib/domain/local-date';
import { observationState } from '../../src/lib/domain/trackers';

const name = 'eatpattern-test';
const date = parseLocalDate('2026-12-08');
const fruit = 'food:fruit';
let database = new EatPatternDatabase(name);

afterEach(async () => {
  await database.delete();
  database = new EatPatternDatabase(name);
});

it('formats dates from local calendar fields', () => {
  expect(toLocalDate(new Date(2026, 11, 8, 0, 5))).toBe('2026-12-08');
  expect(toLocalDate(new Date(2026, 11, 8, 23, 55))).toBe('2026-12-08');
});

it('accepts leap dates and rejects non-calendar values', () => {
  expect(parseLocalDate('2024-02-29')).toBe('2024-02-29');
  for (const invalid of ['2025-02-29', '2026-04-31', '2026-2-01', '2026-01-01T00:00:00Z']) {
    expect(() => parseLocalDate(invalid)).toThrow(RangeError);
  }
});

it('persists three explicit states and clears back to missing', async () => {
  expect(observationState(await database.getDailyObservation(fruit, date))).toBe('missing');
  for (const state of ['positive', 'negative', 'unknown'] as const) {
    await database.setDailyObservation(fruit, date, { state });
    database.close();
    database = new EatPatternDatabase(name);
    expect(observationState(await database.getDailyObservation(fruit, date))).toBe(state);
  }
  await database.setDailyObservation(fruit, date);
  expect(await database.dailyObservations.count()).toBe(0);
});

it('preserves explicit zero and its historical unit', async () => {
  const trackerId = 'lifestyle:water-intake';
  const value = { kind: 'number', amount: 0, unit: 'L' } as const;
  await database.setDailyObservation(trackerId, date, { state: 'positive', value });
  await database.trackers.update(trackerId, { unit: 'mL', archived: true });
  expect(await database.getDailyObservation(trackerId, date)).toMatchObject({ date, value });
});

it('keeps repeat events on the recorded local date independently of daily observations', async () => {
  const trackerId = 'medication:painkillers';
  await database.logEntries.bulkAdd([
    { id: 'one', trackerId, date, state: 'positive', instant: '2026-12-07T23:10:00Z', timeZone: 'Europe/Berlin' },
    { id: 'two', trackerId, date, state: 'positive', instant: '2026-12-08T12:00:00Z', timeZone: 'Europe/Berlin' }
  ]);
  expect(await database.logEntries.where('[trackerId+date]').equals([trackerId, date]).count()).toBe(2);
  expect(await database.getDailyObservation(trackerId, date)).toBeUndefined();
});

it('seeds all optional trackers once and preserves changes', async () => {
  const initial = await database.trackers.toArray();
  expect(initial).toHaveLength(defaultTrackers.length);
  expect(new Set(initial.map(({ groupId }) => groupId))).toEqual(new Set(trackerGroups.map(({ id }) => id)));
  expect(initial.map(({ id }) => id)).toEqual(defaultTrackers.map(({ id }) => id).sort());
  expect(initial.every(({ enabled }) => !enabled)).toBe(true);
  await database.trackers.update(fruit, { name: 'My fruit tracker' });
  database.close();
  database = new EatPatternDatabase(name);
  expect(await database.trackers.get(fruit)).toMatchObject({ name: 'My fruit tracker' });
  expect(await database.trackers.count()).toBe(defaultTrackers.length);
});
