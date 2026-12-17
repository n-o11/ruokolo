import { convertUnit } from './units';
import { numberLocale } from '../i18n';
import { plantLogTrackerId } from './plants';
import { trackerDay, type History } from './analytics';
import { shiftLocalDate, type LocalDate } from './local-date';
import { calendarDays, dayCount, monthAt, weekAt, yearAt, type DateRange } from './periods';
import { plantDiversity, type Plant } from './plants';
import type { ObservationState } from './trackers';

export const challengeKinds = {
  habit: 'Daily habit', days: 'Number of completed days', events: 'Event frequency',
  quantity: 'Accumulated quantity', minimum: 'Daily minimum', abstinence: 'Abstinence',
  limit: 'Consumption limit', unique: 'Unique items'
} as const;
export type ChallengeKind = keyof typeof challengeKinds;
export type Recurrence = 'once' | 'week' | 'month' | 'year';
export type ChallengeSource =
  | { kind: 'manual' | 'plants' }
  | { kind: 'tracker' | 'dietary'; trackerId: string };
export const challengeStyles = { calendar: 'Calendar squares', circles: 'Circles', bar: 'Progress bar', icons: 'Themed icons' } as const;
export const challengeSymbols = {
  leaf: 'Leaf', water: 'Water droplet', workout: 'Dumbbell', bicycle: 'Bicycle',
  book: 'Book', pen: 'Pen', star: 'Star', circle: 'Circle', square: 'Square'
} as const;
export type ChallengeStatus = 'active' | 'paused' | 'archived';
export interface ChallengeRules {
  start: LocalDate;
  end?: LocalDate;
  recurrence: Recurrence;
  kind: ChallengeKind;
  source: ChallengeSource;
  target: number;
  everyDay?: boolean;
  weekStart?: 0 | 5 | 6;
  unit?: string;
  stream?: 'daily' | 'events';
  limitBasis?: 'days' | 'events' | 'quantity';
}
export interface ChallengeRevision { effective: LocalDate; rules: ChallengeRules }
export interface Challenge {
  id: string;
  name: string;
  description: string;
  color: string;
  style: keyof typeof challengeStyles;
  symbol: keyof typeof challengeSymbols;
  showOnToday?: boolean;
  status: ChallengeStatus;
  revisions: ChallengeRevision[];
  breaks: { start: LocalDate; end?: LocalDate; reason?: Exclude<ChallengeStatus, 'active'> }[];
}
export interface ManualProgress {
  challengeId: string;
  date: LocalDate;
  state: Exclude<ObservationState, 'missing'>;
  amount?: number;
  unit?: string;
  metric?: 'events' | 'measurement';
  items?: string[];
}
export type ChallengePeriod = { start: LocalDate; end?: LocalDate; rules: ChallengeRules };

export function quickDaily(rules: ChallengeRules) {
  return rules.source.kind !== 'plants' && ['habit', 'days', 'abstinence'].includes(rules.kind);
}

export function ongoingDaily({ rules, end }: ChallengePeriod) {
  return rules.recurrence === 'once' && !end && (
    (rules.kind === 'habit' && rules.target === 100) || rules.kind === 'minimum' ||
    (rules.kind === 'abstinence' && rules.everyDay === true));
}

export function completedDays(total: number) {
  return total + (numberLocale() === 'de' ? (total === 1 ? ' Tag abgeschlossen' : ' Tage abgeschlossen') : total === 1 ? ' day completed' : ' days completed');
}

export function scheduleLabel(period: ChallengePeriod) {
  switch (period.rules.recurrence) {
    case 'week': return 'Weekly target';
    case 'month': return 'Monthly target';
    case 'year': return 'Yearly target';
    case 'once': return period.end ? 'Fixed duration' : ongoingDaily(period) ? 'Ongoing daily habit' : 'Ongoing';
  }
}

