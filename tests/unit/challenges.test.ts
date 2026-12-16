import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import Dexie from 'dexie';
import { EatPatternDatabase } from '../../src/lib/data/database';
import { indexHistory } from '../../src/lib/domain/analytics';
import { challengePeriods, challengeResult, lifetimeProgress, ongoingDaily, reviseChallenge, setChallengeStatus, type Challenge, type ChallengeRules, type ManualProgress } from '../../src/lib/domain/challenges';
import { parseLocalDate } from '../../src/lib/domain/local-date';
import { bundledPlants, plantDiversity, searchPlants, type Plant } from '../../src/lib/domain/plants';
import type { DailyObservation, LogEntry } from '../../src/lib/domain/trackers';

const date = parseLocalDate;
const today = date('2025-01-08');
const start = date('2024-12-30');
const end = date('2025-01-05');
const empty = indexHistory([], [], []);
const water = 'lifestyle:water-intake';
const vegan = 'abstinence:vegan-day';

function goal(overrides: Partial<ChallengeRules> = {}): Challenge {
  const rules: ChallengeRules = { start, recurrence: 'week', kind: 'days', source: { kind: 'manual' }, target: 2, ...overrides };
  return {
    id: 'example', name: 'Synthetic goal', description: '', color: '#61826b', symbol: 'circle', style: 'circles',
    status: 'active', revisions: [{ effective: rules.start, rules }], breaks: []
  };
}

function event(id: string, trackerId: string, rawDate: string): Extract<LogEntry, { state: 'positive' }> {
  return { id, trackerId, date: date(rawDate), state: 'positive' };
}

function observation(trackerId: string, rawDate: string, state: DailyObservation['state']): DailyObservation {
  return { trackerId, date: date(rawDate), state };
}

function first(challenge: Challenge) {
  return [...challengePeriods(challenge.revisions, today)][0];
}

it('keeps ongoing daily counts across weeks, pauses and retrospective corrections', () => {
  const challenge = goal({ recurrence: 'once', kind: 'habit', target: 100 });
  challenge.breaks.push({ start: end, end });
  const periods = [...challengePeriods(challenge.revisions, today)];
  expect(periods).toHaveLength(1);
  expect(ongoingDaily(periods[0])).toBe(true);
  const records = new Map([start, end, today].map(day =>
    [day, { date: day, challengeId: challenge.id, state: 'positive' } as ManualProgress]));
  const read = () => challengeResult(challenge, periods[0], today, empty, records, []);
  expect(read()).toMatchObject({ total: 2, eligible: 9, covered: 2, status: 'progress' });
  records.delete(start);
  expect(read()).toMatchObject({ total: 1, eligible: 9, covered: 1 });
});

it('preserves weekly totals under target revisions and corrects historical achievements', () => {
  const challenge = goal({ target: 1 });
  const rules = challenge.revisions[0].rules;
  const monday = date('2025-01-06');
  challenge.revisions.push({ effective: monday, rules: { ...rules, target: 3 } });
  const records = new Map([start, today].map(day =>
    [day, { date: day, challengeId: challenge.id, state: 'positive' } as ManualProgress]));
  const lifetime = () => lifetimeProgress([...challengePeriods(challenge.revisions, today)].map(period => ({
    period, result: challengeResult(challenge, period, today, empty, records, [])
  })), rules);
  expect(lifetime()).toEqual({ total: 2, unit: 'days', weeksReached: 1 });
  records.delete(start);
  expect(lifetime()).toEqual({ total: 1, unit: 'day', weeksReached: 0 });
});

it('combines only compatible weekly quantities in the selected unit', () => {
  const challenge = goal({ kind: 'quantity', unit: 'ml', target: 500 });
  const rules = { ...challenge.revisions[0].rules, unit: 'L', target: 2 };
  challenge.revisions.push({ effective: date('2025-01-06'), rules });
  const records = new Map([start, today].map(day =>
    [day, { date: day, challengeId: challenge.id, state: 'positive', amount: 750, unit: 'ml' } as ManualProgress]));
  const rows = [...challengePeriods(challenge.revisions, today)].map(period => ({
    period, result: challengeResult(challenge, period, today, empty, records, [])
  }));
  expect(lifetimeProgress(rows, rules)).toEqual({ total: 1.5, unit: 'L', weeksReached: 1 });
  expect(lifetimeProgress(rows, { ...rules, unit: 'km' }).total).toBe(0);
});

