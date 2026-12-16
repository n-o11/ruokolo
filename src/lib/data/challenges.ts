import { defaultTrackers } from '../domain/catalogue';
import { assessAbstinence } from '../domain/daily';
import { changeObservation } from './logging';
import { indexHistory } from '../domain/analytics';
import { bundledPlants } from '../domain/plants';
import { challengeResult, visibleOnToday, quickDaily, completionState, challengePeriods, reviseChallenge, setChallengeStatus, type Challenge, type ChallengeRules, type ChallengeStatus, type ManualProgress } from '../domain/challenges';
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

// Load only the periods visible on this journal date, not the entire challenge archive.
export function readDayChallenges(date: LocalDate, today: LocalDate) {
  return db.transaction('r', [db.challenges, db.challengeProgress, db.dailyObservations, db.logEntries, db.plants], async () => {
    const eligible = (await db.challenges.toArray()).flatMap(challenge => {
      if (challenge.status !== 'active' || date > today ||
          challenge.breaks.some(b => date >= b.start && (!b.end || date <= b.end))) return [];
      const period = [...challengePeriods(challenge.revisions, today)].find(p => date >= p.start && (!p.end || date <= p.end));
      if (!period || (period.rules.source.kind !== 'plants' && !visibleOnToday(period.rules, challenge.showOnToday))) return [];
      return [{ challenge, period }];
    });
    const linked = eligible.filter(({ period }) => period.rules.source.kind !== 'manual');
    const start = linked.reduce((min, { period }) => period.start < min ? period.start : min, date);
    const history = linked.length ? indexHistory(
      await db.dailyObservations.where('date').between(start, date, true, true).toArray(),
      await db.logEntries.where('date').between(start, date, true, true).toArray(), []
    ) : new Map();
    const plants = linked.some(({ period }) => period.rules.source.kind === 'plants')
      ? [...bundledPlants, ...await db.plants.toArray()] : [];
    return Promise.all(eligible.map(async ({ challenge, period }) => {
      const { source } = period.rules;
      const records = source.kind === 'manual' ? await db.challengeProgress
        .where('[challengeId+date]').between([challenge.id, period.start], [challenge.id, date], true, true).toArray() : [];
      const manual = new Map(records.map(record => [record.date, record]));
      const { total, target, cells } = challengeResult(challenge, period, date, history, manual, plants);
      const cell = cells.at(-1);
      return { challenge, period, record: manual.get(date), done: cell?.achieved, state: cell?.state,
        trackerId: 'trackerId' in source ? source.trackerId : undefined, name: challenge.name, total, target };
    }));
  });
}
export type DayChallenge = Awaited<ReturnType<typeof readDayChallenges>>[number];

export function saveChallenge(id: string | undefined, metadata: Presentation, rules: ChallengeRules, today: LocalDate, enableTrackerId?: string) {
  return db.transaction('rw', db.challenges, db.trackers, db.settings, async () => {
    const source = rules.source;
    if ('trackerId' in source && !await db.trackers.get(source.trackerId)) {
      const tracker = defaultTrackers.find(item => item.id === source.trackerId);
      if (!tracker) throw new Error('Linked tracker is unavailable.');
      await db.trackers.add(tracker);
    }
    if (enableTrackerId) {
      if (!('trackerId' in source) || source.trackerId !== enableTrackerId) throw new Error('Check the linked tracker.');
      const tracker = await db.trackers.get(enableTrackerId);
      if (!tracker || tracker.archived) throw new Error('Restore this tracker in Settings first.');
      await db.trackers.update(enableTrackerId, { enabled: true });
      await db.updatePreferences({ onboardingComplete: true });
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
      const written = await db.challengeProgress.get([id, date]);
      return () => db.transaction('rw', db.challenges, db.challengeProgress, async () => {
        const current = await db.challengeProgress.get([id, date]);
        if (JSON.stringify(current) !== JSON.stringify(written)) return false;
        await saveManualProgress(id, date, today, record);
        return true;
      });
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
      return changeObservation(trackerId, date, record ? undefined : { state });
    }
    throw new Error('Use the plant journal to change progress.');
  });
}
