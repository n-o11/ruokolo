import { defaultTrackers } from '../domain/catalogue';
import { assessAbstinence } from '../domain/daily';
import { changeObservation } from './logging';
import { quickDaily, completionState, challengePeriods, reviseChallenge, setChallengeStatus, type Challenge, type ChallengeRules, type ChallengeStatus, type ManualProgress } from '../domain/challenges';
import type { LocalDate } from '../domain/local-date';
import { db } from './database';
import { readJournal } from './journal';
import { readPlants } from './plants';

type Presentation = Pick<Challenge, 'name' | 'description' | 'color' | 'style' | 'symbol' | 'showOnToday'>;

export function readChallenges() {
  return db.transaction('r', [db.trackers, db.groups, db.settings, db.dailyObservations, db.logEntries, db.days,
    db.challenges, db.challengeProgress, db.plants, db.plantAliases], async () => {
    const [journal, catalogue, challenges, progress] = await Promise.all([
      readJournal(), readPlants(), db.challenges.toArray(), db.challengeProgress.toArray()
    ]);
    const manual = new Map<string, Map<LocalDate, ManualProgress>>();
    for (const record of progress) {
      const byDay = manual.get(record.challengeId) ?? new Map();
      byDay.set(record.date, record);
      manual.set(record.challengeId, byDay);
    }
    return { ...journal, ...catalogue, challenges, manual };
  });
}

export function saveChallenge(id: string | undefined, metadata: Presentation, rules: ChallengeRules, today: LocalDate) {
  return db.transaction('rw', db.challenges, db.trackers, async () => {
    const source = rules.source;
    if ('trackerId' in source && !await db.trackers.get(source.trackerId)) {
      const tracker = defaultTrackers.find(item => item.id === source.trackerId);
      if (!tracker) throw new Error('Linked tracker is unavailable.');
      await db.trackers.add(tracker);
    }
    const previous = id ? await db.challenges.get(id) : undefined;
    if (id && !previous) throw new Error('This challenge is no longer available.');
    const revisions = previous?.revisions ?? [];
    const updated = reviseChallenge(revisions, rules, today);
    await db.challenges.put({
      id: previous?.id ?? crypto.randomUUID(), ...metadata, status: previous?.status ?? 'active',
      breaks: previous?.breaks ?? [], revisions: updated
    });
  });
}

export function changeChallengeStatus(id: string, status: ChallengeStatus, today: LocalDate) {
  return db.transaction('rw', db.challenges, async () => {
    const record = await db.challenges.get(id);
    if (record) await db.challenges.put(setChallengeStatus(record, status, today));
  });
}

export function saveManualProgress(id: string, date: LocalDate, today: LocalDate, value?: Omit<ManualProgress, 'challengeId' | 'date'>) {
  return db.transaction('rw', db.challenges, db.challengeProgress, async () => {
    const challenge = await db.challenges.get(id);
    const period = challenge && [...challengePeriods(challenge.revisions, today)].find(({ start, end }) =>
      date >= start && (!end || date <= end));
    if (!challenge || period?.rules.source.kind !== 'manual' || date > today ||
      challenge.breaks.some(({ start, end }) => date >= start && (!end || date <= end))) {
      throw new Error('Choose a manual tracking date inside the challenge period.');
    }
    if (value) await db.challengeProgress.put({ ...value, challengeId: id, date });
    else await db.challengeProgress.delete([id, date]);
  });
}

export function deleteChallenge(id: string) {
  return db.transaction('rw', db.challenges, db.challengeProgress, async () => {
    await db.challengeProgress.where('challengeId').equals(id).delete();
    await db.challenges.delete(id);
  });
}

export function toggleDaily(id: string, date: LocalDate, today: LocalDate) {
  return db.transaction('rw', [db.challenges, db.challengeProgress, db.dailyObservations, db.logEntries, db.days], async () => {
    const challenge = await db.challenges.get(id);
    const rules = challenge && [...challengePeriods(challenge.revisions, today)]
      .find(period => period.start <= date && (!period.end || period.end >= date))?.rules;
    if (!challenge || challenge.status !== 'active' || !rules || !quickDaily(rules) || date > today ||
      challenge.breaks.some(range => date >= range.start && (!range.end || date <= range.end))) {
      throw new Error('This day is unavailable.');
    }
    const state = completionState(rules);
    if (rules.source.kind === 'manual') {
      const record = await db.challengeProgress.get([id, date]);
      if (record && (record.amount !== undefined || record.items || record.state !== state)) {
        throw new Error('Use the progress editor to correct this entry.');
      }
      await saveManualProgress(id, date, today, record ? undefined : { state });
    } else if ('trackerId' in rules.source) {
      const { trackerId } = rules.source;
      const day = await db.readDay(date);
      const record = day.observations.find(row => row.trackerId === trackerId);
      if ((record && (record.state !== state || record.note || (record.state === 'positive' && record.value))) ||
          day.events.some(row => row.trackerId === trackerId || row.food?.categoryIds?.includes(trackerId))) {
        throw new Error('Correct the existing journal entry first. Its details have been preserved.');
      }
      const assessment = assessAbstinence(trackerId, day);
      if (!record && assessment && ['uncertain', 'contradicted'].includes(assessment.status)) {
        throw new Error('Resolve conflicting or uncertain journal entries first.');
      }
      await changeObservation(trackerId, date, record ? undefined : { state });
    }
  });
}
