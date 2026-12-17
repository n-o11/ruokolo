import { get, writable } from 'svelte/store';
import de from './locales/de.json';

export type Language = 'en' | 'de';
export const weekStart = writable<0 | 5 | 6>(0);
export const unitSystem = writable<'metric' | 'us'>('metric');
export const locale = writable<Language>('en');
export const iconStyle = writable<'line' | 'emoji' | 'none'>('line');
const messages: Record<string, string> = de;
const backupTables: Record<string, string> = {
  trackers: 'Tracker', dailyObservations: 'tägliche Beobachtungen', logEntries: 'Ereignisse',
  days: 'Tagesnotizen', groups: 'Gruppen', settings: 'Einstellungen', challenges: 'Challenges',
  challengeProgress: 'Fortschritt', plants: 'Pflanzen', plantAliases: 'Pflanzensuchnamen', patterns: 'Zusammenhänge'
};
for (const [table, label] of Object.entries(backupTables)) messages['Invalid or missing records in ' + table + '.'] = 'Ungültige oder fehlende Einträge in: ' + label + '.';
for (const [table, label] of Object.entries({ trackers: 'Trackern', groups: 'Gruppen', plants: 'Pflanzen', challenges: 'Challenges', settings: 'Einstellungen', 'saved patterns': 'Zusammenhängen', 'daily observations': 'täglichen Beobachtungen', 'repeat events': 'Ereignissen', 'day notes and reviews': 'Tagesnotizen', aliases: 'Suchnamen', 'manual progress': 'manuellem Fortschritt' })) messages['Duplicate identifiers in ' + table + '.'] = 'Doppelte Kennungen in ' + label + '.';
export function translate(text: string, language: Language = get(locale)): string {
  if (language !== 'de') return text;
  if (Object.hasOwn(messages, text)) return messages[text];
  const trimmed = text.trim();
  if (Object.hasOwn(messages, trimmed)) return text.slice(0, text.indexOf(trimmed)) + messages[trimmed] + text.slice(text.indexOf(trimmed) + trimmed.length);
  return text;
}
export function bilingual(text: string) {
  return text + ' ' + translate(text, 'de');
}
export function numberLocale() { return get(locale); }
export function formatNumber(value: number, language: Language = get(locale)) {
  return new Intl.NumberFormat(language, { maximumFractionDigits: 4 }).format(value);
}
