import { expect, it } from 'vitest';
import { indexHistory, summarizeTracker, trackerDay } from '../../src/lib/domain/analytics';
import { defaultTrackers } from '../../src/lib/domain/catalogue';
import { allowsEvents } from '../../src/lib/domain/daily';
import { parseLocalDate } from '../../src/lib/domain/local-date';
import { acceptsPresence, measurementUnit, needsValue, numericInput, ratingLabels, recordedLabel } from '../../src/lib/domain/tracker-input';
import type { Observation } from '../../src/lib/domain/trackers';

const typed = {
  fasting: ['duration', 'h'],
  'water-intake': ['quantity', 'L'],
  'sleep-duration': ['duration', 'h'],
  'sleep-quality': ['Poor', 'Fair', 'Good', 'Great'],
  'energy-level': ['Very low', 'Low', 'Moderate', 'High', 'Very high'],
  'stress-level': ['Very low', 'Low', 'Moderate', 'High', 'Very high'],
  mood: ['Very bad', 'Bad', 'Neutral', 'Good', 'Very good']
} as Record<string, string[]>;
const get = (name: string) => defaultTrackers.find(({ id }) => id === 'lifestyle:' + name)!;
const yes: Observation = { state: 'positive' };

it('validates input and repeat policy for all predefined trackers', () => {
  expect(defaultTrackers.length).toBeGreaterThan(133);
  const travel = defaultTrackers.filter(t => t.groupId === 'travel');
  expect(travel).toHaveLength(8);
  expect(travel.every(t => !t.enabled && acceptsPresence(t) && !allowsEvents(t))).toBe(true);
  expect(new Set(defaultTrackers.map(({ id }) => id)).size).toBe(defaultTrackers.length);
  for (const tracker of defaultTrackers) {
    const [group, id] = tracker.id.split(':');
    const expected = tracker.id === 'social:satisfaction' ? ['Very low', 'Low', 'Moderate', 'High', 'Very high'] : group === 'lifestyle' ? (id === 'time-outdoors' ? ['duration', 'min'] : typed[id]) : group === 'digital' && id.endsWith('screen-time') ? ['duration', 'h'] : undefined;
    expect(acceptsPresence(tracker), tracker.id).toBe(!expected || tracker.id==='lifestyle:time-outdoors');
    expect(needsValue(tracker, yes), tracker.id).toBe(Boolean(expected)&&tracker.id!=='lifestyle:time-outdoors');
    expect(allowsEvents(tracker), tracker.id).toBe(!expected &&
      (['food', 'medication', 'lifestyle'].includes(group) || (group === 'meals' && id !== 'uncertain-ingredients')));
    if (!expected) continue;
    if (expected.length === 2) {
      expect(tracker.kind).toBe(expected[0]);
      expect(measurementUnit(tracker)).toBe(expected[1]);
    } else {
      expect(tracker.kind).toBe('rating');
      expect(ratingLabels(tracker)).toEqual(expected);
      expect(numericInput(tracker, { state: 'positive', value: { kind: 'number', amount: expected.length + 1, unit: 'score' } })).toBeUndefined();
    }
  }
});

it('excludes incomplete ratings, retains labels, and distinguishes explicit zero from missing', () => {
  const start = parseLocalDate('2026-01-01');
  const end = parseLocalDate('2026-01-02');
  const mood = get('mood');
  const water = get('water-intake');
  const history = indexHistory([
    { trackerId: mood.id, date: start, ...yes },
    { trackerId: mood.id, date: end, state: 'positive', value: { kind: 'number', amount: 4, measure: 'rating', unit: 'score' } },
    { trackerId: water.id, date: end, state: 'positive', value: { kind: 'number', amount: 0, measure: 'quantity', unit: 'L' } }
  ], [], []);
  expect(trackerDay(history, mood, start, end)).toMatchObject({ incomplete: true, label: 'Needs a value' });
  expect(trackerDay(history, mood, end, end).label).toBe('Good');
  expect(recordedLabel(mood, history.get(end)?.observations[0])).toBe('Good');
  expect(summarizeTracker(history, mood, { start, end }, end)).toMatchObject({
    positive: 1, incomplete: 1, values: [{ samples: 1, average: 4 }]
  });
  expect(summarizeTracker(history, water, { start, end }, end)).toMatchObject({
    positive: 1, missing: 1, values: [{ samples: 1, average: 0, unit: 'L' }]
  });
});

