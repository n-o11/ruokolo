import type { Preferences } from '../data/database';
import { trackerGroups } from './catalogue';
import { challengeKinds, challengeStyles, challengeSymbols, type Challenge, type ManualProgress } from './challenges';
import type { DayDetails, TrackerGroup } from './daily';
import { parseLocalDate } from './local-date';
import { bundledPlants, plantCategories, plantKey, type Plant, type PlantAlias } from './plants';
import { trackerKinds, type DailyObservation, type LogEntry, type TrackerDefinition } from './trackers';

import { patternPeriods, validCriterion, type SavedPattern } from './patterns';

// A ten-year synthetic journal with 50 daily trackers and four repeat entries per day
// uses about 60 MiB of formatted JSON. Allow about twice that before parsing.
export const maxBackupBytes = 128 * 1024 * 1024;

export interface BackupData {
  trackers: TrackerDefinition[];
  dailyObservations: DailyObservation[];
  logEntries: LogEntry[];
  days: DayDetails[];
  groups: TrackerGroup[];
  settings: Preferences[];
  challenges: Challenge[];
  challengeProgress: ManualProgress[];
  plants: Plant[];
  plantAliases: PlantAlias[];
  patterns: SavedPattern[];
}

export interface Backup {
  format: 'eatpattern-backup';
  formatVersion: 2;
  appVersion: string;
  exportedAt: string;
  simpleWater?: boolean;
  data: BackupData;
}

type Check = (value: unknown) => boolean;
const object = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === 'object' && !Array.isArray(value));
const string: Check = (value) => typeof value === 'string';
const id: Check = (value) => typeof value === 'string' && value.trim().length > 0;
const boolean: Check = (value) => typeof value === 'boolean';
const number: Check = (value) => typeof value === 'number' && Number.isFinite(value);
const nonnegative: Check = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const oneOf = (...values: unknown[]): Check => (value) => values.includes(value);
const list = (entry: Check): Check => (value) => Array.isArray(value) && value.every(entry);
const some = (...checks: Check[]): Check => (value) => checks.some((check) => check(value));

const localDate: Check = (value) => {
  if (typeof value !== 'string') return false;
  try { parseLocalDate(value); return true; } catch { return false; }
};
const instant: Check = (value) => typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value) && Number.isFinite(Date.parse(value));

function shape(required: Record<string, Check>, optional: Record<string, Check> = {}): Check {
  return (value) => object(value) &&
    Object.entries(required).every(([key, check]) => Object.hasOwn(value, key) && check(value[key])) &&
    Object.keys(value).every((key) => Object.hasOwn(required, key) ||
      (Object.hasOwn(optional, key) && (value[key] === undefined || optional[key](value[key]))));
}

const state = oneOf('positive', 'negative', 'unknown');
const measure = some(
  shape({ kind: oneOf('number'), amount: number, unit: string }, { measure: oneOf('count', 'quantity', 'duration', 'severity', 'rating') }),
  shape({ kind: oneOf('items'), itemIds: list(id) }),
  shape({ kind: oneOf('text'), text: string })
);
const record = { trackerId: id, date: localDate, state };
const details = { value: measure, note: string, noteOnly: boolean };
const challengeSource = some(
  shape({ kind: oneOf('manual', 'plants') }),
  shape({ kind: oneOf('tracker', 'dietary'), trackerId: id })
);
const challengeRules = shape({
  start: localDate, recurrence: oneOf('once', 'week', 'month', 'year'),
  kind: oneOf(...Object.keys(challengeKinds)), source: challengeSource, target: nonnegative
}, {
  weekStart: oneOf(0,5,6), end: localDate, everyDay: boolean, unit: string, stream: oneOf('daily', 'events'), limitBasis: oneOf('days', 'events', 'quantity')
});

const patternSide = shape({ trackerId: id, criterion: some(
  shape({ kind: oneOf('auto') }),
  shape({ kind: oneOf('presence') }),
  shape({ kind: oneOf('levels'), levels: list(number) }),
  shape({ kind: oneOf('threshold'), operator: oneOf('below', 'atLeast'), value: number, unit: id })
) });

