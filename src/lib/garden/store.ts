import {db} from '../data/database';
import {collectBackup} from '../data/backup';
import {gardenProgress} from './progress';
import {defaultTrackers} from '../domain/catalogue';
import {gardenAvailability} from './availability';
import {knowledge} from './knowledge';
import {offerKnowledge,nextKnowledgeWeek,type WeekStart} from './reading';
import {toLocalDate} from '../domain/local-date';
import {companions,emptyGarden,spots,gardenChoices,gardenMilestones,type CompanionId} from './config';
export async function readGarden(){const backup=await collectBackup();return {...gardenProgress(backup.data,undefined,backup.data.settings[0]?.garden??emptyGarden()),trackers:[...new Map([...defaultTrackers,...backup.data.trackers].map(t=>[t.id,t])).values()]};}
export async function refreshGarden(){return db.transaction('rw',db.tables,async()=>{const progress=await readGarden();const prefs=await db.settings.get('preferences');if(JSON.stringify(prefs?.garden)!==JSON.stringify(progress.state))await db.updatePreferences({garden:progress.state});return progress;});}
export async function chooseCompanion(id:CompanionId){return db.transaction('rw',db.tables,async()=>{const progress=await refreshGarden(),animal=companions.find(c=>c.id===id)!;const state=progress.state;if(state.owned.includes(id))return;if(!state.readyThemes.includes(animal.theme)||state.owned.length>=spots.filter(n=>state.highDays>=n).length)throw Error('No available spot or topic requirements not met.');await db.updatePreferences({garden:{...state,owned:[...state.owned,id]}});});}
export async function toggleCompanion(id:CompanionId){return db.transaction('rw',db.settings,async()=>{const state=(await db.settings.get('preferences'))?.garden;if(!state?.owned.includes(id))return;await db.updatePreferences({garden:{...state,hidden:state.hidden.includes(id)?state.hidden.filter(x=>x!==id):[...state.hidden,id]}});});}

export async function reviewCompanions(){return db.transaction('rw',db.tables,async()=>{
 const progress=await refreshGarden();const state=progress.state;const {unseen}=gardenAvailability(state);
 if(unseen.length)await db.updatePreferences({garden:{...state,reviewedCompanions:[...new Set([...(state.reviewedCompanions??[]),...unseen])]}});
});}

export async function chooseGarden(id:string){return db.transaction('rw',db.settings,async()=>{const state=(await db.settings.get('preferences'))?.garden??emptyGarden();const milestone=gardenMilestones[state.selectedGardens.length-1];if(!milestone||state.highDays<milestone||!gardenChoices(state).some(g=>g.id===id))throw Error('Garden is not available.');await db.updatePreferences({garden:{...state,selectedGardens:[...state.selectedGardens,id],currentGarden:id}});});}

export function openKnowledge(id:CompanionId){return db.transaction('rw',db.settings,async()=>{
 const prefs=await db.settings.get('preferences'),state=prefs?.garden;
 if(!state?.owned.includes(id))return;
 const progress=offerKnowledge(knowledge[id],state.reading?.[id],toLocalDate(),prefs?.weekStart??0);
 if(progress&&JSON.stringify(progress)!==JSON.stringify(state.reading?.[id]))await db.updatePreferences({garden:{...state,reading:{...state.reading,[id]:progress}}});
 return progress;
});}

export function changeGardenWeekStart(weekStart:WeekStart){return db.transaction('rw',db.settings,async()=>{
 const prefs=await db.settings.get('preferences'),state=prefs?.garden,today=toLocalDate();
 if((prefs?.weekStart??0)===weekStart)return;
 const reading=state?.reading&&Object.fromEntries(Object.entries(state.reading).map(([id,p])=>[id,{...p,weekStart,nextUnlockDate:nextKnowledgeWeek(today>p.lastOfferedDate?today:p.lastOfferedDate,weekStart)}]));
 await db.updatePreferences({weekStart,...(state&&reading?{garden:{...state,reading}}:{})});
});}
