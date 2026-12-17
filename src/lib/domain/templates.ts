import { get } from 'svelte/store';
import { weekStart } from '../i18n';
import type { Challenge, ChallengeRules, ChallengeSource } from './challenges';
import { shiftLocalDate, type LocalDate } from './local-date';
import { monthAt, weekAt } from './periods';

export interface Template {
  id: string;
  section: 'Food & dietary patterns' | 'Activity & lifestyle' | 'Personal habits';
  name: string;
  description: string;
  rules: Omit<ChallengeRules, 'start' | 'end'>;
  symbol: Challenge['symbol'];
}
const tracker = (trackerId: string): ChallengeSource => ({ kind: 'tracker', trackerId });
const dietary = (trackerId: string): ChallengeSource => ({ kind: 'dietary', trackerId: 'abstinence:' + trackerId });
const manual: ChallengeSource = { kind: 'manual' };

export const templates: Template[] = [
  { id: 'plants', section: 'Food & dietary patterns', name: '30 Plants per Week', description: 'Track distinct identified plants from your food and meal entries.', symbol: 'leaf', rules: { kind: 'unique', source: { kind: 'plants' }, target: 30, recurrence: 'week' } },
  { id: 'vegan', section: 'Food & dietary patterns', name: 'One Vegan Day per Week', description: 'Count days confirmed by your vegan-day records and dietary evidence.', symbol: 'leaf', rules: { kind: 'abstinence', source: dietary('vegan-day'), target: 1, recurrence: 'week' } },
  { id: 'vegetarian', section: 'Food & dietary patterns', name: 'Vegetarian days', description: 'Count confirmed vegetarian days.', symbol: 'leaf', rules: { kind: 'abstinence', source: dietary('vegetarian-day'), target: 3, recurrence: 'week' } },
  { id: 'fruit', section: 'Food & dietary patterns', name: 'Fruit every day', description: 'Count days with fruit recorded.', symbol: 'leaf', rules: { kind: 'habit', source: tracker('food:fruit'), target: 100, recurrence: 'week' } },
  { id: 'vegetables', section: 'Food & dietary patterns', name: 'Vegetables every day', description: 'Count days with vegetables recorded.', symbol: 'leaf', rules: { kind: 'habit', source: tracker('food:vegetables'), target: 100, recurrence: 'week' } },
  { id: 'home', section: 'Food & dietary patterns', name: 'Home-cooked meals', description: 'Count days with a home-cooked meal.', symbol: 'square', rules: { kind: 'days', source: tracker('meals:home-cooked-main-meals'), target: 4, recurrence: 'week' } },
  { id: 'takeaway', section: 'Food & dietary patterns', name: 'Less takeaway', description: 'Set a maximum number of takeaway days per week.', symbol: 'square', rules: { kind: 'limit', source: tracker('meals:takeaway-delivery'), target: 2, limitBasis: 'days', recurrence: 'week' } },
  { id: 'red-meat', section: 'Food & dietary patterns', name: 'Limit red meat', description: 'Set a maximum number of red-meat days per week.', symbol: 'square', rules: { kind: 'limit', source: tracker('food:red-meat'), target: 2, limitBasis: 'days', recurrence: 'week' } },
  { id: 'processed-meat', section: 'Food & dietary patterns', name: 'No processed meat', description: 'Count days you confirmed no processed meat.', symbol: 'leaf', rules: { kind: 'abstinence', source: tracker('food:processed-meat'), everyDay: true, target: 7, recurrence: 'week' } },
  { id: 'snack', section: 'Food & dietary patterns', name: 'Snack-free days', description: 'Seven consecutive days without snacks.', symbol: 'leaf', rules: { kind: 'abstinence', source: dietary('snack-free'), everyDay: true, target: 7, recurrence: 'once' } },
  { id: 'sugar', section: 'Food & dietary patterns', name: 'No added sugar', description: 'Count confirmed added-sugar-free days.', symbol: 'leaf', rules: { kind: 'abstinence', source: dietary('added-sugar-free'), everyDay: true, target: 7, recurrence: 'week' } },
  { id: 'alcohol-days', section: 'Food & dietary patterns', name: 'Alcohol-free days', description: 'Mark the days you didn’t drink alcohol.', symbol: 'water', rules: { kind: 'abstinence', source: tracker('food:alcohol'), everyDay: true, target: 14, recurrence: 'once' } },
  { id: 'alcohol', section: 'Food & dietary patterns', name: 'Alcohol-free month', description: 'Confirm alcohol-free days for one calendar month.', symbol: 'water', rules: { kind: 'abstinence', source: dietary('alcohol-free'), everyDay: true, target: 30, recurrence: 'once' } },
  { id: 'soft-drinks', section: 'Food & dietary patterns', name: 'No soft drinks', description: 'Count confirmed soft-drink-free days.', symbol: 'water', rules: { kind: 'abstinence', source: dietary('soft-drink-free'), everyDay: true, target: 7, recurrence: 'week' } },
  { id: 'caffeine', section: 'Food & dietary patterns', name: 'Caffeine-free days', description: 'Set a target for confirmed caffeine-free days.', symbol: 'leaf', rules: { kind: 'abstinence', source: dietary('caffeine-free'), target: 3, recurrence: 'week' } },
  { id: 'yoga', section: 'Activity & lifestyle', name: 'Daily yoga', description: 'Keep a running count of yoga days.', symbol: 'circle', rules: { kind: 'habit', source: tracker('lifestyle:yoga'), target: 100, recurrence: 'once' } },
  { id: 'workout', section: 'Activity & lifestyle', name: 'Monthly workout target', description: 'Count individual workout events.', symbol: 'workout', rules: { kind: 'events', source: tracker('lifestyle:workout'), target: 8, recurrence: 'month' } },
  { id: 'cycling', section: 'Activity & lifestyle', name: 'Cycling distance', description: 'Add up distances on cycling events.', symbol: 'bicycle', rules: { kind: 'quantity', source: tracker('lifestyle:cycling'), target: 20, unit: 'km', stream: 'events', recurrence: 'week' } },
  { id: 'meditation', section: 'Activity & lifestyle', name: 'Daily meditation', description: 'Keep a running count of meditation days.', symbol: 'circle', rules: { kind: 'habit', source: tracker('lifestyle:meditation'), target: 100, recurrence: 'once' } },
  { id: 'water', section: 'Activity & lifestyle', name: 'Personal water intake target', description: 'Choose a daily amount in litres.', symbol: 'water', rules: { kind: 'minimum', source: tracker('lifestyle:water-intake'), target: 1, unit: 'L', stream: 'daily', recurrence: 'week' } },
  { id: 'exercise', section: 'Activity & lifestyle', name: 'Daily exercise', description: 'Track days with a workout.', symbol: 'workout', rules: { kind: 'habit', source: tracker('lifestyle:workout'), target: 100, recurrence: 'week' } },
  { id: 'habit', section: 'Activity & lifestyle', name: 'Custom daily habit', description: 'Record a habit manually.', symbol: 'star', rules: { kind: 'habit', source: manual, target: 100, recurrence: 'once' } },
  { id: 'screen-limit', section: 'Activity & lifestyle', name: 'Personal screen time limit', description: 'Choose your own recreational screen time limit in hours.', symbol: 'star', rules: { kind: 'limit', limitBasis: 'quantity', source: tracker('digital:recreational-screen-time'), target: 1, unit: 'h', stream: 'daily', recurrence: 'week' } },
  { id: 'screen-free-morning', section: 'Activity & lifestyle', name: 'Screen-free mornings', description: 'First 30 minutes after waking without screens.', symbol: 'star', rules: { kind: 'habit', source: tracker('digital:screen-free-morning'), target: 100, recurrence: 'week' } },
  { id: 'phone-free-bed', section: 'Activity & lifestyle', name: 'No phone in bed', description: 'Record days without a phone in bed.', symbol: 'star', rules: { kind: 'abstinence', source: tracker('digital:phone-in-bed'), target: 7, recurrence: 'week' } },
  { id: 'outdoors', section: 'Activity & lifestyle', name: '30 minutes outdoors', description: 'A personal goal for time outdoors.', symbol: 'leaf', rules: { kind: 'minimum', source: tracker('lifestyle:time-outdoors'), target: 30, unit: 'min', stream: 'daily', recurrence: 'week' } },
  { id: 'no-energy-drinks', section: 'Food & dietary patterns', name: 'No energy drinks', description: 'Record days without energy drinks.', symbol: 'water', rules: { kind: 'abstinence', source: tracker('food:energy-drinks'), target: 7, recurrence: 'week' } },
  { id: 'reading', section: 'Personal habits', name: 'Reading', description: 'Record days you spent reading.', symbol: 'book', rules: { kind: 'days', source: manual, target: 4, recurrence: 'week' } },
  { id: 'writing', section: 'Personal habits', name: 'Writing', description: 'Record days you spent writing.', symbol: 'pen', rules: { kind: 'days', source: manual, target: 3, recurrence: 'week' } },
  { id: 'custom', section: 'Personal habits', name: 'Custom challenge', description: 'Choose a rule and a progress source.', symbol: 'square', rules: { kind: 'habit', source: manual, target: 100, recurrence: 'once' } }
];

export function templateRules(template: Template | undefined, today: LocalDate): ChallengeRules {
  if (!template) return { ...templates.at(-1)!.rules, weekStart: get(weekStart), start: today };
  if (template.id === 'alcohol-days') return { ...template.rules, start: today, end: shiftLocalDate(today, 13) };
  if (template.id === 'snack') return { ...template.rules, start: today, end: shiftLocalDate(today, 6) };
  const recurrence = template.rules.recurrence;
  const month = monthAt(today);
  const start = recurrence === 'week' ? weekAt(today, 0, get(weekStart)).start : recurrence === 'month' || template.id === 'alcohol' ? month.start : today;
  return { ...template.rules, weekStart: get(weekStart), start, end: template.id === 'alcohol' ? month.end : undefined };
}
