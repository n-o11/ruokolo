export const interestTrackers = {
  food: ['food:fruit', 'food:vegetables', 'meals:home-cooked-main-meals'],
  wellbeing: ['lifestyle:mood', 'symptoms:headache'],
  sleep: ['lifestyle:sleep-duration', 'lifestyle:energy-level'],
  movement: ['lifestyle:walking', 'lifestyle:workout'],
  medication: ['medication:other-medication'],
  consumption: ['food:alcohol', 'abstinence:smoke-free'],
  travel: ['travel:travel-day'],
  digital: ['digital:screen-free-morning', 'digital:recreational-screen-time'],
  social: ['lifestyle:social-interaction','work:daily'],
  connection: ['connection:hugs'],
  eating: ['meals:home-cooked-main-meals'],
  context: ['weather:daily'],
  plants: []
} as const;

export type Interest = keyof typeof interestTrackers;
export const starterTrackers = ['food:fruit', 'food:vegetables', 'lifestyle:walking', 'lifestyle:sleep-duration'];

export function initialTrackers(interests: readonly Interest[]) {
  const groups = Object.entries(interestTrackers).filter(([id]) => interests.includes(id as Interest))
    .map(([, ids]) => ids);
  const selected = new Set<string>(['symptoms:headache', 'lifestyle:energy-level', 'lifestyle:mood', 'lifestyle:stress-level']);
  for (let rank = 0; rank < 4; rank++) {
    for (const ids of groups) if (ids[rank] && selected.size < 11) selected.add(ids[rank]);
  }
  for (const id of starterTrackers) if (selected.size < 4) selected.add(id);
  return [...selected];
}
