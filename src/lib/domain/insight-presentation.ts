import { displayNumber, normalizedMeasurement, summarizeTracker, trackerDay, type History } from './analytics';
import { shiftLocalDate, type LocalDate } from './local-date';
import { calendarDays, dayCount, type DateRange } from './periods';
import type { ObservationState, TrackerDefinition } from './trackers';

export function measurementText(amount: number, unit: string, measure: string) {
  if (measure === 'duration' && unit === 'h') {
    const minutes = Math.round(amount * 60);
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    if (!hours) return remainder + 'm';
    return hours + 'h' + (remainder ? ' ' + remainder + 'm' : '');
  }
  return displayNumber(amount) + (unit && unit !== 'count' ? ' ' + unit : '');
}

export function symptomSummary(states: readonly ObservationState[]) {
  const positive = states.filter((state) => state === 'positive').length;
  const negative = states.filter((state) => state === 'negative').length;
  if (positive) return positive + (positive === 1 ? ' symptom reported' : ' symptoms reported');
  if (negative) return negative === states.length ? 'No symptoms reported among enabled trackers' :
    'Absence confirmed for ' + negative + ' of ' + states.length + ' enabled symptom trackers';
  return states.includes('unknown') ? 'Symptom status is uncertain' : 'No symptoms recorded yet';
}

export function insightSummary(history: History, tracker: TrackerDefinition, range: DateRange, today: LocalDate) {
  const stats = summarizeTracker(history, tracker, range, today);
  const rating = tracker.kind === 'rating' || tracker.kind === 'severity';
  const numeric = ['count', 'quantity', 'duration'].includes(tracker.kind);
  const distribution = stats.distribution;
  const maxLevel = Math.max(0, ...distribution.map(({ count }) => count));
  const leading = maxLevel ? distribution.filter(({ count }) => count === maxLevel).map(({ label }) => label) : [];
  const dailyValues = stats.values.filter(({ source, measure }) => source === 'Daily values' &&
    measure !== 'rating' && measure !== 'severity');
  const eventValues = stats.values.filter(({ source, measure }) => source === 'Event values' &&
    measure !== 'rating' && measure !== 'severity');
  const readings = dailyValues.length ? dailyValues : eventValues;
  const configured = tracker.unit?.toLowerCase();
  const series = [...readings].sort((a, b) => Number(b.unit.toLowerCase() === configured) -
    Number(a.unit.toLowerCase() === configured) || b.samples - a.samples)[0];
  const end = range.end < today ? range.end : today;
  const span = Math.min(30, dayCount({ start: range.start, end }));
  const days = span ? [...calendarDays({ start: shiftLocalDate(end, 1 - span), end })].map((date) => {
    const cell = trackerDay(history, tracker, date, today);
    const raw = series?.source === 'Event values' ? cell.eventValues : cell.value ? [cell.value] : [];
    const amounts = raw.map(normalizedMeasurement).filter((value) =>
      value.measure === series?.measure && value.unit === series?.unit).map(({ amount }) => amount);
    return { date, state: cell.state, amount: amounts.length ? amounts.reduce((sum, amount) => sum + amount, 0) : undefined };
  }) : [];
  const count = stats.positive;
  const dayLabel = count === 1 ? 'day' : 'days';
  const occurrence = tracker.id.startsWith('abstinence:') ? 'confirmed ' + dayLabel :
    tracker.id.startsWith('medication:') ? 'intake ' + dayLabel :
    tracker.id.startsWith('symptoms:') ? dayLabel + ' with symptoms' :
    tracker.id === 'meals:uncertain-ingredients' ? dayLabel + ' with uncertain ingredients' :
    tracker.id.startsWith('meals:') ? dayLabel + ' with this meal' :
    tracker.id.startsWith('food:') ? dayLabel + ' with this food or drink' :
    tracker.id.startsWith('lifestyle:') ? dayLabel + ' with this activity' : dayLabel + ' marked Yes';
  const registeredItems = tracker.kind === 'unique-items' ? new Set(
    [...history].filter(([date]) => date >= range.start && date <= end).flatMap(([, day]) =>
      [...day.observations, ...day.events].flatMap((record) => record.trackerId === tracker.id &&
        record.state === 'positive' && record.value?.kind === 'items' ? record.value.itemIds : []))
  ).size : 0;
  let headline = String(count);
  let caption = occurrence;
  if (rating) {
    headline = leading.length > 1 ? 'Tie' : leading[0] ?? 'No ratings yet';
    caption = leading.length > 1 ? leading.join(' · ') : leading.length ? 'Most recorded' : 'Waiting for a rating';
  } else if (numeric) {
    headline = series ? measurementText(series.average, series.unit, series.measure) : 'No values yet';
    caption = series ? (series.source === 'Daily values' ? 'Daily average' : 'Average per entry') : 'Waiting for a measurement';
    if (stats.unmeasured) {
      if (!series) headline = String(stats.unmeasured);
      caption = (series ? 'Measured average \u00b7 ' + stats.unmeasured + ' ' : '') +
        (stats.unmeasured === 1 ? 'earlier check-in without an amount' : 'earlier check-ins without amounts');
    }
    if (stats.enoughWater || stats.notEnoughWater) {
      const answers = 'Enough water? ' + stats.enoughWater + ' Yes · ' + stats.notEnoughWater + ' No';
      if (series || stats.unmeasured) caption += ' · ' + answers;
      else { headline = answers; caption = 'No amounts entered'; }
    }
  } else if (tracker.kind === 'notes') {
    caption = count === 1 ? 'day with text' : 'days with text';
  } else if (tracker.kind === 'unique-items') {
    headline = String(registeredItems);
    caption = registeredItems === 1 ? 'distinct item' : 'distinct items';
  }
  if (!rating && !numeric && stats.positive + stats.negative === 0) {
    headline = 'No entries yet';
    caption = stats.unknown ? 'No confirmed entries in this period' : '';
  }
  return { stats, headline, caption, days, series, rating, numeric, maxLevel, distribution };
}

