import type { LocalDate } from './local-date';

export type TrackerKind = 'presence' | 'count' | 'quantity' | 'duration' |
  'severity' | 'rating' | 'unique-items' | 'notes';

export interface TrackerDefinition {
  id: string;
  name: string;
  groupId: string;
  kind: TrackerKind;
  order: number;
  enabled: boolean;
  pinned: boolean;
  archived: boolean;
  sourceId?: string;
  displayUnit?: string;
  simpleWater?: boolean;
  emoji?: string;
  goal?: { amount: number; unit: string; direction: 'minimum' | 'maximum'; source: string };
  mode?: 'daily' | 'repeat';
  unit?: string;
  labels?: string[];
  color?: string;
}

export const observationLabels = {
  positive: 'Yes',
  negative: 'No',
  unknown: 'Unknown',
  missing: 'Not recorded'
} as const;

export type ObservationState = keyof typeof observationLabels;
export type ObservationValue =
  | { kind: 'number'; amount: number; unit: string; measure?: 'count' | 'quantity' | 'duration' | 'severity' | 'rating' }
  | { kind: 'items'; itemIds: string[] }
  | { kind: 'text'; text: string };

export type Observation =
  | { state: 'positive'; value?: ObservationValue; note?: string; noteOnly?: boolean }
  | { state: 'negative' | 'unknown'; note?: string };

export type DailyObservation = Observation & {
  trackerId: string;
  date: LocalDate;
};

export type LogEntry = Observation & {
  id: string;
  trackerId: string;
  date: LocalDate;
  instant?: string;
  timeZone?: string;
  localTime?: string;
  medicationName?: string;
  createdAt?: number;
  plantIds?: string[];
  food?: {
    name?: string;
    categoryIds?: string[];
    facts?: ('animal-derived' | 'added-sugar' | 'soft-drink')[];
  };
  meal?: {
    ingredients?: 'known' | 'partial' | 'unknown';
    occasion?: 'main' | 'snack';
  };
};

export const trackerKinds: Record<TrackerKind, string> = {
  presence: 'Yes / No', count: 'Counter', quantity: 'Quantity',
  duration: 'Duration', severity: 'Severity', rating: 'Rating',
  'unique-items': 'Unique items', notes: 'Text'
};

export function observationState(observation: Observation | undefined): ObservationState {
  return observation?.state === 'positive' && observation.noteOnly ? 'missing' : observation?.state ?? 'missing';
}