const readingProgress=shape({offeredIds:list(id),currentId:id,lastOfferedDate:localDate,windowStart:localDate,nextUnlockDate:localDate,weekStart:oneOf(0,5,6)});
const readingCheck:Check=value=>object(value)&&Object.entries(value).every(([key,p])=>['kleehase','blattfuchs','farnreh','mooskatze','pilzvogel'].includes(key)&&readingProgress(p)&&object(p)&&new Set(p.offeredIds as string[]).size===(p.offeredIds as string[]).length&&(p.offeredIds as string[]).includes(p.currentId as string));
const gardenShape=shape({version:oneOf(1),highDays:nonnegative,readyThemes:list(oneOf('routine','movement','wellbeing','rest','food')),owned:list(oneOf('kleehase','blattfuchs','farnreh','mooskatze','pilzvogel')),hidden:list(oneOf('kleehase','blattfuchs','farnreh','mooskatze','pilzvogel')),selectedGardens:list(id),currentGarden:id},{reviewedCompanions:list(id),reading:readingCheck});
const gardenStateCheck:Check=(value)=>{
 if(!gardenShape(value)||!object(value))return false;
 const owned=value.owned as string[],hidden=value.hidden as string[],ready=value.readyThemes as string[],selected=value.selectedGardens as string[];
 return Number.isInteger(value.highDays)&&new Set(owned).size===owned.length&&new Set(hidden).size===hidden.length&&new Set(ready).size===ready.length&&new Set(selected).size===selected.length&&hidden.every(id=>owned.includes(id))&&selected.includes('forest')&&selected.includes(value.currentGarden as string);
};

const checks: { [K in keyof BackupData]: Check } = {
  trackers: shape({
    id, name: id, groupId: id, kind: oneOf(...Object.keys(trackerKinds)),
    order: number, enabled: boolean, pinned: boolean, archived: boolean
  }, { sourceId: string, displayUnit: string, simpleWater: boolean, emoji: string, goal: shape({ amount: (v) => nonnegative(v) && Number(v) > 0, unit: id, direction: oneOf('minimum', 'maximum'), source: id }), mode: oneOf('daily', 'repeat'), unit: string, color: string, labels: list(string) }),
  dailyObservations: shape(record, details),
  logEntries: shape({ ...record, id }, {
    ...details, instant, timeZone: string, localTime: string, medicationName: string, createdAt: nonnegative, plantIds: list(id),
    food: shape({}, { name: string, categoryIds: list(id), facts: list(oneOf('animal-derived', 'added-sugar', 'soft-drink')) }),
    meal: shape({}, { ingredients: oneOf('known', 'partial', 'unknown'), occasion: oneOf('main', 'snack') })
  }),
  days: shape({ date: localDate }, { note: string, reviewed: boolean, waterEnough: boolean }),
  groups: shape({ id, name: id, order: number }, { collapsed: boolean }),
  settings: shape({ id: oneOf('preferences'), theme: oneOf('system', 'light', 'dark') }, {
    gardenEnabled:boolean, garden:gardenStateCheck, wellbeingDefaultsInitialized: boolean, disabledDefaultTrackerIds: list(id), weekStart: oneOf(0,5,6), unitSystem: oneOf('metric','us'), language: oneOf('en', 'de'), iconStyle: oneOf('line', 'emoji', 'none'), onboardingComplete: boolean, advancedControls: boolean, showPlantLogging: boolean, lastBackupAt: instant, backupReminderDays: oneOf(7, 30, 90),
    backupReminderSince: instant, favouritePlantIds: list(id)
  }),
  challenges: shape({
    id, name: id, description: string, color: string, style: oneOf(...Object.keys(challengeStyles)),
    symbol: oneOf(...Object.keys(challengeSymbols)), status: oneOf('active', 'paused', 'archived'),
    revisions: list(shape({ effective: localDate, rules: challengeRules })),
    breaks: list(shape({ start: localDate }, { end: localDate, reason: oneOf('paused', 'archived') }))
  }, { showOnToday: boolean }),
  challengeProgress: shape({ challengeId: id, date: localDate, state }, {
    amount: nonnegative, unit: string, metric: oneOf('events', 'measurement'), items: list(id)
  }),
  plants: shape({ id, name: id, category: oneOf(...plantCategories), aliases: list(id) }),
  plantAliases: shape({ key: id, label: id, plantId: id }),
  patterns: shape({ id, name: id, first: patternSide, outcome: patternSide, offset: oneOf(0, 1, 2, 3),
    period: oneOf(...Object.keys(patternPeriods)), compareOffsets: boolean }, { dates: shape({ start: localDate, end: localDate }) })
};

export const backupTables = Object.keys(checks) as (keyof BackupData)[];

function unique<T>(items: T[], key: (item: T) => string, name: string) {
  const keys = new Set(items.map(key));
  if (keys.size !== items.length) throw new Error('Duplicate identifiers in ' + name + '.');
  return keys;
}

