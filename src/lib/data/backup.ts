import packageInfo from '../../../package.json';
import { backupTables, validateBackup, type Backup, type BackupData } from '../domain/backup';
import { defaultTrackers } from '../domain/catalogue';
import { db, type EatPatternDatabase } from './database';

export const appVersion = packageInfo.version;

export async function collectBackup(database: EatPatternDatabase = db, exportedAt = new Date().toISOString()): Promise<Backup> {
  const tables = backupTables.map((name) => database.table(name));
  return database.transaction('r', tables, async () => {
    const rows = await Promise.all(tables.map((table) => table.toArray()));
    const data = Object.fromEntries(backupTables.map((name, index) => [name, rows[index]])) as unknown as BackupData;
    return { format: 'eatpattern-backup', formatVersion: 2, appVersion, exportedAt, data };
  });
}

export async function restoreBackup(candidate: unknown, database: EatPatternDatabase = db) {
  const { data } = validateBackup(candidate);
  const tables = backupTables.map((name) => database.table(name));
  await database.transaction('rw', tables, async () => {
    for (const name of backupTables) {
      const table = database.table(name);
      await table.clear();
      await table.bulkAdd(data[name]);
    }
  });
}

export async function eraseJournal(database: EatPatternDatabase = db) {
  const tables = backupTables.map((name) => database.table(name));
  await database.transaction('rw', tables, async () => {
    for (const table of tables) await table.clear();
    await database.trackers.bulkAdd(defaultTrackers);
  });
}
