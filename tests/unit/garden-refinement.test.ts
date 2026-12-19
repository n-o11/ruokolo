import 'fake-indexeddb/auto';
import {it,expect,beforeEach,afterEach} from 'vitest';
import {companions,emptyGarden,themeDays,qualifyingTrackers,themeFor,type Theme} from '../../src/lib/garden/config';
import {gardenAvailability,companionStatus} from '../../src/lib/garden/availability';
import {companionCopy,helpParagraphs,settingsExplanation,remainingTopicText} from '../../src/lib/garden/editorial';
import {knowledge} from '../../src/lib/garden/knowledge';
import {db} from '../../src/lib/data/database';
import {reviewCompanions,chooseCompanion,refreshGarden} from '../../src/lib/garden/store';
import {collectBackup,restoreBackup} from '../../src/lib/data/backup';
import {forestFixture} from '../helpers/garden-fixture';

beforeEach(async()=>{await db.open();});afterEach(async()=>{await db.delete();});
for(const animal of companions)it('distinguishes all seven acceptance states for '+animal.id,()=>{
 const base=emptyGarden();const counts:Partial<Record<Theme,number>>={[animal.theme]:0};
 expect(companionStatus(base,counts,0,animal.id)).toMatchObject({count:0,complete:false,ready:false});
 counts[animal.theme]=5;expect(companionStatus({...base,highDays:5},counts,5,animal.id)).toMatchObject({remainingTopic:2,remainingDays:2});
 const other=companions.find(c=>c.id!==animal.id)!;const waiting={...base,highDays:7,owned:[other.id],readyThemes:[other.theme,animal.theme]};counts[animal.theme]=7;
 expect(companionStatus(waiting,counts,15,animal.id)).toMatchObject({complete:true,ready:false,remainingDays:3});
 const ready={...waiting,highDays:18};expect(companionStatus(ready,counts,18,animal.id).ready).toBe(true);
 const owned={...ready,owned:[other.id,animal.id]};expect(companionStatus(owned,counts,18,animal.id).owned).toBe(true);expect(gardenAvailability(owned).candidates.some(c=>c.id===animal.id)).toBe(false);
 const hidden={...owned,hidden:[animal.id]};expect(companionStatus(hidden,counts,18,animal.id).owned).toBe(true);
 const all={...base,highDays:70,readyThemes:companions.map(c=>c.theme),owned:companions.map(c=>c.id)};expect(gardenAvailability(all).free).toBe(0);expect(gardenAvailability(all).unseen).toEqual([]);
});
it('notifies only when a free choice and an eligible unclaimed companion coincide',()=>{
 const state={...emptyGarden(),highDays:6,readyThemes:['food' as Theme]};expect(gardenAvailability(state).unseen).toEqual([]);
 state.highDays=7;expect(gardenAvailability(state).unseen).toEqual(['1:pilzvogel']);state.reviewedCompanions=['1:pilzvogel'];expect(gardenAvailability(state).unseen).toEqual([]);
 state.readyThemes.push('wellbeing');expect(gardenAvailability(state).unseen).toEqual(['1:farnreh']);
 state.reviewedCompanions.push('1:farnreh');state.owned.push('pilzvogel');expect(gardenAvailability(state).unseen).toEqual([]);
 state.highDays=18;expect(gardenAvailability(state).unseen).toEqual(['2:farnreh']);
});
it('persists reviewed choices across reload semantics, claims and backup replacement without losing progress',async()=>{
 const fixture=forestFixture();const dates=[...new Set(fixture.data.dailyObservations.map(r=>r.date))].sort().slice(0,7);fixture.data.dailyObservations=fixture.data.dailyObservations.filter(r=>dates.includes(r.date));fixture.data.settings[0].garden=emptyGarden();await restoreBackup(fixture);
 let progress=await refreshGarden();expect(gardenAvailability(progress.state).unseen).toHaveLength(5);await reviewCompanions();progress=await refreshGarden();expect(gardenAvailability(progress.state).unseen).toEqual([]);
 await chooseCompanion('pilzvogel');const backup=await collectBackup();await restoreBackup(backup);expect((await collectBackup()).data).toEqual(backup.data);expect(gardenAvailability((await refreshGarden()).state).unseen).toEqual([]);
});
it('uses the same tracker configuration for progress, examples, saved custom names and transparent lists',()=>{
 const examples:Record<Theme,string[]>={routine:['digital:screen-free-morning','digital:screen-free-bedtime'],movement:['lifestyle:walking','lifestyle:workout'],wellbeing:['lifestyle:mood','lifestyle:energy-level','lifestyle:stress-level'],rest:['lifestyle:sleep-duration','lifestyle:sleep-quality'],food:['meals:eating-out','food:fruit','food:vegetables','food:identified-plants']};
 for(const [theme,ids]of Object.entries(examples))for(const id of ids)expect(qualifyingTrackers(theme as Theme).some(t=>t.id===id)).toBe(true);
 expect(themeFor({id:'custom-steps',groupId:'lifestyle',goal:{source:'lifestyle:walking'}})).toBe('movement');
 const custom={...qualifyingTrackers('rest')[0],id:'custom-rest',groupId:'sleep',name:'My rest',enabled:false};expect(qualifyingTrackers('rest',[custom])[0]).toEqual(custom);
});
it('ships approved introductions and the supplied bilingual knowledge articles',()=>{
 for(const animal of companions){for(const lang of ['en','de'] as const){expect(companionCopy[animal.id].unlock[lang]).toBeTruthy();expect(companionCopy[animal.id].introduction[lang]).toBeTruthy();expect(helpParagraphs(lang)).toHaveLength(6);expect(settingsExplanation[lang]).toBeTruthy();}expect(knowledge[animal.id]).toHaveLength(10);}
 expect(themeDays).toBe(7);expect(remainingTopicText('movement',1,'de')).toBe('Noch ein Tag mit Bewegungseinträgen.');expect(remainingTopicText('movement',2,'en')).toBe('2 more days with physical activity entries.');
 expect(companionCopy.kleehase.accusative.de).toBe('den Kleehasen');
});
