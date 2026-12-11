import Leaf from 'lucide-svelte/icons/leaf';
import Droplet from 'lucide-svelte/icons/droplet';
import Dumbbell from 'lucide-svelte/icons/dumbbell';
import Bike from 'lucide-svelte/icons/bike';
import BookOpen from 'lucide-svelte/icons/book-open';
import Pen from 'lucide-svelte/icons/pen';
import Star from 'lucide-svelte/icons/star';
import Circle from 'lucide-svelte/icons/circle';
import Square from 'lucide-svelte/icons/square';
import Sprout from 'lucide-svelte/icons/sprout';
import type { Template } from '$lib/domain/templates';
import type { TrackerDefinition } from '$lib/domain/trackers';
import { trackerIcon } from './icons';

export const challengeSymbolIcons = { leaf: Leaf, water: Droplet, workout: Dumbbell, bicycle: Bike, book: BookOpen, pen: Pen, star: Star, circle: Circle, square: Square };

export function templateIcon(template: Template, trackers: TrackerDefinition[]) {
  if (template.id === 'plants') return Sprout;
  const source = template.rules.source;
  const tracker = 'trackerId' in source && trackers.find(({ id }) => id === source.trackerId);
  return tracker ? trackerIcon(tracker) : challengeSymbolIcons[template.symbol];
}
