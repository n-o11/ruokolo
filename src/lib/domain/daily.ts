import type { LocalDate } from './local-date';
import type { DailyObservation, LogEntry, TrackerDefinition } from './trackers';

export interface DayDetails {
  waterEnough?: boolean;
  date: LocalDate;
  note?: string;
  reviewed?: boolean;
}

export interface TrackerGroup {
  id: string;
  name: string;
  order: number;
  collapsed?: boolean;
}

export function journalGroupName(group: TrackerGroup) {
  return group.id === 'meals' && group.name === 'Meal origin & ingredient knowledge' ? 'Meal origin' : group.name;
}

export interface DaySnapshot {
  observations: DailyObservation[];
  events: LogEntry[];
  details?: DayDetails;
}

export function sortTrackers(a: TrackerDefinition, b: TrackerDefinition) {
  return Number(b.pinned) - Number(a.pinned) || a.order - b.order || a.id.localeCompare(b.id);
}

export const ingredientOptions = {
  known: 'Known',
  partial: 'Partially known',
  unknown: 'Unknown'
} as const;

export const foodFacts = {
  'animal-derived': 'Other animal-derived ingredient (e.g. honey)',
  'added-sugar': 'Added sugar',
  'soft-drink': 'Soft drink'
} as const;

const meat = ['red-meat', 'processed-meat', 'poultry'];
const animal = [...meat, 'fish-and-seafood', 'dairy', 'eggs'];

const restrictions: Record<string, {
  definition: string;
  categories?: string[];
  fact?: keyof typeof foodFacts;
  ingredientIndependent?: boolean;
}> = {
  'lactose-free': { definition: 'No lactose. Dairy does not automatically imply lactose.', categories: ['lactose'] },
  'no-between-meal-eating': { definition: 'No between-meal eating, including fruit snacks.', categories: ['between-meal-eating'], ingredientIndependent: true },
  'no-salty-snacks': { definition: 'No salty snacks such as chips.', categories: ['chips-and-salty-snacks'], ingredientIndependent: true },
  'no-sweets': { definition: 'No sweets or candy.', categories: ['sweets-and-candy','sour-candy','liquorice'], ingredientIndependent: true },
  'dairy-free': { definition: 'No dairy.', categories: ['dairy'] },
  'meat-free': { definition: 'No meat, including poultry.', categories: meat },
  'red-meat-free': { definition: 'No red meat.', categories: ['red-meat'] },
  'vegetarian-day': { definition: 'No meat, fish or seafood.', categories: [...meat, 'fish-and-seafood'] },
  'vegan-day': { definition: 'No animal-derived ingredients, including dairy, eggs and honey.', categories: animal, fact: 'animal-derived' },
  'snack-free': { definition: 'No snack occasions or chips & salty snacks.', categories: ['chips-and-salty-snacks'], ingredientIndependent: true },
  'caffeine-free': { definition: 'No caffeine.', categories: ['caffeinated-drinks','caffeine'] },
  'added-sugar-free': { definition: 'No added sugar. Naturally occurring sugar in whole fruit is excluded.', fact: 'added-sugar' },
  'alcohol-free': { definition: 'No alcohol.', categories: ['alcohol'] },
  'soft-drink-free': { definition: 'No soft drinks, including sugar-free soft drinks.', categories: ['sugar-free-soft-drinks'], fact: 'soft-drink', ingredientIndependent: true },
  'fast-food-free': { definition: 'No fast food.', categories: ['fast-food'], ingredientIndependent: true }
};

export function assessAbstinence(trackerId: string, day: DaySnapshot) {
  if (!trackerId.startsWith('abstinence:')) return undefined;
  const rule = restrictions[trackerId.slice('abstinence:'.length)];
  if (!rule) return undefined;

  const sources: (DailyObservation | LogEntry)[] = [...day.observations, ...day.events];
  const conflicts = new Set<string>();
  let uncertain = false;

  for (const record of sources) {
    if (!rule.ingredientIndependent && record.trackerId === 'meals:uncertain-ingredients' &&
        record.state !== 'negative') uncertain = true;
    if (record.state !== 'positive') continue;
    const event = 'id' in record ? record as LogEntry : undefined;
    const categories = [record.trackerId, ...(event?.food?.categoryIds ?? [])];
    if ((['abstinence:snack-free','abstinence:no-between-meal-eating'].includes(trackerId) && event?.meal?.occasion === 'snack') ||
        rule.categories?.some((category) => categories.includes(`food:${category}`)) ||
        (rule.fact && event?.food?.facts?.includes(rule.fact))) {
      conflicts.add(record.trackerId);
    }
    if (!rule.ingredientIndependent &&
        (event?.meal?.ingredients === 'partial' || event?.meal?.ingredients === 'unknown')) {
      uncertain = true;
    }
  }

  const claim = day.observations.find((record) => record.trackerId === trackerId)?.state ?? 'missing';
  const status = conflicts.size ? 'contradicted'
    : claim === 'positive' ? (uncertain ? 'uncertain' : 'confirmed')
    : uncertain && claim === 'missing' ? 'uncertain' : claim;
  return { definition: rule.definition, status, claim, sources: [...conflicts] } as const;
}

export function isFoodTracker(tracker: TrackerDefinition) {
  return tracker.id.startsWith('food:') || tracker.groupId === 'food';
}

export function isMealOrigin(id: string) {
  return id.startsWith('meals:') && id !== 'meals:uncertain-ingredients';
}

export function allowsEvents(tracker: TrackerDefinition) {
  if (tracker.kind !== 'presence') {
    return !tracker.id.includes(':') && tracker.mode === 'repeat' && ['count', 'quantity', 'duration'].includes(tracker.kind);
  }
  if (tracker.id.startsWith('abstinence:') || tracker.id === 'meals:uncertain-ingredients') return false;
  if (tracker.mode) return tracker.mode === 'repeat';
  return isFoodTracker(tracker) || isMealOrigin(tracker.id) ||
    tracker.id.startsWith('medication:') || tracker.id.startsWith('lifestyle:') ||
    tracker.groupId === 'medication' || tracker.groupId === 'lifestyle';
}

export function defaultMode(tracker: TrackerDefinition) {
  return allowsEvents(tracker) ? 'repeat' : 'daily';
}
