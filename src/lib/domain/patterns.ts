import { trackerDay, type History } from './analytics';
import { convertChallengeValue } from './challenges';
import { assessAbstinence, type DaySnapshot } from './daily';
import { parseLocalDate, shiftLocalDate, type LocalDate } from './local-date';
import { dayCount, monthAt, type DateRange } from './periods';
import { measurementUnit, numericInput, ratingLabels } from './tracker-input';
import type { TrackerDefinition } from './trackers';

export const patternPeriods = {
  days30: 'Last 30 days', days90: 'Last 90 days', months6: 'Last 6 months',
  year: 'Last year', all: 'All time', custom: 'Custom date range'
} as const;
export type PatternPeriod = keyof typeof patternPeriods;
export const offsetLabels = ['Same day', 'Following day', 'Two days later', 'Three days later'] as const;
export type Offset = 0 | 1 | 2 | 3;
export type Criterion = { kind: 'auto' } | { kind: 'presence' } | { kind: 'levels'; levels: number[] } |
  { kind: 'threshold'; operator: 'below' | 'atLeast'; value: number; unit: string };
export type PatternSide = { trackerId: string; criterion: Criterion };
export type PatternQuery = { first: PatternSide; outcome: PatternSide; offset: Offset;
  period: PatternPeriod; dates?: DateRange; compareOffsets: boolean };
export type SavedPattern = PatternQuery & { id: string; name: string };

export function patternInput(tracker: TrackerDefinition) {
  switch (tracker.kind) {
    case 'presence': return 'presence';
    case 'rating':
    case 'severity': return 'levels';
    case 'count':
    case 'quantity':
    case 'duration': return 'threshold';
    default: return undefined;
  }
}

export function validCriterion(tracker: TrackerDefinition, criterion: Criterion) {
  if (criterion.kind === 'auto') return ['levels', 'threshold'].includes(patternInput(tracker) ?? '');
  if (patternInput(tracker) !== criterion.kind) return false;
  switch (criterion.kind) {
    case 'presence': return true;
    case 'levels': return criterion.levels.length > 0 &&
      criterion.levels.every((level) => Number.isInteger(level) && level > 0 && level <= ratingLabels(tracker).length);
    case 'threshold': return Number.isFinite(criterion.value) && (criterion.value >= 0 || ['°c','°f'].includes(criterion.unit.toLowerCase())) && Boolean(criterion.unit.trim());
  }
}

const earliest = parseLocalDate('0001-01-01');

export function patternRange(period: PatternPeriod, today: LocalDate, first?: LocalDate, custom?: DateRange): DateRange | undefined {
  let start: LocalDate | undefined;
  let end = today;
  if (period === 'custom') {
    start = custom?.start;
    if (custom && custom.end < end) end = custom.end;
  } else if (period === 'all') start = first ?? today;
  else if (period === 'days30' || period === 'days90') {
    const days = period === 'days30' ? 30 : 90;
    start = shiftLocalDate(today, -Math.min(days, dayCount({ start: earliest, end: today })) + 1);
  } else {
    const months = period === 'months6' ? 6 : 12;
    const year = Number(today.slice(0, 4));
    const month = Number(today.slice(5, 7));
    if ((year - 1) * 12 + month <= months) start = earliest;
    else {
      const target = monthAt(today, -months);
      start = shiftLocalDate(target.start, Math.min(Number(today.slice(8)), Number(target.end.slice(8))) - 1);
    }
  }
  return start && start <= end ? { start, end } : undefined;
}

// Compare periods using the same evidence rules as paired days. Keep gaps distinct.
export function periodAnswers(history: History, tracker: TrackerDefinition, range: DateRange, today: LocalDate) {
  const end = range.end < today ? range.end : today;
  const counts = { positive: 0, negative: 0, unknown: 0, conflict: 0, missing: dayCount({ start: range.start, end }) };
  const recent = new Map<LocalDate, 'positive' | 'negative' | 'unknown' | 'conflict'>();
  for (const [date, day] of history) {
    if (date < range.start || date > end) continue;
    const cell = trackerDay(history, tracker, date, today);
    if (!cell.recorded && cell.state === 'missing') continue;
    const answer = presence(day, tracker.id);
    const state = cell.conflicting || (cell.assessment?.status === 'contradicted' && cell.assessment.claim === 'positive')
      ? 'conflict' : answer === undefined ? 'unknown' : answer ? 'positive' : 'negative';
    counts[state]++;
    counts.missing--;
    if (dayCount({ start: date, end }) <= 30) recent.set(date, state);
  }
  return { counts, recent };
}

function presence(day: DaySnapshot, trackerId: string): boolean | undefined {
  const assessment = assessAbstinence(trackerId, day);
  if (assessment) {
    if ((assessment.status === 'confirmed' || assessment.status === 'personal')) return true;
    if (assessment.status === 'negative' || assessment.status === 'contradicted') return false;
    return undefined;
  }
  const observation = day.observations.find((row) => row.trackerId === trackerId);
  const eventStates = day.events.filter((row) => row.trackerId === trackerId ||
    row.food?.categoryIds?.includes(trackerId)).map((row) => row.state);
  if (observation?.state === 'unknown') return undefined;
  const positive = observation?.state === 'positive' || eventStates.includes('positive');
  const negative = observation?.state === 'negative' || eventStates.includes('negative');
  if (positive && negative) return undefined;
  if (positive) return true;
  if (negative && !eventStates.includes('unknown')) return false;
  return undefined;
}

