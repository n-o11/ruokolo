import {repairWellbeingDefaults} from './wellbeing-defaults';
import { upgradeEnergy, upgradeStress } from '../domain/upgrades';
import Dexie, { type EntityTable } from 'dexie';
import type { LocalDate } from '../domain/local-date';
import type { DailyObservation, LogEntry, Observation, TrackerDefinition } from '../domain/trackers';
import { defaultTrackers } from '../domain/catalogue';
import type { DayDetails, DaySnapshot, TrackerGroup } from '../domain/daily';
import type { Challenge, ManualProgress } from '../domain/challenges';
import type { Plant, PlantAlias } from '../domain/plants';

export type Theme = 'system' | 'light' | 'dark';

import type {GardenState} from '../garden/config';
export interface Preferences {
  gardenEnabled?: boolean;
  garden?: GardenState;
  id: 'preferences';
  theme: Theme;
  weekStart?: 0 | 5 | 6;
  unitSystem?: 'metric' | 'us';
  language?: 'en' | 'de';
  iconStyle?: 'line' | 'emoji' | 'none';
  onboardingComplete?: boolean;
  wellbeingDefaultsInitialized?: boolean;
  disabledDefaultTrackerIds?: string[];
  advancedControls?: boolean;
  showPlantLogging?: boolean;
  lastBackupAt?: string;
  backupReminderDays?: 7 | 30 | 90;
  backupReminderSince?: string;
  favouritePlantIds?: string[];
}

import type { SavedPattern } from '../domain/patterns';

export class EatPatternDatabase extends Dexie {
  trackers!: EntityTable<TrackerDefinition, 'id'>;
  dailyObservations!: Dexie.Table<DailyObservation, [string, LocalDate]>;
  logEntries!: EntityTable<LogEntry, 'id'>;
  settings!: EntityTable<Preferences, 'id'>;
  days!: EntityTable<DayDetails, 'date'>;
  groups!: EntityTable<TrackerGroup, 'id'>;
  challenges!: EntityTable<Challenge, 'id'>;
  challengeProgress!: Dexie.Table<ManualProgress, [string, LocalDate]>;
  plants!: EntityTable<Plant, 'id'>;
  plantAliases!: EntityTable<PlantAlias, 'key'>;
  patterns!: EntityTable<SavedPattern, 'id'>;

  constructor(name = 'eatpattern') {
    super(name);
    this.version(1).stores({
      trackers: 'id, groupId',
      dailyObservations: '[trackerId+date], date',
      logEntries: 'id, [trackerId+date], date',
      settings: 'id'
    });
    this.version(2).stores({ days: 'date', groups: 'id' });
    this.version(3).stores({
      challenges: 'id', challengeProgress: '[challengeId+date], challengeId',
      plants: 'id', plantAliases: 'key'
    });
    this.version(4).stores({ patterns: 'id' });
    this.version(5).stores({}).upgrade(async transaction => {
      const names = ['trackers', 'dailyObservations', 'logEntries', 'patterns'] as const;
      const [trackers, dailyObservations, logEntries, patterns] = await Promise.all(names.map(name => transaction.table(name).toArray()));
      const data = { trackers, dailyObservations, logEntries, patterns };
      upgradeEnergy(data);
      for (const name of names) await transaction.table(name).bulkPut(data[name]);
    });
    this.version(6).stores({}).upgrade(async transaction => {
      const names = ['trackers', 'dailyObservations', 'logEntries', 'patterns'] as const;
      const [trackers, dailyObservations, logEntries, patterns] = await Promise.all(names.map(name => transaction.table(name).toArray()));
      const data = { trackers, dailyObservations, logEntries, patterns };
      upgradeStress(data);
      for (const name of names) await transaction.table(name).bulkPut(data[name]);
    });
    this.on('ready',()=>repairWellbeingDefaults(this),true);
    this.on('populate', (transaction) =>
      transaction.table<TrackerDefinition>('trackers').bulkAdd(defaultTrackers)
    );
  }

  getDailyObservation(trackerId: string, date: LocalDate) {
    return this.dailyObservations.get([trackerId, date]);
  }

  async setDailyObservation(trackerId: string, date: LocalDate, observation?: Observation) {
    if (observation === undefined) {
      await this.dailyObservations.delete([trackerId, date]);
    } else {
      await this.dailyObservations.put({ ...observation, trackerId, date });
    }
  }

  readDay(date: LocalDate): Promise<DaySnapshot> {
    return this.transaction('r', this.dailyObservations, this.logEntries, this.days, async () => {
      const [observations, events, details] = await Promise.all([
        this.dailyObservations.where('date').equals(date).toArray(),
        this.logEntries.where('date').equals(date).toArray(),
        this.days.get(date)
      ]);
      events.sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0) || a.id.localeCompare(b.id));
      return { observations, events, details };
    });
  }

  updatePreferences(patch: Partial<Omit<Preferences, 'id'>>) {
    return this.transaction('rw', this.settings, async () => {
      const current = await this.settings.get('preferences');
      await this.settings.put({ theme: 'system', ...current, ...patch, id: 'preferences' });
    });
  }

  updateDay(date: LocalDate, patch: Partial<Omit<DayDetails, 'date'>>) {
    return this.transaction('rw', this.days, async () => {
      const current = await this.days.get(date);
      await this.days.put({ ...current, ...patch, date });
    });
  }
}

export const db = new EatPatternDatabase();
