import { db } from './database';
import { readConfiguration } from './configuration';
import { indexHistory } from '../domain/analytics';

export function readJournal() {
  const { trackers, groups, settings, dailyObservations, logEntries, days } = db;
  return db.transaction('r', [trackers, groups, settings, dailyObservations, logEntries, days], async () => {
    const [configuration, observations, events, details] = await Promise.all([
      readConfiguration(), dailyObservations.toArray(), logEntries.toArray(), days.toArray()
    ]);
    return { ...configuration, history: indexHistory(observations, events, details) };
  });
}
