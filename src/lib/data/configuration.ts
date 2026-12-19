import { selectionIds, withGroupedParents } from '../domain/grouped-input';
import { categoryFor } from '../domain/acceptance-catalogue';
import type { TrackerGroup } from '../domain/daily';
import { defaultTrackers, trackerGroups } from '../domain/catalogue';
import { db } from './database';

export async function readConfiguration() {
  return db.transaction('r', db.trackers, db.groups, db.settings, async () => {
    const [trackers, savedGroups, preferences] = await Promise.all([
      db.trackers.toArray(), db.groups.toArray(), db.settings.get('preferences')
    ]);
    const groups = new Map<string, TrackerGroup>(
      trackerGroups.map((group, order) => [group.id, { ...group, order }])
    );
    for (const group of savedGroups) {
      const builtIn = trackerGroups.find(g => g.id === group.id);
      const legacyNames: Record<string,string> = {symptoms:'Symptoms & wellbeing', meals:'Meal origin & ingredient knowledge', lifestyle:'Activity & lifestyle', abstinence:'Abstinence & dietary patterns'};
      if(group.id==='work')continue;
      groups.set(group.id,builtIn?{...group,name:builtIn.name,order:trackerGroups.findIndex(g=>g.id===group.id)}:{...group,order:trackerGroups.length+group.order});
    }
    const savedIds = new Set(trackers.map(({ id }) => id));
    const newCatalogue = defaultTrackers.filter(({ id }) => !savedIds.has(id));
    return {
      trackers: withGroupedParents([
        ...trackers.map((row) => { const tracker = { ...row, groupId: categoryFor(row) }; return           tracker.id === 'meals:home-cooked-main-meals' && tracker.name === 'Home-cooked main meals'
            ? { ...tracker, name: 'Home-cooked meals' } : tracker; }),
        ...newCatalogue
      ]),
      groups: [...groups.values()].sort((a, b) => a.id==='abstinence'?1:b.id==='abstinence'?-1:a.order - b.order || a.id.localeCompare(b.id)),
      advancedControls: preferences?.advancedControls ?? false,
      gardenEnabled: preferences?.gardenEnabled ?? false,
      showPlantLogging: preferences?.showPlantLogging ?? false,
      iconStyle: preferences?.iconStyle ?? 'line',
      onboardingComplete: preferences?.onboardingComplete ?? false
    };
  });
}

export async function lockedTrackerInputs() {
  const [daily, events, challenges, patterns] = await Promise.all([
    db.dailyObservations.toCollection().primaryKeys(),
    db.logEntries.orderBy('[trackerId+date]').uniqueKeys(),
    db.challenges.toArray(), db.patterns.toArray()
  ]);
  const ids = new Set(daily.map(([id]) => id));
  for (const key of events) if (Array.isArray(key) && typeof key[0] === 'string') ids.add(key[0]);
  for (const challenge of challenges) {
    for (const { rules: { source } } of challenge.revisions) {
      if ('trackerId' in source) ids.add(source.trackerId);
    }
  }
  for (const pattern of patterns) {
    ids.add(pattern.first.trackerId);
    ids.add(pattern.outcome.trackerId);
  }
  return ids;
}

export async function moveTracker(id: string, direction: -1 | 1) {
  await db.transaction('rw', db.trackers, async () => {
    const current = await db.trackers.get(id);
    if (!current) return;
    const peers = (await db.trackers.where('groupId').equals(current.groupId).toArray())
      .filter((tracker) => !tracker.archived && tracker.enabled && tracker.pinned === current.pinned)
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    const index = peers.findIndex((tracker) => tracker.id === id);
    if (index < 0 || !peers[index + direction]) return;
    [peers[index], peers[index + direction]] = [peers[index + direction], peers[index]];
    await db.trackers.bulkPut(peers.map((tracker, order) => ({ ...tracker, order })));
  });
}

export async function moveGroup(id: string, direction: -1 | 1) {
  await db.transaction('rw', db.trackers, db.settings, db.groups, async () => {
    const { groups } = await readConfiguration();
    const index = groups.findIndex((group) => group.id === id);
    if (index < 0 || !groups[index + direction]) return;
    [groups[index], groups[index + direction]] = [groups[index + direction], groups[index]];
    await db.groups.bulkPut(groups.map((group, order) => ({ ...group, order })));
  });
}

export async function setTrackerEnabled(tracker: import('../domain/trackers').TrackerDefinition, enabled:boolean) {
 await db.transaction('rw',db.trackers,db.settings,async()=>{const preferences=await db.settings.get('preferences');const disabled=new Set(preferences?.disabledDefaultTrackerIds ?? []);if(enabled)disabled.delete(tracker.id);else disabled.add(tracker.id);await db.updatePreferences({disabledDefaultTrackerIds:[...disabled]});const current=await db.trackers.get(tracker.id) ?? tracker;await db.trackers.put({...current,enabled});if(!enabled)for(const id of selectionIds(tracker.id))await db.trackers.update(id,{enabled:false});});
}
