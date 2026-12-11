import { describe, expect, it } from 'vitest';
import { defaultTrackers } from '../../src/lib/domain/catalogue';
import { initialTrackers, interestTrackers, starterTrackers, type Interest } from '../../src/lib/domain/first-experience';

describe('first journal', () => {
  it('uses the starter set when skipped or when only plant diversity is selected', () => {
    expect(initialTrackers([])).toEqual(starterTrackers);
    expect(initialTrackers(['plants'])).toEqual(starterTrackers);
  });

  it('supports every combination with four to eight known, unique trackers', () => {
    const interests = Object.keys(interestTrackers) as Interest[];
    const knownIds = new Set(defaultTrackers.map(({ id }) => id));
    for (let mask = 0; mask < 2 ** interests.length; mask++) {
      const selection = interests.filter((_, index) => mask & (1 << index));
      const ids = initialTrackers(selection);
      expect(ids.length).toBeGreaterThanOrEqual(4);
      expect(ids.length).toBeLessThanOrEqual(8);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.every((id) => knownIds.has(id) && !id.startsWith('medication:'))).toBe(true);
      expect(ids.includes('symptoms:headache')).toBe(selection.includes('wellbeing'));
      for (const interest of selection) expect(ids).toEqual(expect.arrayContaining(interestTrackers[interest].slice(0, 1)));
    }
  });
});

