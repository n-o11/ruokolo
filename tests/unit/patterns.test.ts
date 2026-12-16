import { describe, expect, it } from 'vitest';
import { defaultTrackers } from '../../src/lib/domain/catalogue';
import { indexHistory } from '../../src/lib/domain/analytics';
import { parseLocalDate as date, shiftLocalDate } from '../../src/lib/domain/local-date';
import { analyzePattern, patternRange, type PatternQuery } from '../../src/lib/domain/patterns';
import type { DailyObservation, LogEntry } from '../../src/lib/domain/trackers';

const food = 'food:red-meat', symptom = 'symptoms:abdominal-discomfort', water = 'lifestyle:water-intake', mood = 'lifestyle:mood';
const presence = (trackerId: string, value: string, state: DailyObservation['state']): DailyObservation =>
  ({ trackerId, date: date(value), state });
const amount = (trackerId: string, value: string, amount: number, unit: string): DailyObservation =>
  ({ trackerId, date: date(value), state: 'positive', value: { kind: 'number', amount, unit } });
const query: PatternQuery = {
  first: { trackerId: food, criterion: { kind: 'presence' } },
  outcome: { trackerId: symptom, criterion: { kind: 'presence' } },
  offset: 0, period: 'custom', compareOffsets: false
};

describe('Patterns', () => {
  it('uses recorded Yes and confirmed No, and highlights a difference only above the coverage threshold', () => {
    const start = date('2024-01-01');
    const end = shiftLocalDate(start, 63);
    const rows: DailyObservation[] = [];
    for (let index = 0; index < 60; index++) {
      const current = shiftLocalDate(start, index);
      rows.push(presence(food, current, index < 20 ? 'positive' : 'negative'),
        presence(symptom, current, index < 12 || (index >= 20 && index < 26) ? 'positive' : 'negative'));
    }
    rows.push(presence(food, shiftLocalDate(start, 61), 'unknown'), presence(symptom, shiftLocalDate(start, 61), 'positive'),
      presence(symptom, shiftLocalDate(start, 62), 'positive'), presence(food, end, 'positive'), presence(symptom, end, 'unknown'));
    const result = analyzePattern(indexHistory(rows, [], []), defaultTrackers, query, { start, end }, end);
    expect(result).toMatchObject({
      matching: { hits: 12, total: 20, rate: 60 }, other: { hits: 6, total: 40, rate: 15 },
      evaluated: 60, excluded: 4, difference: 45
    });
    const short = shiftLocalDate(start, 28);
    expect(analyzePattern(indexHistory(rows, [], []), defaultTrackers, query, { start, end: short }, end)?.difference).toBeUndefined();
  });

  for (const [first, outcome, offset] of [
    ['2024-02-28', '2024-02-29', 1], ['2024-12-31', '2025-01-02', 2],
    ['2025-03-29', '2025-04-01', 3]
  ] as const) {
    it('pairs stored calendar dates across boundaries with offset ' + offset, () => {
      const rows = [presence(food, first, 'positive'), presence(symptom, outcome, 'positive')];
      const range = { start: date(first), end: date(outcome) };
      const trackers = defaultTrackers.map((tracker) => tracker.id === food ? { ...tracker, archived: true } : tracker);
      expect(analyzePattern(indexHistory(rows, [], []), trackers, { ...query, offset }, range, range.end))
        .toMatchObject({ evaluated: 1, matching: { hits: 1, pairs: [{ first, outcome }] }, difference: undefined });
      expect(analyzePattern(indexHistory(rows, [], []), trackers, { ...query, offset }, range, shiftLocalDate(range.end, -1))?.evaluated).toBe(0);
      rows[1] = presence(symptom, outcome, 'negative');
      expect(analyzePattern(indexHistory(rows, [], []), trackers, { ...query, offset }, range, range.end)?.matching.hits).toBe(0);
    });
  }

  it('counts event and category evidence at most once and excludes contradictory days', () => {
    const start = date('2025-02-01'), end = date('2025-02-02');
    const events: LogEntry[] = [
      { id: 'one', trackerId: food, date: start, state: 'positive', instant: '2025-01-31T23:00:00Z', timeZone: 'Europe/Berlin' },
      { id: 'two', trackerId: 'meals:restaurant-meals', date: start, state: 'positive', food: { categoryIds: [food] } },
      { id: 'three', trackerId: food, date: end, state: 'positive' }
    ];
    const rows = [presence(food, end, 'negative'), presence(symptom, start, 'positive'), presence(symptom, end, 'positive')];
    expect(analyzePattern(indexHistory(rows, [...events, events[0]], []), defaultTrackers, query, { start, end }, end))
      .toMatchObject({ evaluated: 1, excluded: 1, matching: { total: 1, hits: 1 }, other: { total: 0 } });
  });

  it('honors units, zero, rating labels, and incomplete historical values', () => {
    const start = date('2025-03-01'), end = date('2025-03-06');
    const rows = [
      amount(water, '2025-03-01', 0, 'L'), amount(mood, '2025-03-01', 1, 'score'),
      amount(water, '2025-03-02', 500, 'ml'), amount(mood, '2025-03-02', 3, 'score'),
      amount(water, '2025-03-03', 2, 'glasses'), amount(mood, '2025-03-03', 1, 'score'),
      presence(water, '2025-03-04', 'positive'), amount(mood, '2025-03-04', 2, 'score'),
      amount(water, '2025-03-05', 1, 'L'), presence(mood, '2025-03-05', 'positive'),
      amount(water, '2025-03-06', 1, 'L'), amount(mood, '2025-03-06', 8, 'score')
    ];
    expect(analyzePattern(indexHistory(rows, [], []), defaultTrackers, { ...query,
      first: { trackerId: water, criterion: { kind: 'threshold', operator: 'below', value: .5, unit: 'L' } },
      outcome: { trackerId: mood, criterion: { kind: 'levels', levels: [1, 2] } }
    }, { start, end }, end)).toMatchObject({ evaluated: 2, excluded: 4, matching: { hits: 1, total: 1 }, other: { hits: 0, total: 1 } });
  });

  it('uses derived dietary confirmation and excludes unresolved ingredient claims', () => {
    const vegan = 'abstinence:vegan-day';
    const start = date('2024-03-01'), end = date('2024-03-03');
    const rows = [
      presence(vegan, start, 'positive'), presence(vegan, '2024-03-02', 'positive'), presence(vegan, end, 'positive'),
      presence('food:dairy', end, 'positive'), presence('meals:uncertain-ingredients', '2024-03-02', 'positive'),
      presence(symptom, start, 'negative'), presence(symptom, '2024-03-02', 'positive'), presence(symptom, end, 'positive')
    ];
    const derived = { ...query, first: { ...query.first, trackerId: vegan } };
    expect(analyzePattern(indexHistory(rows, [], []), defaultTrackers, derived, { start, end }, end))
      .toMatchObject({ evaluated: 2, excluded: 1, matching: { hits: 0, total: 1 }, other: { hits: 1, total: 1 } });
  });

  it('uses inclusive rolling periods and clamps month and future boundaries', () => {
    const today = date('2024-08-31');
    expect(patternRange('months6', today)?.start).toBe('2024-02-29');
    expect(patternRange('days30', today)?.start).toBe('2024-08-02');
    expect(patternRange('days90', today)?.start).toBe('2024-06-03');
    expect(patternRange('year', date('2024-02-29'))?.start).toBe('2023-02-28');
    expect(patternRange('custom', today, undefined, { start: date('2024-08-01'), end: date('2024-09-10') })?.end).toBe(today);
    expect(patternRange('all', today, date('2023-08-01'))?.start).toBe('2023-08-01');
  });
});


