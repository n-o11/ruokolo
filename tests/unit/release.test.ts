import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import type { LogEntry } from '../../src/lib/domain/trackers';
import baseline from './v090.json';
import { collectBackup, restoreBackup } from '../../src/lib/data/backup';
import { db } from '../../src/lib/data/database';
import { readConfiguration } from '../../src/lib/data/configuration';
import { answerWater, answerPresence, changeEvent, changeObservation, ReviewEntry } from '../../src/lib/data/logging';
import { deleteChallenge, readDayChallenges, saveChallenge, toggleDaily } from '../../src/lib/data/challenges';
import { readJournal } from '../../src/lib/data/journal';
import { challengePeriods, challengeResult, reviseChallenge } from '../../src/lib/domain/challenges';
import { validateBackup } from '../../src/lib/domain/backup';
import { parseLocalDate } from '../../src/lib/domain/local-date';
import { templates, templateRules } from '../../src/lib/domain/templates';
import { hydrationGoal } from '../../src/lib/domain/tracker-input';
import { periodAnswers } from '../../src/lib/domain/patterns';
import { insightSummary } from '../../src/lib/domain/insight-presentation';

const date = parseLocalDate('2025-01-08');
const tomorrow = parseLocalDate('2025-01-09');
const water = 'lifestyle:water-intake';
const snack = 'abstinence:snack-free';
const yoga = 'lifestyle:yoga';
const yes = { state: 'positive' } as const;
const goal = validateBackup(baseline).data.challenges[0];
const rules = goal.revisions[0].rules;
const metadata = { name: 'Snack-free', description: '', symbol: goal.symbol, style: goal.style, color: goal.color };

let upgradedBaseline: Awaited<ReturnType<typeof collectBackup>>['data'];
beforeEach(async () => { await restoreBackup(baseline); upgradedBaseline=(await collectBackup()).data;
 for(const table of ['dailyObservations','logEntries','days','groups','challenges','challengeProgress','plants','plantAliases','patterns'] as const)expect(upgradedBaseline[table]).toEqual(baseline.data[table]);
 for(const tracker of baseline.data.trackers)expect(upgradedBaseline.trackers.find(t=>t.id===tracker.id)).toEqual(tracker);
 for(const id of ['lifestyle:energy-level','lifestyle:mood','lifestyle:stress-level'])expect(upgradedBaseline.trackers.find(t=>t.id===id)?.enabled).toBe(true);
});

it('reopens the v0.9.0 journal and re-exports all original rows unchanged', async () => {
  db.close();
  await db.open();
  expect((await collectBackup()).data).toEqual(upgradedBaseline);
  expect((await readConfiguration()).trackers.some(row => row.id === snack)).toBe(true);
  await saveChallenge(undefined, metadata, { ...rules, kind: 'abstinence', source: { kind: 'dietary', trackerId: snack } }, date);
  const challenge = (await db.challenges.toArray()).find(row => row.id !== goal.id)!;
  await expect(toggleDaily(challenge.id, date, date)).rejects.toThrow(/conflict/);
  const period = [...challengePeriods(challenge.revisions, tomorrow)][0];
  const result = async () => challengeResult(challenge, period, tomorrow, (await readJournal()).history, new Map(), []);
  expect((await result()).total).toBe(0);
  await toggleDaily(challenge.id, tomorrow, tomorrow);
  expect((await result()).total).toBe(1);
  validateBackup(await collectBackup());
});

