import { get } from 'svelte/store';
import { unitSystem } from '../i18n';
import { convertUnit, preferredUnit } from './units';
import { numberLocale, translate, type Language } from '../i18n';
import type { Observation, ObservationValue, TrackerDefinition } from './trackers';

const scales: Record<string, readonly string[]> = {
  'lifestyle:mood': ['Very bad', 'Bad', 'Neutral', 'Good', 'Very good'],
  'lifestyle:energy-level': ['Low', 'Normal', 'High'],
  'lifestyle:stress-level': ['Low', 'Medium', 'High'],
  'lifestyle:sleep-quality': ['Poor', 'Fair', 'Good', 'Great'],
  'menstruation:period-bleeding': ['Light', 'Moderate', 'Heavy']
};

export function ratingLabels(tracker: TrackerDefinition): readonly string[] {
  return tracker.labels ?? scales[tracker.id] ??
    (tracker.kind === 'severity' ? ['Mild', 'Moderate', 'Severe'] : ['Very low', 'Low', 'Moderate', 'High', 'Very high']);
}

export function ratingText(tracker: TrackerDefinition, label: string, language: Language = numberLocale() as Language) {
  return tracker.id === 'menstruation:period-bleeding' && label === 'Light' && language === 'de' ? 'Leicht' : tracker.id.includes(':') ? translate(label, language) : label;
}

export function acceptsPresence(tracker: TrackerDefinition) {
  return tracker.kind === 'presence' || tracker.id === 'lifestyle:time-outdoors';
}

export function measurementUnit(tracker: TrackerDefinition) {
  return tracker.unit ?? (tracker.kind === 'duration' ? 'min' : tracker.kind === 'count' ? 'count' : '');
}

type NumberValue = Extract<ObservationValue, { kind: 'number' }>;

export function numericInput(tracker: TrackerDefinition, observation?: Observation): NumberValue | undefined {
  const value = observation?.state === 'positive' ? observation.value : undefined;
  if (value?.kind !== 'number' || !Number.isFinite(value.amount) || (value.amount < 0 && !['°c','°f'].includes(value.unit.toLowerCase())) || !value.unit.trim()) return;
  if(value.unit === 'steps' && !Number.isInteger(value.amount))return;
  if (acceptsPresence(tracker)) {
    if (value.measure === 'severity' && (value.unit !== 'score' || !Number.isInteger(value.amount) ||
      !ratingLabels({ ...tracker, kind: 'severity' })[value.amount - 1])) return;
    return value;
  }
  if (value.measure && value.measure !== tracker.kind) return;
  if (tracker.kind === 'rating' || tracker.kind === 'severity') {
    if (value.unit !== 'score' || !Number.isInteger(value.amount) || !ratingLabels(tracker)[value.amount - 1]) return;
  } else if (tracker.kind === 'count') {
    if (!Number.isInteger(value.amount)) return;
  } else if (tracker.kind !== 'quantity' && tracker.kind !== 'duration') return;
  return { ...value, measure: tracker.kind };
}

export const hydrationGoal = 'Hydration goal completed';

export function recordedLabel(tracker: TrackerDefinition, observation?: Observation): string | undefined {
  if (observation?.state !== 'positive') return;
  if (tracker.id === 'lifestyle:water-intake' && observation.value?.kind === 'text' &&
      observation.value.text === hydrationGoal) return 'Earlier water check-in without a defined target';
  const number = numericInput(tracker, observation);
  if (number) {
    if (number.measure === 'rating' || number.measure === 'severity') {
      const label=ratingLabels(number.measure === 'severity' ? { ...tracker, kind: 'severity' } : tracker)[number.amount - 1];
      return tracker.id==='menstruation:period-bleeding' && label==='Light' && numberLocale()==='de'?'Leicht':label;
    }
    const shownUnit = tracker.displayUnit || preferredUnit(number.unit, get(unitSystem));
    const shownAmount = convertUnit(number.amount, number.unit, shownUnit);
    const amount = new Intl.NumberFormat(numberLocale(), { maximumFractionDigits: 4 }).format(shownAmount ?? number.amount);
    return number.unit === 'count' ? amount : amount + ' ' + (shownAmount === undefined ? number.unit : shownUnit);
  }
  if (tracker.kind === 'notes' && observation.value?.kind === 'text' && observation.value.text.trim()) return observation.value.text;
  if (tracker.kind === 'unique-items' && observation.value?.kind === 'items' && observation.value.itemIds.length) return observation.value.itemIds.join(', ');
  return undefined;
}

export function needsValue(tracker: TrackerDefinition, observation?: Observation) {
  if(observation?.state==='positive' && observation.noteOnly)return false;
  return !acceptsPresence(tracker) && (observation?.state === 'negative' ||
    (observation?.state === 'positive' && recordedLabel(tracker, observation) === undefined));
}