export function visibleOnToday(rules: ChallengeRules, preference?: boolean) {
  return (preference ?? rules.source.kind !== 'manual') &&
    (quickDaily(rules) || (rules.source.kind === 'manual' && rules.kind === 'minimum'));
}

export function completionState(rules: ChallengeRules) {
  return rules.kind === 'abstinence' && rules.source.kind === 'tracker' ? 'negative' : 'positive';
}

export function naturalPeriod(recurrence: Exclude<Recurrence, 'once'>, date: LocalDate, weekStart: 0 | 5 | 6 = 0) {
  if (recurrence === 'week') return weekAt(date, 0, weekStart);
  if (recurrence === 'month') return monthAt(date);
  return yearAt(Number(date.slice(0, 4)));
}

export function* challengePeriods(revisions: ChallengeRevision[], today: LocalDate): Generator<ChallengePeriod> {
  for (let index = 0; index < revisions.length; index++) {
    const { effective, rules } = revisions[index];
    const start = effective > rules.start ? effective : rules.start;
    const next = revisions[index + 1]?.effective;
    const boundary = next ? shiftLocalDate(next, -1) : undefined;
    const end = boundary && (!rules.end || boundary < rules.end) ? boundary : rules.end;
    if (end && end < start) continue;
    if (rules.recurrence === 'once') {
      yield { start, end, rules };
      continue;
    }
    for (let first = start; !end || first <= end;) {
      const natural = naturalPeriod(rules.recurrence, first, rules.weekStart).end;
      const last = end && end < natural ? end : natural;
      yield { start: first, end: last, rules };
      if (last >= today || last === end || last === '9999-12-31') break;
      first = shiftLocalDate(last, 1);
    }
  }
}

export function sameRules(a: ChallengeRules, b: ChallengeRules) {
  return a.start === b.start && a.end === b.end && a.recurrence === b.recurrence &&
    (a.weekStart ?? 0) === (b.weekStart ?? 0) && a.kind === b.kind && a.target === b.target && Boolean(a.everyDay) === Boolean(b.everyDay) &&
    a.unit === b.unit && (a.stream ?? 'daily') === (b.stream ?? 'daily') &&
    (a.limitBasis ?? 'days') === (b.limitBasis ?? 'days') &&
    a.source.kind === b.source.kind && (!('trackerId' in a.source) ||
      ('trackerId' in b.source && a.source.trackerId === b.source.trackerId));
}

export function reviseChallenge(revisions: ChallengeRevision[], rules: ChallengeRules, today: LocalDate) {
  const latest = revisions.at(-1);
  if (latest && sameRules(latest.rules, rules)) return revisions;
  const current = revisions.filter(({ effective }) => effective <= today).at(-1);
  if (!current) return [{ effective: rules.start, rules }];
  if (sameRules(current.rules, rules)) return revisions.filter(revision => revision.effective <= today);
  const active = [...challengePeriods(revisions.filter(({ effective }) => effective <= today), today)].at(-1);
  if (!active) return [{ effective: rules.start, rules }];
  if (active.start > today) {
    // A rescheduled start can leave a gap after earlier, completed periods.
    const earlier = revisions.filter(revision => revision.effective < current.effective);
    if (!earlier.length) return [{ effective: rules.start, rules }];
    if (rules.end && rules.end < current.effective) throw new RangeError('Closed periods cannot be shortened.');
    return [...earlier, { effective: current.effective, rules }];
  }
  if (active.rules.recurrence === 'once' && (!active.end || active.end >= today)) {
    const earlier = revisions.filter(({ effective }) => effective < current.effective);
    const effective = earlier.length ? current.effective : rules.start;
    return [...earlier, { effective, rules }];
  }
  // Date corrections affect the open period. Keep closed periods on their original revisions.
  const datesChanged = current.rules.recurrence !== rules.recurrence || current.rules.start !== rules.start || current.rules.end !== rules.end;
  if (datesChanged && active.end && active.end >= today) {
    const previous = [...challengePeriods(revisions, today)].filter(period => period.end && period.end < today).at(-1);
    const boundary = previous?.end ? shiftLocalDate(previous.end, 1) : rules.start;
    if (previous && rules.recurrence === 'once' && rules.end && rules.start < boundary) {
      throw new RangeError('Choose a fixed start on or after ' + boundary + ' to preserve completed periods.');
    }
    if (rules.end && rules.end < boundary) throw new RangeError('Closed periods cannot be shortened.');
    return [...(previous ? revisions.filter(revision => revision.effective < boundary) : []),
      { effective: boundary, rules }];
  }
  const effective = active.end && active.end >= today ? shiftLocalDate(active.end, 1) : today;
  if (rules.end && rules.end < effective) throw new RangeError('End date must be on or after ' + effective + ' for the new configuration.');
  return [...revisions.filter((revision) => revision.effective < effective), { effective, rules }];
}

