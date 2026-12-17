import { translate as t, numberLocale } from '../i18n';
import { displayName } from '../presentation';
import { measurementText } from './insight-presentation';
import { convertChallengeValue } from './challenges';
import { type analyzePattern, type Criterion, type Offset } from './patterns';
import { measurementUnit, ratingLabels, ratingText } from './tracker-input';
import type { TrackerDefinition } from './trackers';

const commonUnits = ['h', t("min"), 'L', t("ml"), 'kg', 'g', 'mg', 'km', 'm', 'mi', 'count'];

export function patternUnits(tracker: TrackerDefinition, selected: string, historical: string[]) {
  const preferred = measurementUnit(tracker) || selected || historical[0];
  if (!preferred) return [];
  return [...new Set([preferred, selected, ...historical, ...commonUnits])].filter((unit) => unit &&
    (unit === selected || unit === preferred || convertChallengeValue(1, preferred, unit) !== undefined));
}

export function patternDescription(tracker: TrackerDefinition, criterion: Criterion) {
  if (numberLocale() === 'de') return displayName(tracker, 'de') + (criterion.kind === 'threshold' ? ' ' + conditionText(criterion) : criterion.kind === 'levels' ? ' mit Bewertung ' + chosenLevels(tracker, criterion) : '');
  if (criterion.kind === 'threshold') return displayName(tracker, numberLocale()) + ' ' + conditionText(criterion);
  if (criterion.kind === 'levels') return displayName(tracker, numberLocale()) + ' rated ' + chosenLevels(tracker, criterion);
  return displayName(tracker, numberLocale());
}

export function patternFinding(outcome: TrackerDefinition, criterion: Criterion, groupLabel: string, difference: number) {
  if (numberLocale() === 'de') return difference === 0 ? 'Dieses Ergebnis war in beiden Gruppen gleich häufig.' : displayName(outcome, 'de') + ' wurde in der Gruppe „' + groupLabel + '“ häufiger erfasst.';
  if (difference === 0) return t("This outcome was equally frequent in both groups.");
  const group = groupLabel.charAt(0).toLowerCase() + groupLabel.slice(1);
  const subject = criterion.kind === 'presence' ? displayName(outcome, numberLocale()) + ' was reported' : t("This outcome was recorded");
  return subject + ' more often ' + (/^(on|after) /.test(group) ? group : t("in the group “") + groupLabel + '”') + '.';
}

function conditionText(criterion: Extract<Criterion, { kind: 'threshold' }>) {
  const value = new Intl.NumberFormat(numberLocale(), { maximumSignificantDigits: 16 }).format(criterion.value) + ' ' + criterion.unit;
  return t(criterion.operator === 'below' ? 'below' : 'at least') + ' ' + value;
}

function chosenLevels(tracker: TrackerDefinition, criterion: Extract<Criterion, { kind: 'levels' }>) {
  return criterion.levels.map((level) => ratingText(tracker, ratingLabels(tracker)[level - 1])).join(numberLocale() === 'de' ? ' oder ' : ' or ');
}

export function comparisonLabels(tracker: TrackerDefinition, criterion: Criterion, offset: Offset): [string, string] {
  if (numberLocale() === 'de') {
    const when = offset ? 'Nach Tagen' : 'An Tagen';
    const name = displayName(tracker, 'de');
    if (criterion.kind === 'threshold') {
      const value = new Intl.NumberFormat('de', { maximumSignificantDigits: 16 }).format(criterion.value) + ' ' + criterion.unit;
      return criterion.operator === 'below' ? ['Unter ' + value, value + ' oder mehr'] : [value + ' oder mehr', 'Unter ' + value];
    }
    if (criterion.kind === 'levels') return [when + ' mit Bewertung ' + chosenLevels(tracker, criterion), when + ' mit anderen erfassten Bewertungen'];
    return [when + ' mit Ja für ' + name, when + ' mit Nein für ' + name];
  }
  const when = offset ? t("After ") : t("On ");
  if (criterion.kind === 'threshold') {
    const value = new Intl.NumberFormat(numberLocale(), { maximumSignificantDigits: 16 }).format(criterion.value) + ' ' + criterion.unit;
    return criterion.operator === 'below' ? [t("Below ") + value, value + ' or more'] : [value + ' or more', t("Below ") + value];
  }
  if (criterion.kind === 'levels') {
    const outcome = tracker.id === 'lifestyle:mood' ? 'moods' : 'ratings';
    return [when + t("days rated ") + chosenLevels(tracker, criterion), when + t("days with other recorded ") + outcome];
  }
  if (tracker.id === 'abstinence:caffeine-free') return [when + 'caffeine-free days', when + t("days with caffeine")];
  if (tracker.id.startsWith('abstinence:')) {
    const name = displayName(tracker, numberLocale()).toLowerCase().replace(/ day$/, '');
    return [when + name + t(" days"), when + t("days marked or assessed as not ") + name];
  }
  if (tracker.id === 'travel:travel-day') return offset
    ? [t("After travel"), t("After a non-travel day")] : [t("On travel days"), t("On non-travel days")];
  if (tracker.id.startsWith('food:')) {
    const name = displayName(tracker, numberLocale()).toLowerCase();
    const verb = tracker.id.endsWith('-drinks') || tracker.id.endsWith('-soft-drinks') || tracker.id === 'food:alcohol' ? 'drinking' : 'eating';
    return [offset ? t("After ") + verb + ' ' + name : t("On days with ") + name, when + t("days without ") + name];
  }
  if (tracker.id.startsWith('symptoms:') || tracker.id.startsWith('lifestyle:') || tracker.id.startsWith('medication:')) {
    return [when + t("days with ") + displayName(tracker, numberLocale()).toLowerCase(), when + t("days without ") + displayName(tracker, numberLocale()).toLowerCase()];
  }
  return [when + t("days marked Yes for ") + displayName(tracker, numberLocale()), when + t("days marked No for ") + displayName(tracker, numberLocale())];
}


