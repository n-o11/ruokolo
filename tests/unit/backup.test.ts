import {repairWellbeingDefaults} from '../../src/lib/data/wellbeing-defaults';
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { EatPatternDatabase } from '../../src/lib/data/database';
import { collectBackup, eraseJournal, restoreBackup } from '../../src/lib/data/backup';
import { validateBackup } from '../../src/lib/domain/backup';
import { encodeCsv, exportCsv } from '../../src/lib/domain/csv';
import { parseLocalDate } from '../../src/lib/domain/local-date';
import type { ChallengeRules } from '../../src/lib/domain/challenges';

const first = parseLocalDate('2024-12-30');
const second = parseLocalDate('2025-01-06');
const timestamp = '2025-01-08T12:00:00.000Z';
let source: EatPatternDatabase;
let target: EatPatternDatabase;

beforeEach(async () => {
  source = new EatPatternDatabase('backup-source-test');
  target = new EatPatternDatabase('backup-target-test');
  await Promise.all([source.open(), target.open()]);
});
afterEach(async () => { await Promise.all([source.delete(), target.delete()]); });

async function fixture() {
  const rules: ChallengeRules = { start: first, kind: 'days', recurrence: 'week', source: { kind: 'manual' }, target: 2 };
  await source.groups.add({ id: 'custom-group', name: 'Synthetic group', order: 10, collapsed: true });
  await source.trackers.add({ id: 'custom-tracker', groupId: 'custom-group', name: 'Synthetic tracker', kind: 'quantity',
    order: 1, enabled: true, archived: false, pinned: true, unit: 'mL' });
  await source.trackers.add({ id: 'custom-rating', groupId: 'custom-group', name: 'Synthetic rating', kind: 'rating',
    order: 2, enabled: true, archived: false, pinned: false, labels: ['Quiet', 'Busy'] });
  await source.setDailyObservation('custom-rating', first, { state: 'positive', value: { kind: 'number', amount: 2, unit: 'score', measure: 'rating' } });
  await source.setDailyObservation('lifestyle:mood', first, { state: 'positive' });
  await source.logEntries.add({ id: 'synthetic-intake', trackerId: 'medication:painkillers', date: first, state: 'positive', medicationName: 'Example product' });
  await source.plants.add({ id: 'plant:custom:fixture', name: 'Test herb', category: 'Herbs', aliases: [] });
  await source.plantAliases.add({ key: 'herb alias', label: 'Herb alias', plantId: 'plant:custom:fixture' });
  await source.updatePreferences({ theme: 'dark', advancedControls: true, showPlantLogging: true, backupReminderDays: 30, lastBackupAt: timestamp, favouritePlantIds: ['plant:custom:fixture'] });
  await source.setDailyObservation('custom-tracker', first, { state: 'positive', value: { kind: 'number', amount: 0, unit: 'mL' } });
  await source.setDailyObservation('food:fruit', second, { state: 'unknown' });
  await source.logEntries.add({ id: 'repeat-fixture', trackerId: 'food:fruit', date: first, state: 'positive',
    food: { name: 'Unmodified meal name', categoryIds: ['food:vegetables'] }, plantIds: ['plant:custom:fixture', 'plant:apple'] });
  await source.updateDay(first, { note: 'Sample note', reviewed: true });
  await source.challenges.add({ id: 'fixture-challenge', name: 'Test goal', description: '', symbol: 'circle', style: 'circles',
    color: '#61826b', status: 'active', showOnToday: true, breaks: [],
    revisions: [{ effective: first, rules }, { effective: second, rules: { ...rules, target: 4 } }] });
  await source.challengeProgress.add({ challengeId: 'fixture-challenge', date: first, state: 'negative' });
  await source.patterns.add({ id: 'fixture-pattern', name: 'Food and Mood', offset: 1, period: 'days30', compareOffsets: true,
    first: { trackerId: 'food:fruit', criterion: { kind: 'presence' } },
    outcome: { trackerId: 'custom-rating', criterion: { kind: 'levels', levels: [1] } } });
  await repairWellbeingDefaults(source);
  return collectBackup(source, timestamp);
}

it('restores a complete JSON round trip including IDs, historical rules and preferences', async () => {
  const backup = await fixture();
  await target.updateDay(second, { note: 'Replace this fixture' });
  await restoreBackup(JSON.parse(JSON.stringify(backup)), target);
  expect(JSON.stringify(await collectBackup(target, timestamp))).toBe(JSON.stringify(backup));
  const events = exportCsv(backup.data, 'events', second);
  expect(events).toContain('"Unmodified meal name"');
  expect(exportCsv(backup.data, 'daily', second)).toContain(',0,"mL",');
});

it('rejects invalid versions, dates, duplicates and orphan records before any write', async () => {
  const backup = await fixture();
  await expect(restoreBackup({ ...backup, formatVersion: 99 }, source)).rejects.toThrow('unsupported');
  const malformed = structuredClone(backup);
  malformed.data.logEntries[0].date = '2024-02-31' as typeof first;
  expect(() => validateBackup(malformed)).toThrow('logEntries');
  const duplicated = structuredClone(backup);
  duplicated.data.dailyObservations.push(duplicated.data.dailyObservations[0]);
  expect(() => validateBackup(duplicated)).toThrow('Duplicate');
  const orphan = structuredClone(backup);
  orphan.data.logEntries[0].plantIds = ['plant:missing'];
  await expect(restoreBackup(orphan, source)).rejects.toThrow('reference');
  expect(await collectBackup(source, timestamp)).toEqual(backup);
});

it('rolls back every table if a write fails after earlier tables were replaced', async () => {
  const backup = await fixture();
  await target.updateDay(first, { note: 'Keep this note' });
  await target.setDailyObservation('food:dairy', first, { state: 'negative' });
  const before = await collectBackup(target, timestamp);
  target.challengeProgress.hook('creating', () => { throw new Error('Synthetic final-table write failure'); });
  await expect(restoreBackup(backup, target)).rejects.toThrow('Synthetic');
  expect(await collectBackup(target, timestamp)).toEqual(before);
});

it('clears only the selected journal and reseeds default trackers', async () => {
  await fixture();
  await target.updateDay(first, { note: 'Independent test database' });
  await eraseJournal(source);
  const clean = await collectBackup(source, timestamp);
  expect(clean.data.trackers.every((tracker) => !tracker.enabled)).toBe(true);
  for (const name of Object.keys(clean.data) as (keyof typeof clean.data)[]) {
    if (name !== 'trackers') expect(clean.data[name]).toHaveLength(0);
  }
  expect((await target.days.get(first))?.note).toBe('Independent test database');
});

it('escapes CSV quotes, newlines and spreadsheet formula prefixes while retaining numeric zero', () => {
  expect(encodeCsv([[0, -2, 'a,"b"\nc', '=1+2', '  @X', '\ttext', '＝1']])).toBe(
    '\uFEFF0,-2,"a,""b""\nc","\'=1+2","\'  @X","\'\ttext","\'＝1"\r\n'
  );
});

it('accepts a legacy EatPattern version 1 backup and starts with no saved patterns', async () => {
  const snapshot = await fixture();
  const { patterns, ...data } = snapshot.data;
  expect(patterns).toHaveLength(1);
  await restoreBackup({ ...snapshot, formatVersion: 1, data }, target);
  expect(await target.patterns.count()).toBe(0);
  expect(await target.dailyObservations.toArray()).toEqual(data.dailyObservations);
  expect(await target.challenges.toArray()).toEqual(data.challenges);
});