it.each([
  [snack, 'food:fruit', { meal: { occasion: 'snack' as const } }],
  ['abstinence:added-sugar-free', 'food:fruit', { food: { facts: ['added-sugar' as const] } }],
  ['abstinence:caffeine-free', 'food:caffeinated-drinks', {}],
  ['abstinence:alcohol-free', 'food:alcohol', {}]
] satisfies [string, string, Partial<LogEntry>][])('rejects conflicts in either logging order for %s', async (claim, trackerId, details) => {
  const event = { ...details, ...yes, id: 'event', date: tomorrow, trackerId };
  const undo = await changeObservation(claim, tomorrow, yes);
  await expect(changeEvent(event.id, event)).rejects.toThrow(/Conflicting/);
  expect(await db.logEntries.get(event.id)).toBeUndefined();
  await undo();
  await changeEvent(event.id, event);
  await expect(changeObservation(claim, tomorrow, yes)).rejects.toThrow(/Conflicting/);
  expect(await db.getDailyObservation(claim, tomorrow)).toBeUndefined();
});

it('synchronizes disabled tracker check-offs without deleting detailed records', async () => {
  await toggleDaily(goal.id, date, date);
  expect(await db.getDailyObservation(yoga, date)).toMatchObject(yes);
  await toggleDaily(goal.id, date, date);
  expect(await db.getDailyObservation(yoga, date)).toBeUndefined();
  await changeObservation(yoga, date, { ...yes, note: 'keep' });
  await expect(toggleDaily(goal.id, date, date)).rejects.toThrow(/preserved/);
  await db.challengeProgress.put({ challengeId: goal.id, date, ...yes });
  await deleteChallenge(goal.id);
  const { data } = validateBackup(await collectBackup());
  expect(data.challenges).toEqual([]);
  expect(data.challengeProgress).toEqual([]);
  expect(data.trackers).toEqual(upgradedBaseline.trackers);
  expect(await db.getDailyObservation(yoga, date)).toMatchObject({ note: 'keep' });
});

it('separates simple hydration from measured samples and minimum coverage', async () => {
  await db.trackers.update(water, { simpleWater: true });
  await changeObservation(water, tomorrow, { ...yes, value: { kind: 'text', text: hydrationGoal } });
  const backup = await collectBackup();
  expect(backup.simpleWater).toBe(true);
  expect(backup.data.trackers).toEqual(upgradedBaseline.trackers);
  expect(() => validateBackup({ ...backup, simpleWater: 'yes' })).toThrow(/water preference/);
  await restoreBackup(JSON.parse(JSON.stringify(backup)));
  const { trackers, history } = await readJournal();
  const tracker = trackers.find(row => row.id === water)!;
  expect(tracker.simpleWater).toBe(true);
  const summary = insightSummary(history, tracker, { start: date, end: tomorrow }, tomorrow);
  expect(summary.stats.unmeasured).toBe(1);
  expect(summary.series).toMatchObject({ samples: 1, average: 0.75 });
  expect(challengeResult(goal, { start: date, end: tomorrow, rules: { ...rules, kind: 'minimum',
    source: { kind: 'tracker', trackerId: water }, target: 0.5, unit: 'L' } }, tomorrow, history, new Map(), []))
    .toMatchObject({ total: 1, covered: 1 });
});

it('applies date corrections now and keeps prior closed periods intact', () => {
  const changed = reviseChallenge(goal.revisions, { ...rules, start: date, end: tomorrow }, date);
  expect([...challengePeriods(changed, date)]).toMatchObject([{ start: date, end: tomorrow }]);
  const extended = reviseChallenge(changed, { ...rules, start: date }, date);
  expect([...challengePeriods(extended, date)][0].end).toBe('2025-01-12');
  const later = parseLocalDate('2025-01-15');
  const revised = reviseChallenge(goal.revisions, { ...rules, start: later }, later);
  expect([...challengePeriods(revised, later)]).toMatchObject([{ start: rules.start, end: '2025-01-12' }, { start: later }]);
});

it('retains the original week after two consecutive future start corrections', () => {
  const later = parseLocalDate('2025-01-15');
  const first = reviseChallenge(goal.revisions, { ...rules, start: parseLocalDate('2025-01-17') }, later);
  const second = reviseChallenge(first, { ...rules, start: parseLocalDate('2025-01-18') }, later);
  expect([...challengePeriods(second, later)]).toMatchObject([
    { start: rules.start, end: '2025-01-12' }, { start: '2025-01-18' }
  ]);
});

