import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { db, EatPatternDatabase } from '../../src/lib/data/database';
import { changeEvent, changeObservation, confirmNoSymptoms } from '../../src/lib/data/logging';
import { moveGroup, readConfiguration } from '../../src/lib/data/configuration';
import { assessAbstinence, type DaySnapshot } from '../../src/lib/domain/daily';
import { parseLocalDate, shiftLocalDate } from '../../src/lib/domain/local-date';
import type { LogEntry } from '../../src/lib/domain/trackers';

const date = parseLocalDate('2026-03-29');
const vegan = 'abstinence:vegan-day';

function event(fields: Partial<LogEntry>): LogEntry {
  return { id: 'one', trackerId: 'meals:takeaway-delivery', date, state: 'positive', ...fields };
}

function claimDay(...events: LogEntry[]): DaySnapshot {
  return { observations: [{ date, trackerId: vegan, state: 'positive' }], events };
}

beforeEach(async () => { await db.open(); });
afterEach(async () => { await db.delete(); });

it('moves local dates across daylight-saving and calendar boundaries', () => {
  expect(shiftLocalDate(date, -1)).toBe('2026-03-28');
  expect(shiftLocalDate(date, 1)).toBe('2026-03-30');
  expect(shiftLocalDate(parseLocalDate('2026-01-01'), -1)).toBe('2025-12-31');
});

it('requires explicit abstinence and separates missing from uncertain ingredients', () => {
  expect(assessAbstinence(vegan, { observations: [], events: [] })?.status).toBe('missing');
  expect(assessAbstinence(vegan, claimDay(event({ meal: {} })))?.status).toBe('confirmed');
  expect(assessAbstinence(vegan, claimDay(event({ meal: { ingredients: 'known' } })))?.status).toBe('confirmed');
  for (const ingredients of ['partial', 'unknown'] as const) {
    expect(assessAbstinence(vegan, claimDay(event({ meal: { ingredients } })))?.status).toBe('uncertain');
  }
  expect(assessAbstinence(vegan, {
    events: [], observations: [{ trackerId: 'meals:uncertain-ingredients', date, state: 'positive' }]
  })?.status).toBe('uncertain');
  expect(assessAbstinence(vegan, {
    events: [], observations: [{ trackerId: 'meals:uncertain-ingredients', date, state: 'negative' }]
  })?.status).toBe('missing');
});

it.each([
  ['meat-free', 'red-meat'], ['vegan-day', 'red-meat'], ['dairy-free', 'dairy'],
  ['vegan-day', 'dairy'], ['vegan-day', 'eggs'], ['alcohol-free', 'alcohol']
])('prioritises %s conflicting evidence for %s and preserves the claim', (rule, food) => {
  const trackerId = 'abstinence:' + rule;
  const day: DaySnapshot = {
    observations: [{ date, trackerId, state: 'positive' }],
    events: [
      event({ meal: { ingredients: 'unknown' } }),
      event({ id: 'two', trackerId: 'food:legumes', food: { categoryIds: ['food:' + food] } })
    ]
  };
  expect(assessAbstinence(trackerId, day)).toMatchObject({
    status: 'contradicted', claim: 'positive', sources: ['food:legumes']
  });
  expect(day.observations[0].state).toBe('positive');
});

it('flags explicitly recorded animal-derived ingredients, including honey', () => {
  expect(assessAbstinence(vegan, claimDay(event({
    trackerId: 'food:sweet-baked-goods', food: { facts: ['animal-derived'] }
  })))?.status).toBe('contradicted');
});

it('undo restores the prior record and refuses to overwrite a newer change', async () => {
  await changeObservation('food:fruit', date, { state: 'negative' });
  const undo = await changeObservation('food:fruit', date, { state: 'positive' });
  expect(await undo()).toBe(true);
  expect((await db.getDailyObservation('food:fruit', date))?.state).toBe('negative');
  const stale = await changeObservation('food:fruit', date, { state: 'positive' });
  await changeObservation('food:fruit', date, { state: 'unknown' });
  expect(await stale()).toBe(false);
  expect((await db.getDailyObservation('food:fruit', date))?.state).toBe('unknown');
});

it('undo restores a removed repeat event with its original detail', async () => {
  const record = event({ trackerId: 'food:fruit', food: { name: 'Apple' } });
  await changeEvent(record.id, record);
  const undo = await changeEvent(record.id);
  expect(await db.logEntries.get(record.id)).toBeUndefined();
  expect(await undo()).toBe(true);
  expect(await db.logEntries.get(record.id)).toEqual(record);
});

it('confirms absence only for eligible symptoms and restores prior states on undo', async () => {
  const [headache, nausea, cough, fatigue, fever, yoga] =
    ['symptoms:headache', 'symptoms:nausea', 'symptoms:cough', 'symptoms:fatigue', 'symptoms:fever', 'lifestyle:yoga'];
  for (const id of [headache, nausea, cough, fatigue, fever, yoga]) await db.trackers.update(id, { enabled: true });
  await db.trackers.update(fatigue, { archived: true });
  await db.setDailyObservation(headache, date, { state: 'positive' });
  await db.setDailyObservation(cough, date, { state: 'unknown', note: 'Synthetic note' });
  await db.logEntries.add(event({ trackerId: nausea }));

  const undo = await confirmNoSymptoms(date);
  expect(await db.getDailyObservation(cough, date)).toMatchObject({ state: 'unknown', note: 'Synthetic note' });
  expect(await db.getDailyObservation(fever, date)).toMatchObject({ state: 'negative' });
  expect(await db.getDailyObservation(headache, date)).toMatchObject({ state: 'positive' });
  for (const id of [nausea, fatigue, yoga]) expect(await db.getDailyObservation(id, date)).toBeUndefined();
  expect(await undo?.()).toBe(true);
  expect(await db.getDailyObservation(cough, date)).toMatchObject({ state: 'unknown', note: 'Synthetic note' });
});

it('keeps the approved built-in group order and merges preference changes', async () => {
  await db.updatePreferences({ theme: 'dark' });
  await db.updatePreferences({ onboardingComplete: true });
  const originalIndex=(await readConfiguration()).groups.findIndex(g=>g.id==='meals');
  await moveGroup('meals', -1);
  db.close();
  await db.open();
  expect((await readConfiguration()).groups[originalIndex].id).toBe('meals');
  expect(await db.settings.get('preferences')).toMatchObject({ theme: 'dark', onboardingComplete: true });
});

it('opens an M1 database without changing historical records', async () => {
  const name = 'eatpattern-migration-test';
  const legacy = new Dexie(name);
  legacy.version(1).stores({
    trackers: 'id, groupId', dailyObservations: '[trackerId+date], date',
    logEntries: 'id, [trackerId+date], date', settings: 'id'
  });
  const record = { date, trackerId: 'food:fruit', state: 'unknown' };
  await legacy.table('dailyObservations').add(record);
  legacy.close();
  const upgraded = new EatPatternDatabase(name);
  try {
    expect(await upgraded.getDailyObservation('food:fruit', date)).toEqual(record);
    await upgraded.updateDay(date, { reviewed: true });
    expect((await upgraded.readDay(date)).details?.reviewed).toBe(true);
  } finally {
    await upgraded.delete();
  }
});
