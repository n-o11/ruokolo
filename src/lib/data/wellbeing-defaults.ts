import type {EatPatternDatabase} from './database';
import {defaultTrackers} from '../domain/catalogue';
export async function repairWellbeingDefaults(db:EatPatternDatabase){return db.transaction('rw',db.trackers,db.settings,db.dailyObservations,db.logEntries,db.days,async()=>{const trackers=await db.trackers.toArray(),preferences=await db.settings.get('preferences');
 const hasJournal=Boolean(await db.dailyObservations.count()||await db.logEntries.count()||await db.days.filter(d=>Boolean(d.note?.trim())||d.waterEnough!==undefined).count());
    // Older enabled=false seeds are indistinguishable from deliberate old opt-outs.
    // Repair unmarked defaults once; preserve archived rows and explicit recorded opt-outs.
    if (!preferences?.wellbeingDefaultsInitialized && (preferences?.onboardingComplete || hasJournal || trackers.some(t=>t.enabled||t.archived))) {
      for (const id of ['lifestyle:energy-level','lifestyle:mood','lifestyle:stress-level']) {
        const existing=trackers.find(t=>t.id===id);
        if(existing?.archived || preferences?.disabledDefaultTrackerIds?.includes(id))continue;
        const repaired={...(existing ?? defaultTrackers.find(t=>t.id===id)!),enabled:true};
        await db.trackers.put(repaired);
        if(existing)Object.assign(existing,repaired);else trackers.push(repaired);
      }
      await db.updatePreferences({wellbeingDefaultsInitialized:true});
    }
});}
