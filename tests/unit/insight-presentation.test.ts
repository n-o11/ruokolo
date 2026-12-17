import { expect, it } from 'vitest';
import { indexHistory } from '../../src/lib/domain/analytics';
import { defaultTrackers } from '../../src/lib/domain/catalogue';
import { insightCoverage, insightSummary, symptomSummary } from '../../src/lib/domain/insight-presentation';
import { parseLocalDate } from '../../src/lib/domain/local-date';
import { comparisonLabels, patternUnits } from '../../src/lib/domain/pattern-presentation';
import type { DailyObservation } from '../../src/lib/domain/trackers';

const start = parseLocalDate('2026-01-01');
const middle = parseLocalDate('2026-01-02');
const end = parseLocalDate('2026-01-03');
const tracker = (id: string) => defaultTrackers.find((item) => item.id === id)!;
const numeric = (trackerId: string, date: typeof start, amount: number, unit: string): DailyObservation =>
  ({ trackerId, date, state: 'positive', value: { kind: 'number', amount, unit } });
const range = { start, end };

it('shows daily averages, duration units and chart gaps independently of coverage', () => {
  const water = tracker('lifestyle:water-intake');
  const sleep = tracker('lifestyle:sleep-duration');
  const history = indexHistory([
    numeric(water.id, start, 0, 'L'), numeric(water.id, end, 1000, 'ml'),
    numeric(sleep.id, start, 450, 'min')
  ], [], []);
  const drinking = insightSummary(history, water, range, end);
  expect(drinking.headline).toBe('0.5 L');
  expect(drinking.days.map(({ amount }) => amount)).toEqual([0, undefined, 1]);
  expect(insightSummary(history, sleep, range, end).headline).toBe('7h 30m');
  expect(insightSummary(indexHistory([], [], []), water, range, end).headline).toBe('No values yet');
});

it('shows all tied mood levels and excludes incomplete older entries', () => {
  const mood = tracker('lifestyle:mood');
  const history = indexHistory([
    numeric(mood.id, start, 2, 'score'), numeric(mood.id, middle, 5, 'score'),
    { trackerId: mood.id, date: end, state: 'positive' }
  ], [], []);
  expect(insightSummary(history, mood, range, end)).toMatchObject({
    headline: 'Tie', caption: 'Bad · Very good', stats: { positive: 2, incomplete: 1 }
  });
  expect(insightSummary(indexHistory([], [], []), mood, range, end).headline).toBe('No ratings yet');
});

it('keeps negative and missing days separate and describes only supported symptom states', () => {
  const headache = tracker('symptoms:headache');
  const history = indexHistory([
    { trackerId: headache.id, date: start, state: 'negative' },
    { trackerId: headache.id, date: end, state: 'positive' }
  ], [], []);
  const result = insightSummary(history, headache, range, end);
  expect(result.headline + ' ' + result.caption).toBe('1 day with symptoms');
  expect(result.days.map(({ state }) => state)).toEqual(['negative', 'missing', 'positive']);
  expect(symptomSummary(['missing'])).toBe('No symptoms recorded yet');
  expect(symptomSummary(['unknown', 'missing'])).toBe('Symptom status is uncertain');
  expect(symptomSummary(['negative', 'negative'])).toBe('No symptoms reported among enabled trackers');
  expect(symptomSummary(['negative', 'unknown', 'missing'])).toContain('1 of 3');
  expect(symptomSummary(['positive', 'negative', 'unknown', 'missing'])).toBe('1 symptom reported');
});

it('describes tracker conditions without reversing abstinence or implying same-day order', () => {
  const presence = { kind: 'presence' } as const;
  const meat = tracker('food:red-meat');
  const caffeine = tracker('abstinence:caffeine-free');
  const custom = { ...meat, id: 'custom-habit', name: 'Evening pages' };
  const water = tracker('lifestyle:water-intake');
  expect(comparisonLabels(meat, presence, 0)).toEqual(['On days with red meat', 'On days without red meat']);
  expect(comparisonLabels(meat, presence, 1)[0]).toBe('After eating red meat');
  expect(comparisonLabels(caffeine, presence, 0)).toEqual(['On caffeine-free days', 'On days with caffeine']);
  expect(comparisonLabels(custom, presence, 2)).toEqual(['After days marked Yes for Evening pages', 'After days marked No for Evening pages']);
  expect(comparisonLabels(water, { kind: 'threshold', operator: 'below', value: .5, unit: 'L' }, 0)).toEqual(['Below 0.5 L', '0.5 L or more']);
  expect(patternUnits(water, 'L', ['glasses', 'ml', 'km'])).toEqual(['L', 'ml']);
  expect(patternUnits(water, 'glasses', [])).toContain('glasses');
});


it('separates absent and uncertain entries from a confirmed zero', () => {
  const fruit = tracker('food:fruit');
  const custom = { ...fruit, id: 'custom-habit', groupId: 'symptoms' };
  const observations = indexHistory([
    { trackerId: fruit.id, date: start, state: 'positive' },
    { trackerId: fruit.id, date: middle, state: 'unknown' },
    { trackerId: custom.id, date: end, state: 'negative' }
  ], [], []);
  expect(insightSummary(observations, fruit, { start: middle, end }, end)).toMatchObject({
    headline: 'No entries yet', stats: { positive: 0, unknown: 1, missing: 1 }
  });
  expect(insightSummary(observations, fruit, range, end)).toMatchObject({ headline: '1', caption: 'day with this food or drink' });
  expect(insightSummary(observations, custom, range, end)).toMatchObject({ headline: '0', caption: 'days marked Yes' });
});

it('keeps the existing meal tracker identity with its shorter label', () => {
  expect(tracker('meals:home-cooked-main-meals')).toMatchObject({
    name: 'Home-cooked meals', groupId: 'meals', kind: 'presence'
  });
});

it('distinguishes sparse and repeated rating samples from unknowns and future days',()=>{const energy=tracker('lifestyle:energy-level');const history=indexHistory([numeric(energy.id,start,4,'score'),{trackerId:energy.id,date:middle,state:'unknown'},numeric(energy.id,end,5,'score')],[],[]);const summary=insightSummary(history,energy,range,middle);expect(insightCoverage(summary,'en')).toBe('Recorded: 2 of 2 days · 1 rating · 1 unknown');expect(insightCoverage(summary,'de')).toBe('Erfasst: 2 von 2 Tagen · 1 Bewertung · 1 unbekannt');const repeated=insightSummary(indexHistory([numeric(energy.id,start,4,'score'),numeric(energy.id,middle,4,'score'),numeric(energy.id,end,4,'score')],[],[]),energy,range,end);expect(insightCoverage(repeated,'en')).toBe('Recorded: 3 of 3 days · 3 ratings');});
it('shows the measurement count behind an average and preserves numeric zero',()=>{const water=tracker('lifestyle:water-intake');const history=indexHistory([numeric(water.id,start,0,'L')],[],[]);const summary=insightSummary(history,water,range,end);expect(insightCoverage(summary,'en')).toBe('Recorded: 1 of 3 days · 1 measurement');expect(summary.series?.average).toBe(0);expect(insightCoverage(summary,'de')).toBe('Erfasst: 1 von 3 Tagen · 1 Messwert');});
