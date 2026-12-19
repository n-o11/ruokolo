import { groupedObservation, groupedParent } from './grouped-input';
import { get } from 'svelte/store';
import { unitSystem } from '../i18n';
import { preferredUnit, unitDefinitions, convertUnit } from './units';
import { numberLocale } from '../i18n';
import { sortTrackers, type TrackerGroup, assessAbstinence, isMealOrigin, type DayDetails, type DaySnapshot } from './daily';
import { shiftLocalDate, type LocalDate } from './local-date';
import { dayCount, type DateRange } from './periods';
import type { DailyObservation, LogEntry, ObservationState, ObservationValue, TrackerDefinition } from './trackers';

import { defaultTrackers } from './catalogue';
import { acceptsPresence, needsValue, numericInput, ratingLabels, recordedLabel } from './tracker-input';
import { plantLogTrackerId } from './plants';

export type History = Map<LocalDate, DaySnapshot>;
export type DisplayState = ObservationState | 'future';
type Numeric = Extract<ObservationValue, { kind: 'number' }>;

const emptyDay: DaySnapshot = { observations: [], events: [] };

export function indexHistory(observations: DailyObservation[], events: LogEntry[], details: DayDetails[]): History {
  const history: History = new Map();
  function day(date: LocalDate) {
    let entry = history.get(date);
    if (!entry) {
      entry = { observations: [], events: [] };
      history.set(date, entry);
    }
    return entry;
  }
  for (const observation of observations) day(observation.date).observations.push(observation);
  const seen = new Set<string>();
  for (const event of events) {
    if (seen.has(event.id)) continue;
    seen.add(event.id);
    day(event.date).events.push(event);
  }
  for (const detail of details) day(detail.date).details = detail;
  return history;
}

function numeric(record?: DailyObservation | LogEntry) {
  return record?.state === 'positive' && record.value?.kind === 'number' && Number.isFinite(record.value.amount)
    ? record.value : undefined;
}

const catalogueTrackers = new Map(defaultTrackers.map((tracker) => [tracker.id, tracker]));

export function trackerDay(history: History, definition: string | TrackerDefinition, date: LocalDate, today: LocalDate) {
  const trackerId = typeof definition === 'string' ? definition : definition.id;
  const tracker = typeof definition === 'string' ? catalogueTrackers.get(definition) : definition;
  const day = history.get(date) ?? emptyDay;
  const savedObservation = groupedObservation(trackerId,date,[...day.observations,...day.events.filter(r=>groupedParent(r.trackerId)===trackerId)]);
  const observation=savedObservation?.state==='positive'&&savedObservation.noteOnly?undefined:savedObservation;
  const events = day.events.filter((event) => event.trackerId === trackerId ||
    event.food?.categoryIds?.includes(trackerId));
  const evidence = events.filter((event) => event.state === 'positive');
  const counted = evidence.filter(({ trackerId }) => trackerId !== plantLogTrackerId);
  const assessment = assessAbstinence(trackerId, day);
  const conflicting = !assessment && (!tracker || acceptsPresence(tracker)) &&
    (observation?.state === 'negative' || events.some((event) => event.state === 'negative')) &&
    (observation?.state === 'positive' || evidence.length > 0);
  let state: DisplayState = observation?.state ?? 'missing';
  if (evidence.length) state = 'positive';
  else if (!observation) {
    if (events.some((event) => event.state === 'unknown')) state = 'unknown';
    else if (events.some((event) => event.state === 'negative')) state = 'negative';
  }
  if (assessment?.status === 'contradicted') state = 'negative';
  else if (assessment?.status === 'uncertain') state = 'unknown';
  const label = tracker ? recordedLabel(tracker, observation) : undefined;
  const incomplete = Boolean(tracker && needsValue(tracker, observation));
  if (tracker && !acceptsPresence(tracker)) {
    state = incomplete ? 'unknown' : observation?.state ??
      (counted.some((event) => recordedLabel(tracker, event) !== undefined) ? 'positive' : counted.length ? 'unknown' : 'missing');
  }
  if (date > today) state = 'future';
  return {
    waterEnough: trackerId === 'lifestyle:water-intake' ? day.details?.waterEnough : undefined,
    state, recorded: Boolean(observation || events.length), assessment, conflicting,
    label: incomplete ? 'Needs a value' : label, incomplete,
    eventCount: counted.length, value: tracker ? numericInput(tracker, observation) : numeric(observation),
    eventValues: counted.flatMap((event) => (tracker ? numericInput(tracker, event) : numeric(event)) ?? [])
  };
}