export function setChallengeStatus(challenge: Challenge, status: ChallengeStatus, today: LocalDate): Challenge {
  if (challenge.status === status) return challenge;
  const breaks = [...challenge.breaks];
  const last = breaks.at(-1);
  if (status === 'active' && last && !last.end) {
    breaks.pop();
    if (last.start < today) breaks.push({ ...last, end: shiftLocalDate(today, -1) });
  } else if (status !== 'active' && challenge.status === 'active' && today < '9999-12-31') {
    breaks.push({ start: shiftLocalDate(today, 1), reason: status });
  }
  return { ...challenge, status, breaks };
}

const units: Record<string, [string, number]> = {
  kg: ['mass', 1000], g: ['mass', 1], mg: ['mass', .001],
  l: ['volume', 1000], ml: ['volume', 1],
  h: ['duration', 60], hr: ['duration', 60], hours: ['duration', 60], min: ['duration', 1], minutes: ['duration', 1],
  km: ['distance', 1000], m: ['distance', 1], mi: ['distance', 1609.344]
};

export function convertChallengeValue(amount: number, from: string, to: string) {
  if (!Number.isFinite(amount)) return undefined;
  return convertUnit(amount, from, to);
}

export function linkedDayState(rules: ChallengeRules, history: History, date: LocalDate, today: LocalDate,
  row?: ReturnType<typeof trackerDay>): ObservationState {
  if (!('trackerId' in rules.source)) throw new TypeError('Expected a tracker source');
  const { trackerId } = rules.source;
  const { state, conflicting } = row ?? trackerDay(history, trackerId, date, today);
  if (conflicting) return 'unknown';
  if (state === 'future') return 'missing';
  if (rules.kind !== 'abstinence') return state;
  const claim = history.get(date)?.observations.find(row => row.trackerId === trackerId);
  // Derived conflicts and event states alone cannot confirm avoidance.
  return state === completionState(rules) && claim?.state !== state ? 'unknown' : state;
}