function validateRelationships(data: BackupData) {
  const trackers = unique(data.trackers, (item) => item.id, 'trackers');
  const definitions = new Map(data.trackers.map((tracker) => [tracker.id, tracker]));
  unique(data.patterns, (item) => item.id, 'saved patterns');
  for (const pattern of data.patterns) {
    const first = definitions.get(pattern.first.trackerId);
    const outcome = definitions.get(pattern.outcome.trackerId);
    if (!first || !outcome || first.id === outcome.id || !validCriterion(first, pattern.first.criterion) ||
      !validCriterion(outcome, pattern.outcome.criterion) ||
      (pattern.period === 'custom' && (!pattern.dates || pattern.dates.start > pattern.dates.end))) {
      throw new Error('A saved pattern has an invalid tracker, condition, or period.');
    }
  }
  const groups = new Set([...unique(data.groups, (item) => item.id, 'groups'), ...trackerGroups.map(({ id }) => id), 'work']);
  const plants = unique([...bundledPlants, ...data.plants], (item) => item.id, 'plants');
  const challenges = unique(data.challenges, (item) => item.id, 'challenges');
  unique(data.dailyObservations, ({ trackerId, date }) => JSON.stringify([trackerId, date]), 'daily observations');
  unique(data.logEntries, (item) => item.id, 'repeat events');
  unique(data.days, (item) => item.date, 'day notes and reviews');
  unique(data.settings, (item) => item.id, 'settings');
  unique(data.plantAliases, (item) => item.key, 'aliases');
  unique(data.challengeProgress, ({ challengeId, date }) => JSON.stringify([challengeId, date]), 'manual progress');
  if (data.trackers.some(({ groupId }) => !groups.has(groupId)) ||
      [...data.dailyObservations, ...data.logEntries].some((row) =>
        !trackers.has(row.trackerId) || (row.state !== 'positive' && 'value' in row && row.value !== undefined))) {
    throw new Error('An observation, event or tracker has an invalid relationship.');
  }
  if (data.logEntries.some((row) => row.food?.categoryIds?.some((key) => !trackers.has(key)) ||
      row.plantIds?.some((key) => !plants.has(key))) ||
      data.plantAliases.some((row) => !plants.has(row.plantId) || plantKey(row.label) !== row.key) ||
      data.settings.some((row) => row.favouritePlantIds?.some((key) => !plants.has(key)))) {
    throw new Error('A food category, plant or alias reference is invalid.');
  }
  if (data.challengeProgress.some((row) => !challenges.has(row.challengeId))) throw new Error('Manual progress references a missing challenge.');
  for (const challenge of data.challenges) {
    if (!challenge.revisions.length || challenge.revisions.some(({ effective, rules }, index) =>
      (index > 0 && effective <= challenge.revisions[index - 1].effective) ||
      Boolean(rules.end && rules.end < rules.start) ||
      ('trackerId' in rules.source && !trackers.has(rules.source.trackerId))) ||
      challenge.breaks.some(({ start, end }, index) =>
        Boolean(end && end < start) ||
        (index > 0 && (!challenge.breaks[index - 1].end || start <= challenge.breaks[index - 1].end!)))) {
      throw new Error('A challenge has an invalid schedule or tracker reference.');
    }
  }
}

export function validateBackup(input: unknown): Backup {
  if (!object(input) || input.format !== 'eatpattern-backup') throw new Error('Choose a Ruokolo or EatPattern JSON backup.');
  if (input.formatVersion !== 1 && input.formatVersion !== 2) throw new Error('This backup format version is unsupported.');
  const raw = input.data;
  const expected = input.formatVersion === 1 ? backupTables.filter((name) => name !== 'patterns') : backupTables;
  if (input.simpleWater !== undefined && !boolean(input.simpleWater)) throw new Error('Invalid water preference.');
  if (!id(input.appVersion) || !instant(input.exportedAt) || !object(raw) ||
    Object.keys(raw).length !== expected.length) throw new Error('The backup metadata or table list is invalid.');
  for (const table of expected) {
    if (!list(checks[table])(raw[table])) throw new Error('Invalid or missing records in ' + table + '.');
  }
  const data = (input.formatVersion === 1 ? { ...raw, patterns: [] } : raw) as unknown as BackupData;
  const backup = { ...input, formatVersion: 2, data } as Backup;
  validateRelationships(backup.data);
  return backup;
}