const conversions: Record<string, { unit: string; multiplier: number; measure: string }> = {
  min: { unit: 'h', multiplier: 1 / 60, measure: 'duration' },
  minutes: { unit: 'h', multiplier: 1 / 60, measure: 'duration' },
  h: { unit: 'h', multiplier: 1, measure: 'duration' },
  hr: { unit: 'h', multiplier: 1, measure: 'duration' },
  hours: { unit: 'h', multiplier: 1, measure: 'duration' },
  ml: { unit: 'L', multiplier: .001, measure: 'quantity' },
  l: { unit: 'L', multiplier: 1, measure: 'quantity' },
  g: { unit: 'g', multiplier: 1, measure: 'quantity' },
  kg: { unit: 'g', multiplier: 1000, measure: 'quantity' },
  km: { unit: 'km', multiplier: 1, measure: 'quantity' },
  m: { unit: 'km', multiplier: .001, measure: 'quantity' },
  mi: { unit: 'km', multiplier: 1.609344, measure: 'quantity' }
};

export function normalizedMeasurement(value: Numeric) {
  const definition = unitDefinitions[value.unit.toLowerCase()];
  if(definition && value.measure==='quantity') {
    const unit=['cm','in'].includes(value.unit.toLowerCase()) ? 'cm' : ({volume:'L',distance:'km',mass:'g',temperature:'°C'} as Record<string,string>)[definition[0]];
    if(unit)return {measure:value.measure,amount:convertUnit(value.amount,value.unit,unit)!,unit};
  }
  const measure = value.measure ?? 'recorded value';
  const conversion = conversions[value.unit.toLowerCase()];
  const compatible = conversion?.measure === measure ? conversion : undefined;
  return { measure, amount: value.amount * (compatible?.multiplier ?? 1), unit: compatible?.unit ?? value.unit };
}

export interface ValueSummary {
  unit: string;
  measure: string;
  source: 'Daily values' | 'Event values';
  samples: number;
  total: number;
  average: number;
  min: number;
  max: number;
}

export function summarizeTracker(history: History, definition: string | TrackerDefinition, range: DateRange, today: LocalDate) {
  const tracker = typeof definition === 'string' ? catalogueTrackers.get(definition) : definition;
  const labels = tracker && (tracker.kind === 'rating' || tracker.kind === 'severity' || tracker.groupId === 'symptoms' || tracker.id.startsWith('menstruation:'))
    ? ratingLabels(tracker.kind === 'rating' ? tracker : { ...tracker, kind: 'severity' }) : [];
  const distribution = labels.map((label) => ({ label, count: 0 }));
  let incomplete = 0, unmeasured = 0;
  let enoughWater = 0, notEnoughWater = 0;
  const end = today < range.end ? today : range.end;
  const days = dayCount({ start: range.start, end });
  let positive = 0, negative = 0, unknown = 0, events = 0, observed = 0, longest = 0, consecutive = 0;
  let previousPositive: LocalDate | undefined;
  const values = new Map<string, ValueSummary>();

  function add(value: Numeric, source: ValueSummary['source']) {
    const { measure, amount, unit } = normalizedMeasurement(value);
    const key = JSON.stringify([source, measure, unit]);
    const entry = values.get(key) ?? { unit, measure, source, samples: 0, total: 0, average: 0, min: amount, max: amount };
    entry.samples++;
    entry.total += amount;
    entry.average = entry.total / entry.samples;
    entry.min = Math.min(amount, entry.min);
    entry.max = Math.max(amount, entry.max);
    values.set(key, entry);
  }

  for (const date of [...history.keys()].filter((date) => date >= range.start && date <= end).sort()) {
    const cell = trackerDay(history, definition, date, today);
    if (cell.recorded) observed++;
    if (cell.waterEnough === true) enoughWater++;
    if (cell.waterEnough === false) notEnoughWater++;
    if (cell.incomplete) incomplete++;
    if (cell.value?.measure === 'rating' || cell.value?.measure === 'severity') {
      const bucket = distribution[cell.value.amount - 1];
      if (bucket) bucket.count++;
    }
    if (cell.state === 'positive') {
      positive++;
      if (tracker?.id === 'lifestyle:water-intake' && !cell.value) unmeasured++;
      consecutive = previousPositive && shiftLocalDate(previousPositive, 1) === date ? consecutive + 1 : 1;
      longest = Math.max(longest, consecutive);
      previousPositive = date;
    }
    if (cell.state === 'negative') negative++;
    if (cell.state === 'unknown') unknown++;
    events += cell.eventCount;
    if (cell.value) add(cell.value, 'Daily values');
    for (const value of cell.eventValues) add(value, 'Event values');
  }
  return { days, observed, enoughWater, notEnoughWater, unmeasured, positive, negative, unknown, missing: days - positive - negative - unknown, incomplete, distribution, events, longest, values: [...values.values()].map(value => { const unit=tracker?.displayUnit || preferredUnit(value.unit,get(unitSystem)); if(convertUnit(1,value.unit,unit)===undefined)return value; return {...value,unit,total:convertUnit(value.total,value.unit,unit)! + (value.samples-1)*convertUnit(0,value.unit,unit)!,average:convertUnit(value.average,value.unit,unit)!,min:convertUnit(value.min,value.unit,unit)!,max:convertUnit(value.max,value.unit,unit)!}; }) };
}