type Result = NonNullable<ReturnType<typeof analyzePattern>>;

export function groupNames(first: TrackerDefinition, criterion: Criterion, offset: Offset, result: Result): [string, string] {
  if (criterion.kind !== 'auto') return comparisonLabels(first, criterion, offset);
  if (result.split === undefined) return [t("Higher readings"), t("Lower readings")];
  const rating = first.kind === 'rating' || first.kind === 'severity';
  const cut = rating ? ratingText(first,ratingLabels(first)[result.split - 1]) : measurementText(result.split, result.firstUnit, first.kind);
  return [(rating && first.id.includes(':') ? t(cut) : cut) + (numberLocale() === 'de' ? ' oder höher' : ' or higher'), t("Below ") + (rating && first.id.includes(':') ? t(cut) : cut)];
}

export function valueText(outcome: TrackerDefinition, result: Result, value?: number) {
  if (value === undefined) return '—';
  if (result.mode === 'ratings') return ratingText(outcome, ratingLabels(outcome)[value - 1]);
  return measurementText(value, result.unit, outcome.kind, outcome.displayUnit);
}

export function groupSummary(outcome: TrackerDefinition, result: Result, group: Result['matching']) {
  if (!group.total) return t("No recorded days");
  if (result.mode === 'frequency') return group.hits + ' ' + t('of') + ' ' + group.total + t(" days");
  if (result.mode === 'values') return valueText(outcome, result, group.mean);
  const max = Math.max(...group.ratings.map(item => item.count));
  const top = group.ratings.filter(item => item.count === max);
  return top.length === 1 ? (ratingText(outcome, top[0].label)) : t("Tied ratings");
}

export function descriptiveFinding(outcome: TrackerDefinition, criterion: Criterion, labels: string[], result: Result) {
  if (!result.enough) return t("Not enough data yet");
  if (result.difference !== undefined) return patternFinding(outcome, criterion, labels[result.difference > 0 ? 0 : 1], result.difference);
  const a = groupSummary(outcome, result, result.matching);
  const b = groupSummary(outcome, result, result.other);
  if (numberLocale() === 'de') {
    if (result.mode === 'ratings') return a === b ? '„' + a + '“ war in beiden Gruppen am häufigsten.' : 'Die häufigsten Bewertungen waren „' + a + '“ und „' + b + '“.';
    if (a === b) return 'Die beiden Durchschnitte sind gerundet gleich.';
    return displayName(outcome, 'de') + ' war im Durchschnitt ' + (outcome.kind === 'duration' ? 'länger' : 'höher') + ' in der Gruppe „' + labels[result.matching.mean! > result.other.mean! ? 0 : 1] + '“.';
  }
  if (result.mode === 'ratings') {
    if ([a, b].includes(t("Tied ratings"))) return t("Some ratings were equally common. Compare the counts below.");
    return a === b ? '“' + a + '” was the most common rating in both groups.' :
      t("The most common ratings were “") + a + '” and “' + b + '”.';
  }
  if (a === b) return t("The two averages look the same when rounded.");
  const group = labels[result.matching.mean! > result.other.mean! ? 0 : 1];
  const where = /^(On|After) /.test(group) ? group.charAt(0).toLowerCase() + group.slice(1) : t("in the group “") + group + '”';
  return displayName(outcome, numberLocale()) + (outcome.kind === 'duration' ? ' was longer ' : ' was higher ') + where + ' on average.';
}
