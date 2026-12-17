import { describe, expect, it } from 'vitest';
import { defaultTrackers } from '../../src/lib/domain/catalogue';
import { initialTrackers, interestTrackers, starterTrackers, type Interest } from '../../src/lib/domain/first-experience';

describe('first journal', () => {
  it('uses the starter set when skipped or when only plant diversity is selected', () => {
    expect(initialTrackers([])).toEqual(['symptoms:headache', 'lifestyle:energy-level', 'lifestyle:mood', 'lifestyle:stress-level']);
    expect(initialTrackers(['plants'])).toEqual(initialTrackers([]));
  });

  it('supports every combination with four to eleven known, unique trackers', () => {
    const interests = Object.keys(interestTrackers) as Interest[];
    const knownIds = new Set(defaultTrackers.map(({ id }) => id));
    for (let mask = 0; mask < 2 ** interests.length; mask++) {
      const selection = interests.filter((_, index) => mask & (1 << index));
      const ids = initialTrackers(selection);
      expect(ids.length).toBeGreaterThanOrEqual(4);
      expect(ids.length).toBeLessThanOrEqual(11);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.every((id) => knownIds.has(id))).toBe(true);
      expect(ids.includes('symptoms:headache')).toBe(true);
      if (selection.filter(interest => interestTrackers[interest].length && interest !== 'wellbeing').length <= 7) for (const interest of selection) expect(ids).toEqual(expect.arrayContaining(interestTrackers[interest].slice(0, 1)));
      expect(ids.slice(0, 4)).toEqual(initialTrackers([]));
    }
  });
});

