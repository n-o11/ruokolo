declare const dateBrand: unique symbol;

export type LocalDate = string & { readonly [dateBrand]: true };

export function parseLocalDate(value: string): LocalDate {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) {
    throw new RangeError('Expected a local calendar date in YYYY-MM-DD format');
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new RangeError('Invalid local calendar date');
  }
  return value as LocalDate;
}

export function toLocalDate(date = new Date()): LocalDate {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return parseLocalDate(`${year}-${month}-${day}`);
}

export function shiftLocalDate(date: LocalDate, days: number): LocalDate {
  const calendar = new Date(`${date}T00:00:00Z`);
  calendar.setUTCDate(calendar.getUTCDate() + days);
  return parseLocalDate(calendar.toISOString().slice(0, 10));
}
