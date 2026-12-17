import { numberLocale } from '../i18n';
import { parseLocalDate, shiftLocalDate, type LocalDate } from './local-date';

export type DateRange = { start: LocalDate; end: LocalDate };
export const periodLabels = {
  week: 'Current week', previousWeek: 'Previous week', month: 'Current month',
  previousMonth: 'Previous month', year: 'Current year', custom: 'Custom date range', all: 'All time'
} as const;
export type Period = keyof typeof periodLabels;

export function monthAt(date: LocalDate, offset = 0): DateRange {
  const utc = new Date(date + 'T00:00:00Z');
  utc.setUTCDate(1);
  utc.setUTCMonth(utc.getUTCMonth() + offset);
  const start = parseLocalDate(utc.toISOString().slice(0, 10));
  utc.setUTCMonth(utc.getUTCMonth() + 1, 0);
  return { start, end: parseLocalDate(utc.toISOString().slice(0, 10)) };
}

export function yearAt(year: number): DateRange {
  const prefix = String(year).padStart(4, '0');
  return { start: parseLocalDate(prefix + '-01-01'), end: parseLocalDate(prefix + '-12-31') };
}

export function weekday(date: LocalDate) {
  return (new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7;
}

export function dayCount({ start, end }: DateRange) {
  return Math.max(0, (Date.parse(end) - Date.parse(start)) / 86400000 + 1);
}

export function* calendarDays({ start, end }: DateRange) {
  for (let date = start; date <= end; date = shiftLocalDate(date, 1)) {
    yield date;
    if (date === end) break;
  }
}

export function weekAt(today: LocalDate, offset = 0, weekStart: 0 | 5 | 6 = 0): DateRange {
  const delta = offset * 7 - ((weekday(today) - weekStart + 7) % 7);
  const first = parseLocalDate('0001-01-01');
  return {
    start: dayCount({ start: first, end: today }) + delta < 1 ? first : shiftLocalDate(today, delta),
    end: shiftLocalDate(today, delta + 6)
  };
}

export function periodRange(period: Period, today: LocalDate, first?: LocalDate, custom?: DateRange): DateRange | undefined {
  let range: DateRange | undefined;
  switch (period) {
    case 'week': range = weekAt(today); break;
    case 'previousWeek': range = weekAt(today, -1); break;
    case 'month': range = monthAt(today); break;
    case 'previousMonth': range = monthAt(today, -1); break;
    case 'year': range = yearAt(Number(today.slice(0, 4))); break;
    case 'custom': range = custom; break;
    case 'all': range = first ? { start: first, end: today } : undefined; break;
  }
  if (!range || range.start > range.end || range.start > today) return undefined;
  return { start: range.start, end: range.end > today ? today : range.end };
}

export function previousEquivalent(range: DateRange): DateRange | undefined {
  const length = dayCount(range);
  const earliest = parseLocalDate('0001-01-01');
  if (!length || dayCount({ start: earliest, end: range.start }) <= length) return undefined;
  return { start: shiftLocalDate(range.start, -length), end: shiftLocalDate(range.start, -1) };
}

export function formatDate(date: LocalDate, options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }) {
  return new Intl.DateTimeFormat(numberLocale(), { ...options, timeZone: 'UTC' }).format(new Date(date + 'T00:00:00Z'));
}

export function formatRange(range: DateRange) {
  return formatDate(range.start) + ' – ' + formatDate(range.end);
}

export function buckets(range: DateRange, interval: 'week' | 'month') {
  const ranges: DateRange[] = [];
  let start = range.start;
  while (start <= range.end) {
    const boundary = (interval === 'month' ? monthAt(start) : weekAt(start)).end;
    const end = boundary > range.end ? range.end : boundary;
    ranges.push({ start, end });
    if (end === range.end) break;
    start = shiftLocalDate(end, 1);
  }
  return ranges;
}
