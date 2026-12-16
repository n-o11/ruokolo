import { measurementText } from './insight-presentation';
import { convertChallengeValue } from './challenges';
import { type analyzePattern, type Criterion, type Offset } from './patterns';
import { measurementUnit, ratingLabels } from './tracker-input';
import type { TrackerDefinition } from './trackers';

const commonUnits = ['h', 'min', 'L', 'ml', 'kg', 'g', 'mg', 'km', 'm', 'mi', 'count'];

export function patternUnits(tracker: TrackerDefinition, selected: string, historical: string[]) {
  const preferred = measurementUnit(tracker) || selected || historical[0];
  if (!preferred) return [];
  return [...new Set([preferred, selected, ...historical, ...commonUnits])].filter((unit) => unit &&
    (unit === selected || unit === preferred || convertChallengeValue(1, preferred, unit) !== undefined));
}

export function patternDescription(tracker: TrackerDefinition, criterion: Criterion) {
  if (criterion.kind === 'threshold') return tracker.name + ' ' + conditionText(criterion);
  if (criterion.kind === 'levels') return tracker.name + ' rated ' + chosenLevels(tracker, criterion);
  return tracker.name;
}

export function patternFinding(outcome: TrackerDefinition, criterion: Criterion, groupLabel: string, difference: number) {
  if (difference === 0) return 'This outcome was equally frequent in both groups.';
  const group = groupLabel.charAt(0).toLowerCase() + groupLabel.slice(1);
  const subject = criterion.kind === 'presence' ? outcome.name + ' was reported' : 'This outcome was recorded';
  return subject + ' more often ' + (/^(on|after) /.test(group) ? group : 'in the group “' + groupLabel + '”') + '.';
}

function conditionText(criterion: Extract<Criterion, { kind: 'threshold' }>) {
  const value = new Intl.NumberFormat('en', { maximumSignificantDigits: 16 }).format(criterion.value) + ' ' + criterion.unit;
  return (criterion.operator === 'below' ? 'below ' : 'at least ') + value;
}

function chosenLevels(tracker: TrackerDefinition, criterion: Extract<Criterion, { kind: 'levels' }>) {
  return criterion.levels.map((level) => ratingLabels(tracker)[level - 1]).join(' or ');
}

export function comparisonLabels(tracker: TrackerDefinition, criterion: Criterion, offset: Offset): [string, string] {
  const when = offset ? 'After ' : 'On ';
  if (criterion.kind === 'threshold') {
    const value = new Intl.NumberFormat('en', { maximumSignificantDigits: 16 }).format(criterion.value) + ' ' + criterion.unit;
    return criterion.operator === 'below' ? ['Below ' + value, value + ' or more'] : [value + ' or more', 'Below ' + value];
  }
  if (criterion.kind === 'levels') {
    const outcome = tracker.id === 'lifestyle:mood' ? 'moods' : 'ratings';
    return [when + 'days rated ' + chosenLevels(tracker, criterion), when + 'days with other recorded ' + outcome];
  }
  if (tracker.id === 'abstinence:caffeine-free') return [when + 'caffeine-free days', when + 'days with caffeine'];
  if (tracker.id.startsWith('abstinence:')) {
    const name = tracker.name.toLowerCase().replace(/ day$/, '');
    return [when + name + ' days', when + 'days marked or assessed as not ' + name];
  }
  if (tracker.id === 'travel:travel-day') return offset
    ? ['After travel', 'After a non-travel day'] : ['On travel days', 'On non-travel days'];
  if (tracker.id.startsWith('food:')) {
    const name = tracker.name.toLowerCase();
    const verb = tracker.id.endsWith('-drinks') || tracker.id.endsWith('-soft-drinks') || tracker.id === 'food:alcohol' ? 'drinking' : 'eating';
    return [offset ? 'After ' + verb + ' ' + name : 'On days with ' + name, when + 'days without ' + name];
  }
  if (tracker.id.startsWith('symptoms:') || tracker.id.startsWith('lifestyle:') || tracker.id.startsWith('medication:')) {
    return [when + 'days with ' + tracker.name.toLowerCase(), when + 'days without ' + tracker.name.toLowerCase()];
  }
  return [when + 'days marked Yes for ' + tracker.name, when + 'days marked No for ' + tracker.name];
}


type Result = NonNullable<ReturnType<typeof analyzePattern>>;

export function groupNames(first: TrackerDefinition, criterion: Criterion, offset: Offset, result: Result): [string, string] {
  if (criterion.kind !== 'auto') return comparisonLabels(first, criterion, offset);
  if (result.split === undefined) return ['Higher readings', 'Lower readings'];
  const rating = first.kind === 'rating' || first.kind === 'severity';
  const cut = rating ? ratingLabels(first)[result.split - 1] : measurementText(result.split, result.firstUnit, first.kind);
  return [cut + ' or higher', 'Below ' + cut];
}

export function valueText(outcome: TrackerDefinition, result: Result, value?: number) {
  if (value === undefined) return '—';
  if (result.mode === 'ratings') return ratingLabels(outcome)[value - 1];
  return measurementText(value, result.unit, outcome.kind);
}

export function groupSummary(outcome: TrackerDefinition, result: Result, group: Result['matching']) {
  if (!group.total) return 'No recorded days';
  if (result.mode === 'frequency') return group.hits + ' of ' + group.total + ' days';
  if (result.mode === 'values') return valueText(outcome, result, group.mean);
  const max = Math.max(...group.ratings.map(item => item.count));
  const top = group.ratings.filter(item => item.count === max);
  return top.length === 1 ? top[0].label : 'Tied ratings';
}

export function descriptiveFinding(outcome: TrackerDefinition, criterion: Criterion, labels: string[], result: Result) {
  if (!result.enough) return 'Not enough data yet';
  if (result.difference !== undefined) return patternFinding(outcome, criterion, labels[result.difference > 0 ? 0 : 1], result.difference);
  const a = groupSummary(outcome, result, result.matching);
  const b = groupSummary(outcome, result, result.other);
  if (result.mode === 'ratings') {
    if ([a, b].includes('Tied ratings')) return 'Some ratings were equally common. Compare the counts below.';
    return a === b ? '“' + a + '” was the most common rating in both groups.' :
      'The most common ratings were “' + a + '” and “' + b + '”.';
  }
  if (a === b) return 'The two averages look the same when rounded.';
  const group = labels[result.matching.mean! > result.other.mean! ? 0 : 1];
  const where = /^(On|After) /.test(group) ? group.charAt(0).toLowerCase() + group.slice(1) : 'in the group “' + group + '”';
  return outcome.name + (outcome.kind === 'duration' ? ' was longer ' : ' was higher ') + where + ' on average.';
}
