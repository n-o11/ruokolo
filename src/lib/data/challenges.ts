import { challengePeriods, reviseChallenge, setChallengeStatus, type Challenge, type ChallengeRules, type ChallengeStatus, type ManualProgress } from '../domain/challenges';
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
  return db.transaction('rw', db.challenges, async () => {
    const previous = id ? await db.challenges.get(id) : undefined;
    if (id && !previous) throw new Error('This challenge is no longer available.');
    const revisions = previous?.revisions ?? [];
    const currentRules = revisions.at(-1)?.rules;
    const updated = JSON.stringify(currentRules) === JSON.stringify(rules)
      ? revisions : reviseChallenge(revisions, rules, today);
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