it('splits local weeks across New Year and keeps partial months and leap years', () => {
  const weekly = [...challengePeriods(goal().revisions, today)];
  expect(weekly.map(({ start, end }) => [start, end])).toEqual([['2024-12-30', '2025-01-05'], ['2025-01-06', '2025-01-12']]);
  const yearly = goal({ recurrence: 'year', start: date('2024-02-29'), end: date('2025-01-01') });
  expect([...challengePeriods(yearly.revisions, today)].map(({ start, end }) => [start, end])).toEqual([
    ['2024-02-29', '2024-12-31'], ['2025-01-01', '2025-01-01']
  ]);
  const monthly = goal({ recurrence: 'month', start: date('2024-02-20'), end: date('2024-03-02') });
  expect([...challengePeriods(monthly.revisions, today)].map(({ start, end }) => [start, end])).toEqual([
    ['2024-02-20', '2024-02-29'], ['2024-03-01', '2024-03-02']
  ]);
});

it('uses original targets for historical periods and schedules recurring edits at a boundary', () => {
  const challenge = goal();
  challenge.revisions = reviseChallenge(challenge.revisions, { ...challenge.revisions[0].rules, target: 4 }, today);
  expect([...challengePeriods(challenge.revisions, date('2025-01-14'))].map(({ start, rules }) => [start, rules.target]))
    .toEqual([['2024-12-30', 2], ['2025-01-06', 2], ['2025-01-13', 4]]);
});

it('allows closing the active recurrence early while preserving earlier completed rules', () => {
  const challenge = goal();
  challenge.revisions = reviseChallenge(challenge.revisions,
    { ...challenge.revisions[0].rules, end: today, target: 3 }, today);
  expect([...challengePeriods(challenge.revisions, date('2025-01-14'))].map(({ start, end, rules }) => [start, end, rules.target]))
    .toEqual([['2024-12-30', '2025-01-05', 2], ['2025-01-06', '2025-01-08', 3]]);
});

it('derives manual progress again after a correction and distinguishes missing from failure', () => {
  const challenge = goal();
  const records = new Map([
    [start, { challengeId: challenge.id, date: start, state: 'positive' }],
    [end, { challengeId: challenge.id, date: end, state: 'positive' }]
  ] satisfies [ReturnType<typeof date>, ManualProgress][]);
  expect(challengeResult(challenge, first(challenge), today, empty, records, bundledPlants))
    .toMatchObject({ status: 'reached', total: 2, covered: 2, eligible: 7 });
  records.delete(end);
  expect(challengeResult(challenge, first(challenge), today, empty, records, bundledPlants))
    .toMatchObject({ status: 'insufficient', total: 1 });
});

it('counts distinct linked days separately from repeat events', () => {
  const history = indexHistory([observation(water, '2025-01-02', 'positive')], [
    event('1', water, '2025-01-02'), event('2', water, '2025-01-02')
  ], []);
  const days = goal({ source: { kind: 'tracker', trackerId: water } });
  const events = goal({ source: { kind: 'tracker', trackerId: water }, kind: 'events' });
  expect(challengeResult(days, first(days), today, history, new Map(), bundledPlants).total).toBe(0);
  expect(challengeResult(events, first(events), today, history, new Map(), bundledPlants).total).toBe(2);
});

it('does not combine daily measurements with event measurements, or unknown/incompatible units', () => {
  const history = indexHistory([
    { trackerId: water, date: start, state: 'positive', value: { kind: 'number', amount: 0, unit: 'L' } },
    { trackerId: water, date: end, state: 'positive', value: { kind: 'number', amount: 500, unit: 'mL' } },
    { trackerId: water, date: date('2025-01-04'), state: 'positive', value: { kind: 'number', amount: 2, unit: 'cups' } }
  ], [{ ...event('1', water, end), value: { kind: 'number', amount: 2, unit: 'L' } }], []);
  const quantity = goal({ source: { kind: 'tracker', trackerId: water }, kind: 'quantity', unit: 'L' });
  const minimum = goal({ source: { kind: 'tracker', trackerId: water }, kind: 'minimum', target: .5, unit: 'L' });
  expect(challengeResult(quantity, first(quantity), today, history, new Map(), bundledPlants)).toMatchObject({ total: .5, covered: 2 });
  expect(challengeResult(minimum, first(minimum), today, history, new Map(), bundledPlants)).toMatchObject({ total: 1, target: 7 });
});

it('confirms limits only for closed periods with coverage and identifies known excess immediately', () => {
  const challenge = goal({ kind: 'limit', limitBasis: 'days', target: 0, end: start });
  const no = new Map([[start, { challengeId: challenge.id, date: start, state: 'negative' as const }]]);
  const yes = new Map([[start, { challengeId: challenge.id, date: start, state: 'positive' as const }]]);
  expect(challengeResult(challenge, first(challenge), today, empty, new Map(), bundledPlants).status).toBe('insufficient');
  expect(challengeResult(challenge, first(challenge), start, empty, no, bundledPlants).status).toBe('progress');
  expect(challengeResult(challenge, first(challenge), today, empty, no, bundledPlants).status).toBe('reached');
  expect(challengeResult(challenge, first(challenge), start, empty, yes, bundledPlants).status).toBe('missed');
});