function reading(day: DaySnapshot | undefined, tracker: TrackerDefinition, criterion: Criterion, unit: string) {
  if (!day) return undefined;
  if (criterion.kind === 'presence') return presence(day, tracker.id);
  const measurement = numericInput(tracker, day.observations.find((row) => row.trackerId === tracker.id));
  if (!measurement) return undefined;
  if (criterion.kind === 'auto') return patternInput(tracker) === 'levels' ? measurement.amount :
    convertChallengeValue(measurement.amount, measurement.unit, unit);
  if (criterion.kind === 'levels') return criterion.levels.includes(measurement.amount);
  const amount = convertChallengeValue(measurement.amount, measurement.unit, criterion.unit);
  if (amount === undefined) return undefined;
  return criterion.operator === 'below' ? amount < criterion.value : amount >= criterion.value;
}

type Pair = { first: LocalDate; outcome: LocalDate; matched: boolean; value?: number };

function summarize(pairs: Pair[], labels: readonly string[]) {
  const hits = pairs.filter(({ matched }) => matched).length;
  const values = pairs.flatMap(pair => pair.value ?? []).sort((a, b) => a - b);
  const mean = values.length && !labels.length ? values.reduce((total, x) => total + x, 0) / values.length : undefined;
  const middle = Math.floor(values.length / 2);
  const median = values.length ? (values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2) : undefined;
  const quartile = (fraction: number) => {
    const index = (values.length - 1) * fraction;
    const lower = Math.floor(index);
    return values.length ? values[lower] + (values[Math.ceil(index)] - values[lower]) * (index - lower) : undefined;
  };
  const ratings = labels.map((label, index) => ({ label, count: values.filter(value => value === index + 1).length }));
  return { pairs, hits, total: pairs.length, rate: !values.length && pairs.length ? 100 * hits / pairs.length : undefined,
    mean, median, lower: quartile(.25), upper: quartile(.75), min: values[0], max: values.at(-1), ratings };
}

// Choose the most balanced split between distinct recorded values. Never split ties.
function splitAt(values: number[]) {
  values.sort((a, b) => a - b);
  let split = 0;
  for (let i = 1; i < values.length; i++) {
    if (values[i] !== values[i - 1] && Math.abs(2 * i - values.length) < Math.abs(2 * split - values.length)) split = i;
  }
  return values[split];
}

function preferredUnit(history: History, tracker: TrackerDefinition) {
  if (patternInput(tracker) !== 'threshold') return '';
  const unit = measurementUnit(tracker);
  if (unit) return unit;
  for (const day of history.values()) {
    const value = numericInput(tracker, day.observations.find(row => row.trackerId === tracker.id));
    if (value) return value.unit;
  }
  return '';
}

export function analyzePattern(history: History, trackers: readonly TrackerDefinition[], query: PatternQuery, range: DateRange, today: LocalDate) {
  const first = trackers.find(({ id }) => id === query.first.trackerId);
  const outcome = trackers.find(({ id }) => id === query.outcome.trackerId);
  if (!first || !outcome || first.id === outcome.id || !validCriterion(first, query.first.criterion) ||
    !validCriterion(outcome, query.outcome.criterion)) return undefined;
  const end = range.end < today ? range.end : today;
  const possible = Math.max(0, dayCount({ start: range.start, end }) - query.offset);
  const firstUnit = preferredUnit(history, first);
  const unit = preferredUnit(history, outcome);
  const mode = query.outcome.criterion.kind !== 'auto' ? 'frequency' :
    patternInput(outcome) === 'levels' ? 'ratings' : 'values';
  const labels = mode === 'ratings' ? ratingLabels(outcome) : [];
  const usable: { group: boolean | number; pair: Pair }[] = [];
  const groups = { matching: [] as Pair[], other: [] as Pair[] };
  if (possible) {
    const lastFirst = shiftLocalDate(end, -query.offset);
    for (const date of [...history.keys()].sort()) {
      if (date < range.start || date > lastFirst) continue;
      const group = reading(history.get(date), first, query.first.criterion, firstUnit);
      if (group === undefined) continue;
      const outcomeDate = shiftLocalDate(date, query.offset);
      const value = reading(history.get(outcomeDate), outcome, query.outcome.criterion, unit);
      if (value === undefined) continue;
      usable.push({ group, pair: { first: date, outcome: outcomeDate, matched: value === true,
        value: typeof value === 'number' ? value : undefined } });
    }
  }
  const split = splitAt(usable.flatMap(({ group }) => typeof group === 'number' ? [group] : []));
  for (const { group, pair } of usable) {
    const match = typeof group === 'number' ? group >= split : group;
    groups[match ? 'matching' : 'other'].push(pair);
  }
  const matching = summarize(groups.matching, labels);
  const other = summarize(groups.other, labels);
  const enough = matching.total >= 10 && other.total >= 10;
  const evaluated = matching.total + other.total;
  return {
    matching, other, evaluated, excluded: possible - evaluated, possible,
    enough, mode, unit, firstUnit, split,
    difference: enough && mode === 'frequency' ? matching.rate! - other.rate! : undefined
  };
}

