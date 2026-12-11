export const interestTrackers = {
  food: ['food:fruit', 'food:vegetables', 'lifestyle:water-intake', 'meals:home-cooked-main-meals'],
  wellbeing: ['lifestyle:mood', 'symptoms:headache'],
  sleep: ['lifestyle:sleep-duration', 'lifestyle:energy-level'],
  movement: ['lifestyle:walking', 'lifestyle:workout'],
  plants: []
} as const;

export type Interest = keyof typeof interestTrackers;
export const starterTrackers = ['lifestyle:water-intake', 'food:fruit', 'food:vegetables', 'lifestyle:walking'];

export function initialTrackers(interests: readonly Interest[]) {
  const groups = Object.entries(interestTrackers).filter(([id]) => interests.includes(id as Interest))
    .map(([, ids]) => ids);
  const selected = new Set<string>();
  for (let rank = 0; rank < 4; rank++) {
    for (const ids of groups) if (ids[rank] && selected.size < 8) selected.add(ids[rank]);
  }
  for (const id of starterTrackers) if (selected.size < 4) selected.add(id);
  return [...selected];
}
