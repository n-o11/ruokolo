import type { BackupData } from './backup';
import { indexHistory } from './analytics';
import { challengePeriods, challengeResult } from './challenges';
import { bundledPlants } from './plants';
import type { LocalDate } from './local-date';
import type { LogEntry } from './trackers';

export const csvExports = {
  daily: 'Daily observations', events: 'Repeat events', trackers: 'Tracker definitions',
  notes: 'Day notes and reviews', plants: 'Plants and sources', challenges: 'Challenge progress'
} as const;
export type CsvExport = keyof typeof csvExports;
type CsvValue = string | number | boolean | undefined | null;
type CsvRow = CsvValue[];

export function encodeCsv(rows: CsvRow[]) {
  return '\uFEFF' + rows.map((row) => row.map((field) => {
    if (field == null) return '';
    if (typeof field !== 'string') return String(field);
    const safe = /^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/.test(field) || /^[\t\r\n]/.test(field);
    return '"' + (safe ? "'" : '') + field.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n') + '\r\n';
}

export function exportCsv(data: BackupData, kind: CsvExport, today: LocalDate) {
  const trackers = new Map(data.trackers.map((tracker) => [tracker.id, tracker.name]));
  const plants = [...bundledPlants, ...data.plants];
  if (kind === 'daily' || kind === 'events') {
    const records = kind === 'daily' ? data.dailyObservations : data.logEntries;
    return encodeCsv([['local_date', 'tracker_id', 'tracker_name', 'state', 'amount', 'unit', 'measurement', 'items', 'text',
      'note', 'event_id', 'local_time', 'instant', 'time_zone', 'food_name', 'plant_ids', 'ingredients', 'occasion', 'medication_name'],
      ...records.map((record): CsvRow => {
        const value = 'value' in record ? record.value : undefined;
        const event = 'id' in record ? record as LogEntry : undefined;
        return [record.date, record.trackerId, trackers.get(record.trackerId), record.state,
          value?.kind === 'number' ? value.amount : undefined, value?.kind === 'number' ? value.unit : undefined,
          value?.kind === 'number' ? value.measure : undefined,
          value?.kind === 'items' ? JSON.stringify(value.itemIds) : undefined, value?.kind === 'text' ? value.text : undefined,
          record.note, event?.id, event?.localTime, event?.instant, event?.timeZone, event?.food?.name,
          event?.plantIds ? JSON.stringify(event.plantIds) : undefined, event?.meal?.ingredients, event?.meal?.occasion, event?.medicationName];
      })]);
  }
  if (kind === 'trackers') return encodeCsv([['id', 'name', 'group_id', 'type', 'mode', 'unit', 'enabled', 'archived', 'pinned', 'colour', 'order', 'scale_labels'],
    ...data.trackers.map((row) => [row.id, row.name, row.groupId, row.kind, row.mode, row.unit,
      row.enabled, row.archived, row.pinned, row.color, row.order, row.labels ? JSON.stringify(row.labels) : undefined])]);
  if (kind === 'notes') return encodeCsv([['local_date', 'note', 'reviewed', 'enough_water'], ...data.days.map((row) => [row.date, row.note, row.reviewed, row.waterEnough])]);
  if (kind === 'plants') {
    const names = new Map(plants.map(({ id, name }) => [id, name]));
    return encodeCsv([['record_type', 'plant_id', 'plant_name', 'category', 'aliases', 'local_date', 'event_id', 'tracker_id', 'original_food_name'],
      ...plants.map((row) => ['identity', row.id, row.name, row.category,
        JSON.stringify([...row.aliases, ...data.plantAliases.filter(({ plantId }) => plantId === row.id).map(({ label }) => label)])]),
      ...data.logEntries.flatMap((row) => [...new Set(row.plantIds ?? [])].map((plantId) => [
        'source', plantId, names.get(plantId), undefined, undefined, row.date, row.id, row.trackerId, row.food?.name
      ]))]);
  }
  const history = indexHistory(data.dailyObservations, data.logEntries, data.days);
  return encodeCsv([['record_type', 'challenge_id', 'challenge_name', 'local_date', 'period_end', 'state', 'amount', 'unit', 'target',
    'covered_days', 'eligible_days', 'rule_type', 'items'],
    ...data.challenges.flatMap((challenge): CsvRow[] => {
      const manual = data.challengeProgress.filter((row) => row.challengeId === challenge.id);
      const byDay = new Map(manual.map((row) => [row.date, row]));
      return [
        ...manual.map((row): CsvRow => ['manual', challenge.id, challenge.name, row.date, undefined, row.state, row.amount,
          row.unit, undefined, undefined, undefined, undefined, row.items ? JSON.stringify(row.items) : undefined]),
        ...[...challengePeriods(challenge.revisions, today)].map((period): CsvRow => {
          const result = challengeResult(challenge, period, today, history, byDay, plants);
          return ['period', challenge.id, challenge.name, period.start, period.end, result.status, result.total,
            period.rules.kind === 'minimum' ? 'days' : period.rules.unit, result.target, result.covered, result.eligible, period.rules.kind];
        })
      ];
    })]);
}
