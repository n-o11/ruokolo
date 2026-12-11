import type { History } from './analytics';
import { convertChallengeValue } from './challenges';
import { assessAbstinence, type DaySnapshot } from './daily';
import { parseLocalDate, shiftLocalDate, type LocalDate } from './local-date';
import { dayCount, monthAt, type DateRange } from './periods';
import { numericInput, ratingLabels } from './tracker-input';
import type { TrackerDefinition } from './trackers';

export const patternPeriods = {
  days30: 'Last 30 days', days90: 'Last 90 days', months6: 'Last 6 months',
  year: 'Last year', all: 'All time', custom: 'Custom date range'
} as const;
export type PatternPeriod = keyof typeof patternPeriods;
export const offsetLabels = ['Same day', 'Following day', 'Two days later', 'Three days later'] as const;
export type Offset = 0 | 1 | 2 | 3;
export type Criterion = { kind: 'presence' } | { kind: 'levels'; levels: number[] } |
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
  if (patternInput(tracker) !== criterion.kind) return false;
  switch (criterion.kind) {
    case 'presence': return true;
    case 'levels': return criterion.levels.length > 0 &&
      criterion.levels.every((level) => Number.isInteger(level) && level > 0 && level <= ratingLabels(tracker).length);
    case 'threshold': return Number.isFinite(criterion.value) && criterion.value >= 0 && Boolean(criterion.unit.trim());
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

function presence(day: DaySnapshot, trackerId: string): boolean | undefined {
  const assessment = assessAbstinence(trackerId, day);
  if (assessment) {
    if (assessment.status === 'confirmed') return true;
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

function matches(day: DaySnapshot | undefined, tracker: TrackerDefinition, criterion: Criterion): boolean | undefined {
  if (!day) return undefined;
  if (criterion.kind === 'presence') return presence(day, tracker.id);
  const measurement = numericInput(tracker, day.observations.find((row) => row.trackerId === tracker.id));
  if (!measurement) return undefined;
  if (criterion.kind === 'levels') return criterion.levels.includes(measurement.amount);
  const amount = convertChallengeValue(measurement.amount, measurement.unit, criterion.unit);
  if (amount === undefined) return undefined;
  return criterion.operator === 'below' ? amount < criterion.value : amount >= criterion.value;
}

type Pair = { first: LocalDate; outcome: LocalDate; matched: boolean };

function summarize(pairs: Pair[]) {
  const hits = pairs.filter(({ matched }) => matched).length;
  return { pairs, hits, total: pairs.length, rate: pairs.length ? 100 * hits / pairs.length : undefined };
}

export function analyzePattern(history: History, trackers: readonly TrackerDefinition[], query: PatternQuery, range: DateRange, today: LocalDate) {
  const first = trackers.find(({ id }) => id === query.first.trackerId);
  const outcome = trackers.find(({ id }) => id === query.outcome.trackerId);
  if (!first || !outcome || first.id === outcome.id || !validCriterion(first, query.first.criterion) ||
    !validCriterion(outcome, query.outcome.criterion)) return undefined;
  const end = range.end < today ? range.end : today;
  const possible = Math.max(0, dayCount({ start: range.start, end }) - query.offset);
  const groups = { matching: [] as Pair[], other: [] as Pair[] };
  if (possible) {
    const lastFirst = shiftLocalDate(end, -query.offset);
    for (const date of [...history.keys()].sort()) {
      if (date < range.start || date > lastFirst) continue;
      const group = matches(history.get(date), first, query.first.criterion);
      if (group === undefined) continue;
      const outcomeDate = shiftLocalDate(date, query.offset);
      const matched = matches(history.get(outcomeDate), outcome, query.outcome.criterion);
      if (matched === undefined) continue;
      groups[group ? 'matching' : 'other'].push({ first: date, outcome: outcomeDate, matched });
    }
  }
  const matching = summarize(groups.matching);
  const other = summarize(groups.other);
  const evaluated = matching.total + other.total;
  return {
    matching, other, evaluated, excluded: possible - evaluated, possible,
    difference: matching.total >= 10 && other.total >= 10 ? matching.rate! - other.rate! : undefined
  };
}