it('does not count a negative event without an explicit daily avoidance observation', async () => {
  await changeEvent('negative', { state: 'negative', date, trackerId: yoga, id: 'negative' });
  const period = { start: date, end: tomorrow, rules: { ...rules, kind: 'abstinence' as const } };
  expect(challengeResult(goal, period, tomorrow, (await readJournal()).history, new Map(), []).total).toBe(0);
});

it('keeps seven fixed days across the December 14 calendar boundary', () => {
  const start = parseLocalDate('2026-12-12');
  const end = parseLocalDate('2026-12-18');
  const fixed = templateRules(templates.find(template => template.id === 'snack'), start);
  expect(fixed).toMatchObject({ start, end, recurrence: 'once', target: 7 });
  const challenge = { ...goal, revisions: reviseChallenge([], fixed, start) };
  const periods = [...challengePeriods(challenge.revisions, end)];
  expect(periods).toEqual([{ start, end, rules: fixed }]);
  for (const day of [start, parseLocalDate('2026-12-14'), end]) {
    expect(challengeResult(challenge, periods[0], day, new Map(), new Map(), []))
      .toMatchObject({ total: 0, target: 7 });
  }
  challenge.breaks = [{ start, end: start }];
  expect(challengeResult(challenge, periods[0], end, new Map(), new Map(), []).target).toBe(7);
});

it('does not defer schedule corrections or create revisions for equivalent editor output', () => {
  const start = parseLocalDate('2026-12-12');
  const weekly = { ...rules, start };
  const revisions = reviseChallenge([], weekly, start);
  expect(reviseChallenge(revisions, { target: weekly.target, source: weekly.source, kind: weekly.kind, recurrence: weekly.recurrence, start }, start)).toBe(revisions);
  const fixed = { ...weekly, recurrence: 'once' as const, end: parseLocalDate('2026-12-18') };
  expect(reviseChallenge(revisions, fixed, start)).toEqual([{ effective: start, rules: fixed }]);
  expect(reviseChallenge(revisions, { ...weekly, recurrence: 'once' }, start)).toHaveLength(1);
});

it('offers travel without rewriting an older journal and restores travel answers and saved patterns', async () => {
  const travel = (await readConfiguration()).trackers.filter(row => row.groupId === 'travel');
  expect(travel).toHaveLength(8);
  expect((await collectBackup()).data).toEqual(upgradedBaseline);
  const tracker = travel[0];
  await db.trackers.put({ ...tracker, enabled: true });
  await answerPresence(tracker.id, tomorrow, 'negative');
  await db.patterns.put({
    id: 'travel-pattern', name: 'Travel and yoga', offset: 1, period: 'days30', compareOffsets: false,
    first: { trackerId: tracker.id, criterion: { kind: 'presence' } },
    outcome: { trackerId: yoga, criterion: { kind: 'presence' } }
  });
  const backup = JSON.parse(JSON.stringify(await collectBackup()));
  await restoreBackup(baseline);
  await restoreBackup(backup);
  expect((await collectBackup()).data).toEqual(backup.data);
});