function readTracker(period: ChallengePeriod, date: LocalDate, history: History, today: LocalDate) {
  const { rules } = period;
  const source = rules.source;
  if (!('trackerId' in source)) throw new TypeError('Expected a tracker source');
  const snapshot = history.get(date);
  const row = trackerDay(history, source.trackerId, date, today);
  const observation = snapshot?.observations.find(({ trackerId }) => trackerId === source.trackerId);
  const eventRows = snapshot?.events.filter((event) => event.state === 'positive' && event.trackerId !== plantLogTrackerId &&
    (event.trackerId === source.trackerId || event.food?.categoryIds?.includes(source.trackerId))) ?? [];
  const mayMeasure = (value: typeof row.value) => value && value.measure !== 'severity' && value.measure !== 'rating'
    ? convertChallengeValue(value.amount, value.unit, rules.unit ?? '') : undefined;
  const eventAmounts = eventRows.map((event) => mayMeasure(event.state === 'positive' && event.value?.kind === 'number' ? event.value : undefined));
  const explicitNo = observation?.state === 'negative' && row.state === 'negative';
  let amount = rules.stream === 'events'
    ? eventAmounts.some((value) => value !== undefined) ? eventAmounts.reduce<number>((sum, value) => sum + (value ?? 0), 0) : undefined
    : mayMeasure(row.value);
  if (source.trackerId !== 'lifestyle:water-intake' && explicitNo && amount === undefined) amount = 0;
  const consistent = !observation || observation.state === 'positive';
  const numericCovered = rules.stream === 'events'
    ? explicitNo || Boolean(consistent && snapshot?.details?.reviewed && eventAmounts.length && eventAmounts.every((value) => value !== undefined))
    : amount !== undefined && row.state !== 'unknown';
  const eventCovered = explicitNo || Boolean(consistent && snapshot?.details?.reviewed && row.eventCount);
  const values = [observation, ...eventRows].flatMap((record) =>
    record?.state === 'positive' && record.value?.kind === 'items' ? record.value.itemIds : []);
  const state = linkedDayState(rules, history, date, today, row);
  return { state, amount, events: row.eventCount, items: values, numericCovered, eventCovered };
}

export function manualRecordedAmount(record: ManualProgress | undefined, rules: ChallengeRules) {
  if (record?.state !== 'positive' || record.amount === undefined) return undefined;
  const usesEvents = rules.kind === 'events' || (rules.kind === 'limit' && rules.limitBasis === 'events');
  if (record.metric && record.metric !== (usesEvents ? 'events' : 'measurement')) return undefined;
  return usesEvents ? record.amount : convertChallengeValue(record.amount, record.unit ?? rules.unit ?? '', rules.unit ?? '');
}

function readManual(record: ManualProgress | undefined, rules: ChallengeRules) {
  const amount = record?.state === 'negative' ? 0 : manualRecordedAmount(record, rules);
  const state: ObservationState = record?.state ?? 'missing';
  return {
    state, amount, events: amount ?? 0,
    items: record?.state === 'positive' ? record.items ?? [] : [],
    numericCovered: amount !== undefined, eventCovered: amount !== undefined
  };
}

export const progressLabels = {
  upcoming: 'Not started', progress: 'In progress', reached: 'Target reached',
  missed: 'Target not reached', insufficient: 'Insufficient data',
  paused: 'Paused', archived: 'Archived'
} as const;

