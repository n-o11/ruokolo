import { describe, expect, it } from 'vitest';
import { indexHistory, historicalTrackers, summarizeTracker, summarizeGroup, trackerDay } from '../../src/lib/domain/analytics';
import { parseLocalDate } from '../../src/lib/domain/local-date';
import { buckets, calendarDays, monthAt, periodRange, previousEquivalent, weekAt } from '../../src/lib/domain/periods';
import { defaultTrackers } from '../../src/lib/domain/catalogue';
import type { DailyObservation, LogEntry } from '../../src/lib/domain/trackers';

const date = parseLocalDate;
const today = date('2024-03-03');
const range = { start: date('2024-02-28'), end: date('2024-03-31') };
const fruit = 'food:fruit';
const water = 'lifestyle:water-intake';

function observation(trackerId: string, value: string, state: DailyObservation['state']): DailyObservation {
  return { trackerId, date: date(value), state };
}

function event(id: string, trackerId: string, value: string): Extract<LogEntry, { state: 'positive' }> {
  return { id, trackerId, date: date(value), state: 'positive' };
}

describe('local calendar periods', () => {
  it('handles leap years, transitions and complete months', () => {
    expect([...calendarDays(monthAt(today, -1))]).toHaveLength(29);
    expect([...calendarDays(monthAt(date('2023-02-12')))]).toHaveLength(28);
    expect(monthAt(date('2024-12-29'), 1)).toEqual({ start: '2025-01-01', end: '2025-01-31' });
    expect(weekAt(date('2024-01-01'), -1)).toEqual({ start: '2023-12-25', end: '2023-12-31' });
    expect(buckets(range, 'month').map((part) => part.end)).toEqual(['2024-02-29', '2024-03-31']);
  });

  it('clips current and custom periods to today and compares equal elapsed lengths', () => {
    expect(periodRange('week', today)).toEqual({ start: '2024-02-26', end: '2024-03-03' });
    expect(periodRange('previousWeek', today)).toEqual({ start: '2024-02-19', end: '2024-02-25' });
    expect(periodRange('previousMonth', today)).toEqual({ start: '2024-02-01', end: '2024-02-29' });
    expect(periodRange('year', today)?.end).toBe(today);
    const custom = periodRange('custom', today, undefined, range)!;
    expect(custom.end).toBe(today);
    expect(previousEquivalent(custom)).toEqual({ start: '2024-02-23', end: '2024-02-27' });
    expect(periodRange('custom', today, undefined, { start: date('2024-04-01'), end: date('2024-04-02') })).toBeUndefined();
  });
});

describe('history aggregation', () => {
  it('keeps negative, unknown, missing and future dates separate', () => {
    const history = indexHistory([
      observation(fruit, '2024-02-28', 'negative'),
      observation(fruit, '2024-02-29', 'unknown'),
      observation(fruit, '2024-03-02', 'positive'),
      observation(fruit, '2024-03-04', 'positive')
    ], [], []);
    expect(summarizeTracker(history, fruit, range, today)).toMatchObject({
      days: 5, observed: 3, positive: 1, negative: 1, unknown: 1, missing: 2, events: 0
    });
    expect(trackerDay(history, fruit, date('2024-03-04'), today).state).toBe('future');
  });

  it('keeps zero, converts compatible quantities and reports incompatible units and sources independently', () => {
    const history = indexHistory([
      { trackerId: water, date: date('2024-02-28'), state: 'positive', value: { kind: 'number', amount: 0, unit: 'L', measure: 'quantity' } },
      { trackerId: water, date: date('2024-02-29'), state: 'positive', value: { kind: 'number', amount: 500, unit: 'mL', measure: 'quantity' } },
      { trackerId: water, date: date('2024-03-01'), state: 'positive', value: { kind: 'number', amount: 3, unit: 'glasses', measure: 'quantity' } },
      observation(water, '2024-03-02', 'positive')
    ], [{ ...event('sample', water, '2024-03-01'), value: { kind: 'number', amount: 1, unit: 'L', measure: 'quantity' } }], []);
    const stats = summarizeTracker(history, water, range, today);
    expect(stats.values).toMatchObject([
      { source: 'Daily values', unit: 'L', min: 0, max: .5, average: .25, samples: 2, total: .5 },
      { source: 'Daily values', unit: 'glasses', samples: 1, total: 3 },
      { source: 'Event values', unit: 'L', samples: 1, total: 1 }
    ]);
    expect(stats).toMatchObject({ positive: 3, missing: 1, events: 1, longest: 3, incomplete: 1 });
  });

  it('deduplicates named events and category overlaps without counting boolean flags as events', () => {
    const red = 'food:red-meat';
    const processed = 'food:processed-meat';
    const shared = { ...event('one', red, '2024-02-29'), food: { categoryIds: [red, processed] } };
    const history = indexHistory([
      observation(red, '2024-02-29', 'positive'), observation(processed, '2024-03-01', 'positive')
    ], [shared, shared], []);
    expect(summarizeTracker(history, red, range, today)).toMatchObject({ positive: 1, observed: 1, events: 1 });
    expect(summarizeTracker(history, processed, range, today)).toMatchObject({ positive: 2, events: 1 });
    expect(summarizeGroup(history, [red, processed], range, today)).toMatchObject({ positiveDays: 2, eventCount: 1 });
  });

  it('counts explicit symptom-free days only when all selected symptoms have a No', () => {
    const headache = 'symptoms:headache';
    const fever = 'symptoms:fever';
    const history = indexHistory([
      observation(headache, '2024-02-28', 'negative'), observation(fever, '2024-02-28', 'negative'),
      observation(headache, '2024-02-29', 'negative'), observation(fever, '2024-02-29', 'unknown'),
      observation(headache, '2024-03-03', 'positive')
    ], [], []);
    expect(summarizeGroup(history, [headache, fever], range, today)).toMatchObject({
      days: 5, positiveDays: 1, negativeDays: 1, observedDays: 3
    });
  });

  it('counts only recorded meal events and applies ingredient uncertainty and dietary conflicts', () => {
    const vegan = 'abstinence:vegan-day';
    const home = 'meals:home-cooked-main-meals';
    const takeaway = 'meals:takeaway-delivery';
    const history = indexHistory([
      observation(vegan, '2024-02-28', 'positive'), observation(vegan, '2024-02-29', 'positive'),
      observation(vegan, '2024-03-01', 'positive'), observation(home, '2024-03-02', 'positive')
    ], [
      { ...event('one', takeaway, '2024-02-28'), meal: { ingredients: 'unknown' } },
      { ...event('two', home, '2024-02-29'), meal: { ingredients: 'known' } },
      event('three', 'food:dairy', '2024-02-29')
    ], []);
    expect(summarizeTracker(history, vegan, range, today)).toMatchObject({ positive: 1, negative: 1, unknown: 1, missing: 2 });
    expect(summarizeGroup(history, [home, takeaway], range, today)).toMatchObject({
      positiveDays: 3, eventCount: 2, uncertainDays: 1, ingredients: { known: 1, unknown: 1, missing: 0 }
    });
  });

  it('includes archived trackers with history even when inactive', () => {
    const archived = { ...defaultTrackers.find(({ id }) => id === fruit)!, archived: true };
    const history = indexHistory([observation(fruit, '2024-02-28', 'positive')], [], []);
    expect(historicalTrackers([archived], history)).toEqual([archived]);
  });
});