it('quick corrections preserve notes, reject stale undo and protect detailed evidence', async () => {
  await changeObservation(yoga, tomorrow, { state: 'unknown', note: 'Keep me' });
  const { undo } = await answerPresence(yoga, tomorrow, 'negative');
  expect(await db.getDailyObservation(yoga, tomorrow)).toMatchObject({ state: 'negative', note: 'Keep me' });
  await expect(answerPresence(yoga, tomorrow, 'negative')).rejects.toThrow(ReviewEntry);
  await answerPresence(yoga, tomorrow, 'positive');
  expect(await undo()).toBe(false);
  await changeObservation(yoga, tomorrow, { ...yes, value: { kind: 'number', amount: 20, unit: 'min' } });
  await expect(answerPresence(yoga, tomorrow, 'negative')).rejects.toThrow(ReviewEntry);
  await changeObservation(yoga, tomorrow, { state: 'negative' });
  await changeEvent('session', { ...yes, id: 'session', trackerId: yoga, date: tomorrow });
  await expect(answerPresence(yoga, tomorrow, 'negative')).rejects.toThrow(ReviewEntry);
  const period = [...challengePeriods(goal.revisions, tomorrow)][0];
  const result = challengeResult(goal, period, tomorrow, (await readJournal()).history, new Map(), []);
  const journal = await readJournal();
  const answers = periodAnswers(journal.history, journal.trackers.find(t => t.id === yoga)!, { start: tomorrow, end: tomorrow }, tomorrow);
  expect(answers.counts).toEqual({ positive: 0, negative: 0, unknown: 0, conflict: 1, missing: 0 });
  expect(result.cells.find(cell => cell.date === tomorrow)).toMatchObject({ state: 'unknown', achieved: false });
});

it('checks off a previous manual habit exactly once and guards Undo against a later edit', async () => {
  await saveChallenge(undefined, { ...metadata, name: 'Stretch', showOnToday: true },
    { start: date, source: { kind: 'manual' }, kind: 'habit', recurrence: 'week', target: 100 }, date);
  const row = async () => (await readDayChallenges(date, tomorrow)).find(item => item.name === 'Stretch')!;
  const id = (await row()).challenge.id;
  const undo = await toggleDaily(id, date, tomorrow);
  expect(await row()).toMatchObject({ total: 1, done: true });
  expect(await db.challengeProgress.get([id, tomorrow])).toBeUndefined();
  expect(await undo()).toBe(true);
  expect((await row()).total).toBe(0);
  const stale = await toggleDaily(id, date, tomorrow);
  await db.challengeProgress.put({ challengeId: id, date, state: 'unknown' });
  expect(await stale()).toBe(false);
  expect((await row()).record?.state).toBe('unknown');
});

it('keeps the water answer separate through measurement, backup, undo and later corrections', async () => {
  const undo = await answerWater(tomorrow, false);
  expect(await db.getDailyObservation(water, tomorrow)).toBeUndefined();
  await changeObservation(water, tomorrow, { ...yes, value: { kind: 'number', amount: 0, measure: 'quantity', unit: 'L' } });
  await db.updateDay(tomorrow, { note: 'Retain this note', reviewed: true });
  await db.patterns.put({ id: 'measured', name: 'Yoga and measured water', period: 'days30', offset: 0,
    first: { trackerId: yoga, criterion: { kind: 'presence' } }, outcome: { trackerId: water, criterion: { kind: 'auto' } }, compareOffsets: false });
  const backup = JSON.parse(JSON.stringify(await collectBackup()));
  await restoreBackup(baseline);
  await restoreBackup(backup);
  expect((await collectBackup()).data).toEqual(backup.data);
  const journal = await readJournal();
  const summary = insightSummary(journal.history, journal.trackers.find(t => t.id === water)!, { start: tomorrow, end: tomorrow }, tomorrow);
  expect(summary.stats).toMatchObject({ notEnoughWater: 1, enoughWater: 0 });
  expect(summary.series).toMatchObject({ average: 0, samples: 1 });
  expect(await undo()).toBe(true);
  expect((await db.days.get(tomorrow))?.waterEnough).toBeUndefined();
  expect(await db.days.get(tomorrow)).toMatchObject({ note: 'Retain this note', reviewed: true });
  const stale = await answerWater(tomorrow, true);
  await answerWater(tomorrow, false);
  expect(await stale()).toBe(false);
  expect(await db.getDailyObservation(water, tomorrow)).toMatchObject({ value: { amount: 0 } });
});