describe('Automatic comparisons', () => {
  const start = date('2026-03-20');
  const end = shiftLocalDate(start, 23);
  const auto = (trackerId: string) => ({ trackerId, criterion: { kind: 'auto' as const } });
  const caffeine = 'abstinence:caffeine-free', fasting = 'lifestyle:fasting';
  it('uses the measured distribution including zero and compatible minutes, with delayed coverage', () => {
    const rows: DailyObservation[] = [];
    for (let i = 0; i < 23; i++) {
      const current = shiftLocalDate(start, i);
      const next = shiftLocalDate(current, 1);
      rows.push(presence(caffeine, current, i === 21 ? 'unknown' : i < 10 ? 'positive' : 'negative'));
      if (i !== 20) rows.push(amount(fasting, next, i < 10 ? i * 60 : 8, i === 22 ? 'km' : i < 10 ? 'min' : 'h'));
    }
    const result = analyzePattern(indexHistory(rows, [], []), defaultTrackers, { ...query, offset: 1,
      first: { trackerId: caffeine, criterion: { kind: 'presence' } }, outcome: auto(fasting) }, { start, end }, end);
    expect(result).toMatchObject({ mode: 'values', unit: 'h', possible: 23, excluded: 3, enough: true,
      matching: { mean: 4.5, median: 4.5, lower: 2.25, upper: 6.75, min: 0, max: 9, total: 10 },
      other: { mean: 8, total: 10 } });
    expect(result?.matching.rate).toBeUndefined();
  });

  it('groups equal inputs together and shows all ratings without averaging ordinal labels', () => {
    const rows: DailyObservation[] = [];
    for (let i = 0; i < 24; i++) {
      const day = shiftLocalDate(start, i);
      rows.push(amount(water, day, i < 11 ? 0 : 1, 'L'), amount(mood, day, i === 0 ? 9 : i < 11 ? 1 : 4, 'score'));
    }
    const result = analyzePattern(indexHistory(rows, [], []), defaultTrackers, { ...query, first: auto(water), outcome: auto(mood) }, { start, end }, end);
    expect(result).toMatchObject({ mode: 'ratings', split: 1, enough: true, excluded: 1,
      matching: { total: 13 }, other: { total: 10 } });
    expect(result?.matching.ratings.map(item => item.count)).toEqual([0, 0, 0, 13, 0]);
    expect(result?.other.ratings[0]).toEqual({ label: 'Very low', count: 10 });
    expect(result?.matching.mean).toBeUndefined();
  });
});