export function historicalTrackers(trackers: TrackerDefinition[], history: History, groups?: TrackerGroup[]) {
  const used = new Set<string>();
  for (const day of history.values()) {
    if (day.details?.waterEnough !== undefined) used.add('lifestyle:water-intake');
    for (const record of day.observations) {used.add(record.trackerId); const parent=groupedParent(record.trackerId);if(parent)used.add(parent);}
    for (const record of day.events) {
      used.add(record.trackerId);const parent=groupedParent(record.trackerId);if(parent)used.add(parent);
      for (const id of record.food?.categoryIds ?? []) used.add(id);
    }
  }
  const visible = trackers.filter((tracker) => (tracker.enabled && !tracker.archived) || used.has(tracker.id));
  if (!groups) return visible;
  const order = new Map(groups.map(({ id }, index) => [id, index]));
  return visible.sort((a, b) => (order.get(a.groupId) ?? groups.length) - (order.get(b.groupId) ?? groups.length) || sortTrackers(a, b));
}

export function summarizeGroup(history: History, ids: string[], range: DateRange, today: LocalDate) {
  const selected = new Set(ids);
  const includes = (id: string) => selected.has(id) || selected.has(groupedParent(id) ?? id);
  let positiveDays = 0, negativeDays = 0, observedDays = 0, eventCount = 0, uncertainDays = 0;
  const ingredients = { known: 0, partial: 0, unknown: 0, missing: 0 };
  const origins = new Map<string, number>();
  for (const [date, day] of history) {
    if (date < range.start || date > range.end || date > today) continue;
    const states = ids.map((id) => trackerDay(history, id, date, today));
    if (states.some(({ recorded }) => recorded)) observedDays++;
    if (states.some(({ state }) => state === 'positive')) positiveDays++;
    if (ids.length && states.every(({ state, recorded }) => state === 'negative' && recorded)) negativeDays++;
    const meals = day.events.filter((event) => includes(event.trackerId) && isMealOrigin(event.trackerId) && event.state === 'positive');
    for (const event of meals) {
      ingredients[event.meal?.ingredients ?? 'missing']++;
      origins.set(event.trackerId, (origins.get(event.trackerId) ?? 0) + 1);
    }
    if (meals.some((event) => event.meal?.ingredients === 'partial' || event.meal?.ingredients === 'unknown') ||
      (selected.has('meals:uncertain-ingredients') && day.observations.some((record) =>
        record.trackerId === 'meals:uncertain-ingredients' && record.state !== 'negative'))) uncertainDays++;
    eventCount += day.events.filter((event) => event.state === 'positive' && event.trackerId !== plantLogTrackerId &&
      (includes(event.trackerId) || event.food?.categoryIds?.some((id) => selected.has(id)))).length;
  }
  const days = dayCount({ start: range.start, end: range.end > today ? today : range.end });
  return { days, positiveDays, negativeDays, observedDays, eventCount, uncertainDays, ingredients, origins };
}

const numberFormat = { format: (value: number) => new Intl.NumberFormat(numberLocale(), { maximumFractionDigits: 3 }).format(value) };
export function displayNumber(value: number) {
  return numberFormat.format(value);
}
