import type { LocalDate } from './local-date';

// Fragments survive reload and browser history without being sent to the server.
export function journalFragment(date: LocalDate, tracker?: string) {
  const values = new URLSearchParams({ date });
  if (tracker) values.set('tracker', tracker);
  return '#journal?' + values.toString();
}

export function readJournalFragment(hash: string) {
  return new URLSearchParams(hash.startsWith('#journal?') ? hash.slice(9) : '');
}

