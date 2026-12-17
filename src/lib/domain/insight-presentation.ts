import { get } from 'svelte/store';
import { unitSystem } from '../i18n';
import { preferredUnit, convertUnit } from './units';
import { translate as t, numberLocale } from '../i18n';
import { displayName } from '../presentation';
import { displayNumber, normalizedMeasurement, summarizeTracker, trackerDay, type History } from './analytics';
import { shiftLocalDate, type LocalDate } from './local-date';
import { calendarDays, dayCount, type DateRange } from './periods';
import type { ObservationState, TrackerDefinition } from './trackers';

export function measurementText(amount: number, unit: string, measure: string, requestedUnit?: string) {
  const shownUnit=requestedUnit || preferredUnit(unit,get(unitSystem));
  const converted=convertUnit(amount,unit,shownUnit);if(converted!==undefined){amount=converted;unit=shownUnit;}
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
  if (numberLocale() === 'de') {
    if (positive) return positive + (positive === 1 ? ' Beschwerde erfasst' : ' Beschwerden erfasst');
    if (negative) return negative === states.length ? 'Keine Beschwerden bei den aktivierten Trackern angegeben' : 'Beschwerdefreiheit für ' + negative + ' von ' + states.length + ' aktivierten Beschwerdetrackern bestätigt';
    return states.includes('unknown') ? 'Beschwerdestatus ist ungewiss' : 'Noch keine Beschwerden erfasst';
  }
  if (positive) return positive + (positive === 1 ? ' symptom reported' : ' symptoms reported');
  if (negative) return negative === states.length ? t("No symptoms reported among enabled trackers") :
    t("Absence confirmed for ") + negative + ' of ' + states.length + ' enabled symptom trackers';
  return states.includes('unknown') ? t("Symptom status is uncertain") : t("No symptoms recorded yet");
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
    const amounts = raw.map(normalizedMeasurement).map(value => series && convertUnit(value.amount,value.unit,series.unit)!==undefined ? {...value,unit:series.unit,amount:convertUnit(value.amount,value.unit,series.unit)!}:value).filter((value) =>
      value.measure === series?.measure && value.unit === series?.unit).map(({ amount }) => amount);
    return { date, state: cell.state, amount: amounts.length ? amounts.reduce((sum, amount) => sum + amount, 0) : undefined };
  }) : [];
  const count = stats.positive;
  const dayLabel = count === 1 ? t("day") : t("days");
  const occurrence = tracker.id.startsWith('abstinence:') ? t("confirmed ") + dayLabel :
    tracker.id.startsWith('medication:') ? t("intake ") + dayLabel :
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
    headline = leading.length > 1 ? t("Tie") : leading[0] ?? 'No ratings yet';
    caption = leading.length > 1 ? leading.join(' · ') : leading.length ? t("Most recorded") : t("Waiting for a rating");
  } else if (numeric) {
    headline = series ? measurementText(series.average, series.unit, series.measure) : t("No values yet");
    caption = series ? (series.source === 'Daily values' ? t("Daily average") : t("Average per entry")) : t("Waiting for a measurement");
    if (stats.unmeasured) {
      if (!series) headline = String(stats.unmeasured);
      caption = (series ? t("Measured average · ") + stats.unmeasured + ' ' : '') +
        (stats.unmeasured === 1 ? t("earlier check-in without an amount") : t("earlier check-ins without amounts"));
    }
    if (stats.enoughWater || stats.notEnoughWater) {
      const answers = t("Enough water? ") + stats.enoughWater + ' Yes · ' + stats.notEnoughWater + ' No';
      if (series || stats.unmeasured) caption += ' · ' + answers;
      else { headline = answers; caption = 'No amounts entered'; }
    }
  } else if (tracker.kind === 'notes') {
    caption = count === 1 ? t("day with text") : t("days with text");
  } else if (tracker.kind === 'unique-items') {
    headline = String(registeredItems);
    caption = registeredItems === 1 ? t("distinct item") : t("distinct items");
  }
  if (!rating && !numeric && stats.positive + stats.negative === 0) {
    headline = 'No entries yet';
    caption = stats.unknown ? t("No confirmed entries in this period") : '';
  }
  if (numberLocale() === 'de') {
    if (rating) {
      headline = leading.length > 1 ? 'Gleichstand' : leading[0] ? (tracker.id.includes(':') ? t(leading[0]) : leading[0]) : 'Noch keine Bewertungen';
      caption = leading.length > 1 ? leading.map(label => tracker.id.includes(':') ? t(label) : label).join(' · ') : leading.length ? 'Am häufigsten erfasst' : 'Warten auf eine Bewertung';
    } else if (numeric) {
      headline = series ? measurementText(series.average, series.unit, series.measure) : stats.unmeasured ? String(stats.unmeasured) : 'Noch keine Werte';
      caption = series ? (series.source === 'Daily values' ? 'Tagesdurchschnitt' : 'Durchschnitt pro Eintrag') : 'Warten auf einen Messwert';
      if (stats.unmeasured) caption += ' · ' + stats.unmeasured + ' frühere Erfassungen ohne Menge';
      if (stats.enoughWater || stats.notEnoughWater) caption += ' · Frühere Wassererfassungen ohne Ziel: ' + stats.enoughWater + ' Ja · ' + stats.notEnoughWater + ' Nein';
    } else if (tracker.kind === 'notes') caption = count === 1 ? 'Tag mit Text' : 'Tage mit Text';
    else if (tracker.kind === 'unique-items') caption = registeredItems === 1 ? 'verschiedener Eintrag' : 'verschiedene Einträge';
    else caption = tracker.id.startsWith('abstinence:') ? 'bestätigte Tage' : tracker.id.startsWith('symptoms:') ? 'Tage mit Beschwerden' : tracker.id.startsWith('medication:') ? 'Einnahmetage' : 'Tage mit Ja';
    if (!rating && !numeric && stats.positive + stats.negative === 0) { headline = 'Noch keine Einträge'; caption = stats.unknown ? 'Keine bestätigten Einträge in diesem Zeitraum' : ''; }
  }
  return { stats, headline, caption, days, series, rating, numeric, maxLevel, distribution };
}


export function insightCoverage(summary:ReturnType<typeof insightSummary>,language:'en'|'de') {
 const {stats}=summary;const format=new Intl.NumberFormat(language);
 const text=language==='de' ? 'Erfasst: '+format.format(stats.observed)+' von '+format.format(stats.days)+' Tagen' : 'Recorded: '+format.format(stats.observed)+' of '+format.format(stats.days)+' days';
 const parts=[text];
 if(summary.rating){const count=stats.distribution.reduce((total,row)=>total+row.count,0);parts.push(format.format(count)+' '+t(count===1?'rating':'ratings',language));}
 else if(summary.numeric){const count=summary.series?.samples??0;parts.push(format.format(count)+' '+t(count===1?'measurement':'measurements',language));}
 const unknown=Math.max(0,stats.unknown-stats.incomplete);
 if(unknown)parts.push(format.format(unknown)+' '+t('unknown',language));
 return parts.join(' · ');
}