export function challengeResult(challenge: Challenge, period: ChallengePeriod, today: LocalDate,
  history: History, manual: Map<LocalDate, ManualProgress>, plants: Plant[]) {
  const { rules } = period;
  const elapsedEnd = !period.end || period.end > today ? today : period.end;
  const closed = Boolean(period.end && period.end < today);
  const excluded = (date: LocalDate) => challenge.breaks.some((span) =>
    date >= span.start && (!span.end || date <= span.end));
  const cells: { date: LocalDate; state: ObservationState; achieved: boolean }[] = [];
  const unique = new Set<string>();
  let total = 0, covered = 0, positiveDays = 0, eligible = 0;
  const daysRule = rules.kind === 'habit' || rules.kind === 'minimum' || (rules.kind === 'abstinence' && rules.everyDay);
  for (const date of calendarDays({ start: period.start, end: elapsedEnd })) {
    if (excluded(date)) continue;
    eligible++;
    const data = rules.source.kind === 'manual' ? readManual(manual.get(date), rules) :
      rules.source.kind === 'plants' ? readManual(undefined, rules) : readTracker(period, date, history, today);
    let achieved = data.state === completionState(rules);
    let known = data.state === 'positive' || data.state === 'negative';
    if (rules.kind === 'minimum') {
      achieved = data.amount !== undefined && data.amount >= rules.target;
      known = data.numericCovered;
    }
    if (rules.kind === 'events' || (rules.kind === 'limit' && rules.limitBasis === 'events')) {
      total += data.events;
      known = data.eventCovered;
    } else if (rules.kind === 'quantity' || (rules.kind === 'limit' && rules.limitBasis === 'quantity')) {
      if (data.amount !== undefined) total += data.amount;
      known = data.numericCovered;
    } else if (rules.kind === 'unique') {
      for (const item of data.items) unique.add(item);
      known = data.state === 'negative' || data.items.length > 0;
    } else if (achieved) total++;
    if (achieved) positiveDays++;
    if (known) covered++;
    cells.push({ date, state: data.state, achieved });
  }

  const diversity = rules.source.kind === 'plants'
    ? plantDiversity(history, plants, { start: period.start, end: elapsedEnd }, excluded) : [];
  if (rules.kind === 'unique') {
    total = rules.source.kind === 'plants' ? diversity.length : unique.size;
    if (rules.source.kind === 'plants') {
      const sourced = new Set(diversity.flatMap(({ sources }) => sources.map(({ date }) => date)));
      covered = sourced.size;
      for (const cell of cells) {
        cell.achieved = sourced.has(cell.date);
        cell.state = cell.achieved ? 'positive' : 'missing';
      }
      positiveDays = covered;
    }
  }
  const scheduledEnd = period.end ?? elapsedEnd;
  const scheduledDays = rules.recurrence === 'once' && rules.end
    ? dayCount({ start: rules.start, end: rules.end })
    : daysRule ? [...calendarDays({ start: period.start, end: scheduledEnd })].filter((date) => !excluded(date)).length : 0;
  const target = rules.kind === 'habit' ? Math.ceil(scheduledDays * rules.target / 100) : daysRule ? scheduledDays : rules.target;
  const completeCoverage = eligible > 0 && covered === eligible;
  const exceeded = rules.kind === 'limit' && total > target + 1e-9;
  const reached = rules.kind === 'limit' ? closed && completeCoverage && !exceeded :
    target > 0 && total + 1e-9 >= target && (!daysRule || Boolean(period.end));
  const inactive = !eligible ? challenge.breaks.find(({ start, end }) =>
    period.start >= start && (!end || period.start <= end))?.reason : undefined;
  const status: keyof typeof progressLabels = period.start > today ? 'upcoming'
    : inactive ?? (exceeded ? 'missed' : reached ? 'reached' : !closed ? 'progress'
    : !completeCoverage ? 'insufficient' : 'missed');
  return { total, target, status, covered, eligible, closed, positiveDays, cells, diversity, items: [...unique].sort() };
}

// Recompute from each period's own rules so corrections, breaks and changes of target
// also apply to the lifetime view. Never add unlike quantities or double-count plants.
function progressMetric(rules: ChallengeRules) {
  if (rules.kind === 'unique') return rules.source.kind === 'plants' ? 'plants' : 'items';
  if (rules.kind === 'limit') return rules.limitBasis ?? 'days';
  return rules.kind === 'quantity' || rules.kind === 'events' ? rules.kind : 'days';
}

export function lifetimeProgress(rows: { period: ChallengePeriod; result: ReturnType<typeof challengeResult> }[], rules: ChallengeRules) {
  const metric = progressMetric(rules);
  const distinct = new Set<string>();
  let total = 0, weeksReached = 0;
  for (const { period, result } of rows) {
    if (period.rules.recurrence === 'week' && result.status === 'reached') weeksReached++;
    if (progressMetric(period.rules) !== metric) continue;
    if (metric === 'plants') {
      for (const { plant } of result.diversity) distinct.add(plant.id);
    } else if (metric === 'items') {
      for (const item of result.items) distinct.add(item);
    } else if (metric === 'quantity') {
      total += convertChallengeValue(result.total, period.rules.unit ?? '', rules.unit ?? '') ?? 0;
    } else total += result.total;
  }
  if (metric === 'items' || metric === 'plants') total = distinct.size;
  const unit = metric === 'quantity' ? rules.unit : total === 1 ? metric.slice(0, -1) : metric;
  return { total, unit, weeksReached };
}
