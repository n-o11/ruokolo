import 'fake-indexeddb/auto';
import {it,expect,beforeEach,afterEach} from 'vitest';
import {companions,emptyGarden,themeFor,qualifyingTrackers,fullyGrownDay,nightViewDay,gardenMilestones,gardens,stageAt,backgroundAt,type Theme} from '../../src/lib/garden/config';
import {growthText,completionText} from '../../src/lib/garden/growth';
import {gardenProgress} from '../../src/lib/garden/progress';
import {db} from '../../src/lib/data/database';
import {collectBackup,restoreBackup} from '../../src/lib/data/backup';
import {chooseCompanion,refreshGarden} from '../../src/lib/garden/store';
import {acceptanceFixture} from '../helpers/garden-fixture';
import {parseLocalDate as date} from '../../src/lib/domain/local-date';
import type {TrackerDefinition} from '../../src/lib/domain/trackers';
beforeEach(async()=>{await db.open();});afterEach(async()=>{await db.delete();});
it('retains the internal tropical garden identity and exact growth thresholds',()=>{
 expect(gardens.find(g=>g.id==='tahiti')).toMatchObject({name:{en:'Tropical Garden',de:'Tropischer Garten'},ready:false,symbol:'palm'});
 expect([fullyGrownDay,nightViewDay,gardenMilestones[0]]).toEqual([46,58,91]);
 for(const [days,asset]of [[1,1],[4,2],[9,3],[16,4],[25,5],[36,6],[46,7],[57,7],[58,8]] as const){expect(backgroundAt(stageAt(days),20)).toBe(`garden-0${asset}.webp`);expect(backgroundAt(stageAt(days),12)).toBe(`garden-0${Math.min(asset,7)}.webp`);}
});
it('uses natural singular/plural growth and completion wording and distinguishes night access',()=>{
 expect(growthText(0,'en')).toBe('Your garden begins with your first journal entry.');expect(growthText(0,'de')).toBe('Dein Garten beginnt mit deinem ersten Tagebucheintrag.');
 expect(growthText(1,'en')).toBe('Your garden will grow again after 3 more days with journal entries.');expect(growthText(3,'en')).toContain('1 more day with');
 expect(growthText(1,'de')).toBe('Noch 3 Tage mit Einträgen, bis dein Garten weiterwächst.');expect(growthText(3,'de')).toContain('1 Tag mit');
 expect(completionText(1,'en')).toBe('45 more days until your garden is fully grown.');expect(completionText(45,'de')).toBe('Noch 1 Tag mit Einträgen, bis dein Garten vollständig gewachsen ist.');
 for(const days of [46,57]){expect(completionText(days,'en')).toBe('Your garden is fully grown.');expect(growthText(days,'en')).toContain('night view');expect(growthText(days,'de')).toContain('bei Nacht');}
 expect(growthText(57,'en')).toContain('1 more day');expect(growthText(57,'de')).toContain('1 Tag');expect(growthText(58,'en')).not.toContain('after');
});
for(const [group,theme] of Object.entries({food:'food',meals:'food',digital:'routine',lifestyle:'movement',sleep:'rest',mental:'wellbeing'}) as [string,Theme][])it(`counts custom ${group} entries for ${theme}, independently of names, language or enabled state`,async()=>{
 const fixture=acceptanceFixture(0),custom:TrackerDefinition={id:'synthetic-uuid-'+group,name:'Name says nothing about category',groupId:group,kind:'presence',order:0,pinned:false,enabled:false,archived:false};
 fixture.data.trackers.push(custom);for(let n=1;n<=7;n++)fixture.data.dailyObservations.push({trackerId:custom.id,date:date('2026-01-0'+n),state:n%3===0?'positive':n%3===1?'negative':'unknown'});
 expect(themeFor(custom)).toBe(theme);expect(qualifyingTrackers(theme,fixture.data.trackers)).toContainEqual(custom);const progress=gardenProgress(fixture.data,date('2026-12-19'));expect(progress.days).toBe(7);expect(progress.counts[theme]).toBe(7);
 await restoreBackup(fixture);const current=await refreshGarden();expect(current.state.readyThemes).toContain(theme);await chooseCompanion(companions.find(c=>c.theme===theme)!.id);expect((await db.settings.get('preferences'))?.garden?.owned).toHaveLength(1);
 const backup=await collectBackup();await restoreBackup(backup);expect((await collectBackup()).data).toEqual(backup.data);
});
it('never guesses custom eligibility from a tracker name or counts unrelated categories',()=>{
 for(const groupId of ['weather','symptoms','medication','social','connection','travel','substances','custom-category'])expect(themeFor({id:'custom-uuid',groupId})).toBeUndefined();
 expect(themeFor({id:'lifestyle:walking',groupId:'lifestyle'})).toBe('movement');expect(themeFor({id:'lifestyle:sleep-duration',groupId:'lifestyle'})).toBe('rest');
});
it('deduplicates custom topic days, excludes future/empty drafts and retains earned state after correction',()=>{
 const f=acceptanceFixture(0),custom:TrackerDefinition={id:'custom-number',name:'Custom',groupId:'lifestyle',kind:'count',order:0,pinned:false,enabled:true,archived:false};f.data.trackers.push(custom);
 f.data.dailyObservations=[{trackerId:custom.id,date:date('2026-01-01'),state:'unknown'},{trackerId:custom.id,date:date('2026-01-02'),state:'positive'},{trackerId:custom.id,date:date('2027-01-01'),state:'negative'}];f.data.logEntries=[{id:'separate-event',trackerId:custom.id,date:date('2026-01-01'),state:'positive',value:{kind:'number',amount:3,unit:'steps'}}];
 const saved={...emptyGarden(),highDays:46,readyThemes:['movement' as Theme],owned:['blattfuchs' as const]};const p=gardenProgress(f.data,date('2026-12-19'),saved);expect(p.counts.movement).toBe(1);expect(p.state).toMatchObject(saved);expect(p.days).toBe(1);
});