it('uses only confirmed vegan days, with uncertainty, conflicts and weeks kept separate', () => {
  const challenge = goal({ kind: 'abstinence', source: { kind: 'dietary', trackerId: vegan }, target: 1 });
  const history = indexHistory([
    observation(vegan, '2025-01-01', 'positive'), observation(vegan, '2025-01-02', 'positive'),
    observation(vegan, '2025-01-03', 'positive'), observation(vegan, '2025-01-07', 'positive')
  ], [
    { ...event('1', 'meals:takeaway-delivery', '2025-01-01'), meal: { ingredients: 'unknown' } },
    event('2', 'food:dairy', '2025-01-02'),
    event('3', 'food:eggs', '2025-01-07')
  ], []);
  const periods = [...challengePeriods(challenge.revisions, today)];
  expect(challengeResult(challenge, periods[0], today, history, new Map(), bundledPlants)).toMatchObject({ total: 1, status: 'reached' });
  expect(challengeResult(challenge, periods[1], today, history, new Map(), bundledPlants)).toMatchObject({ total: 0, eligible: 3 });
});

it('searches aliases and counts only explicit canonical plants with sources', () => {
  const custom: Plant = { id: 'plant:custom:test', name: 'Wood sorrel', category: 'Herbs', aliases: [] };
  const lookup = (name: string) => searchPlants([...bundledPlants, custom], [
    { key: 'garden sorrel', label: 'Garden sorrel', plantId: custom.id }
  ], name).find(({ exact }) => exact)?.plant.id;
  expect(['oats', 'oatmeal'].map(lookup)).toEqual(['plant:oats', 'plant:oats']);
  expect(['tofu', 'edamame', 'soy milk'].map(lookup)).toEqual(['plant:soy', 'plant:soy', 'plant:soy']);
  expect(lookup('garden sorrel')).toBe(custom.id);
  const items = [
    { ...event('1', 'food:whole-grains', '2024-12-30'), plantIds: ['plant:oats', 'plant:oats'], food: { name: 'oatmeal' } },
    { ...event('2', 'meals:takeaway-delivery', '2025-01-02'), meal: { ingredients: 'partial' as const }, plantIds: ['plant:oats', 'plant:soy', custom.id] },
    { ...event('3', 'meals:takeaway-delivery', '2025-01-03'), meal: { ingredients: 'unknown' as const } },
    { ...event('4', 'food:legumes', '2025-01-06'), plantIds: ['plant:lentil'] }
  ];
  const observations = [observation('food:fruit', '2024-12-30', 'positive')];
  const result = plantDiversity(indexHistory(observations, items, []), [...bundledPlants, custom], { start, end });
  expect(result.map(({ plant, sources }) => [plant.id, sources.length])).toEqual([
    ['plant:oats', 2], ['plant:soy', 1], [custom.id, 1]
  ]);
  expect(result[0].sources[0].label).toBe('oatmeal');
  expect(plantDiversity(indexHistory(observations, [items[0], items[2]], []), bundledPlants, { start, end })).toHaveLength(1);
});

it('preserves historical manual records across archive and restore and excludes the paused dates', () => {
  const challenge = goal();
  const archive = setChallengeStatus(challenge, 'archived', end);
  const restored = setChallengeStatus(archive, 'active', today);
  expect(restored.breaks).toEqual([{ start: '2025-01-06', end: '2025-01-07', reason: 'archived' }]);
  expect(restored.revisions).toEqual(challenge.revisions);
  const periods = [...challengePeriods(restored.revisions, today)];
  expect(challengeResult(restored, periods[0], today, empty, new Map(), bundledPlants).eligible).toBe(7);
  expect(challengeResult(restored, periods[1], today, empty, new Map(), bundledPlants).eligible).toBe(1);
});

it('opens a version 2 journal with its records, preferences and units intact', async () => {
  const name = 'challenge-schema-upgrade-fixture';
  const legacy = new Dexie(name);
  legacy.version(2).stores({
    trackers: 'id, groupId', dailyObservations: '[trackerId+date], date',
    logEntries: 'id, [trackerId+date], date', settings: 'id', days: 'date', groups: 'id'
  });
  const record = { ...event('legacy', water, '2025-01-03'), value: { kind: 'number', amount: 0, unit: 'mL' } };
  await legacy.table('logEntries').add(record);
  await legacy.table('settings').add({ id: 'preferences', theme: 'dark', onboardingComplete: true });
  legacy.close();
  const upgraded = new EatPatternDatabase(name);
  try {
    expect(await upgraded.logEntries.get(record.id)).toEqual(record);
    expect(await upgraded.settings.get('preferences')).toMatchObject({ theme: 'dark', onboardingComplete: true });
    await upgraded.challenges.add(goal());
    expect(await upgraded.challenges.count()).toBe(1);
  } finally { await upgraded.delete(); }
});
