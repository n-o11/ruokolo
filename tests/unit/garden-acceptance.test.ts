import 'fake-indexeddb/auto';
import {it,expect,beforeEach,afterEach,vi} from 'vitest';
import {mkdirSync,writeFileSync} from 'node:fs';
import packet from '../../src/lib/garden/forest-knowledge.json';
import {knowledge} from '../../src/lib/garden/knowledge';
import {offerKnowledge,type ReadingProgress} from '../../src/lib/garden/reading';
import {parseLocalDate as date,shiftLocalDate} from '../../src/lib/domain/local-date';
import {weekAt} from '../../src/lib/domain/periods';
import {companions} from '../../src/lib/garden/config';
import {openKnowledge,changeGardenWeekStart,chooseCompanion,refreshGarden} from '../../src/lib/garden/store';
import {db} from '../../src/lib/data/database';
import {restoreBackup,collectBackup,eraseJournal} from '../../src/lib/data/backup';
import {validateBackup} from '../../src/lib/domain/backup';
import {acceptanceFixture} from '../helpers/garden-fixture';
import {answerPresence,changeEvent} from '../../src/lib/data/logging';
import {gardenAvailability} from '../../src/lib/garden/availability';
const articles=knowledge.kleehase;
beforeEach(async()=>{await db.open();});
afterEach(async()=>{vi.useRealTimers();await db.delete();});
const clock=(value:string)=>{vi.useFakeTimers({toFake:['Date']});vi.setSystemTime(new Date(value+'T12:00:00'));};

it('preserves all 50 supplied bilingual articles, IDs, order, topics and source references',()=>{
 expect(packet.articles).toHaveLength(50);expect(new Set(packet.articles.map(a=>a.id)).size).toBe(50);
 for(const c of companions){expect(knowledge[c.id]).toHaveLength(10);for(const [i,a]of packet.articles.filter(a=>a.companion===c.id).entries()){
  expect(knowledge[c.id][i]).toEqual({id:a.id,title:{de:a.de.title,en:a.en.title},body:{de:a.de.body,en:a.en.body},references:a.sources.map(key=>{const s=packet.sources[key as keyof typeof packet.sources];return {name:s.title,url:s.url};})});
 }}
});
for(const start of [0,5,6] as const)for(const first of ['2026-12-31','2026-03-28'])it(`offers one article per configured calendar week (${start}, ${first})`,()=>{
 const today=date(first),p=offerKnowledge(articles,undefined,today,start)!;
 expect(p.currentId).toBe(articles[0].id);expect(p.windowStart).toBe(weekAt(today,0,start).start);
 expect(offerKnowledge(articles,p,today,start)).toBe(p);
 expect(offerKnowledge(articles,p,shiftLocalDate(p.nextUnlockDate,-1),start)).toBe(p);
 const second=offerKnowledge(articles,p,p.nextUnlockDate,start)!;
 expect(second.currentId).toBe(articles[1].id);expect(second.offeredIds).toEqual(articles.slice(0,2).map(a=>a.id));
 const afterAbsence=offerKnowledge(articles,second,shiftLocalDate(second.nextUnlockDate,35),start)!;
 expect(afterAbsence.currentId).toBe(articles[2].id);expect(afterAbsence.offeredIds).toHaveLength(3);
 expect(offerKnowledge(articles,afterAbsence,today,start)).toBe(afterAbsence);
});
it('stays on the tenth article without restarting and recognizes appended stable IDs',()=>{
 let p:ReadingProgress|undefined;
 for(let i=0;i<10;i++)p=offerKnowledge(articles,p,shiftLocalDate(date('2026-01-01'),7*i),0);
 expect(p!.offeredIds).toEqual(articles.map(a=>a.id));
 expect(offerKnowledge(articles,p,date('2026-12-01'),0)?.currentId).toBe(articles[9].id);
 const extra={...articles[0],id:'approved-addition'};const next=offerKnowledge([...articles,extra],p,date('2026-12-01'),0)!;
 expect(next.currentId).toBe(extra.id);expect(next.offeredIds).toHaveLength(11);
 expect(offerKnowledge([...articles,extra],next,date('2026-12-01'),0)).toBe(next);
});
it('handles old collected animals, parallel opens, language/hiding/disable, backup restore, repeated imports and reset',async()=>{
 clock('2026-12-19');await restoreBackup(acceptanceFixture(71));
 const before=(await collectBackup()).data;const [a,b]=await Promise.all([openKnowledge('kleehase'),openKnowledge('kleehase')]);expect(a).toEqual(b);expect(a?.offeredIds).toEqual([articles[0].id]);
 expect((await openKnowledge('blattfuchs'))?.currentId).toBe(knowledge.blattfuchs[0].id);
 const g=(await db.settings.get('preferences'))!.garden!;await db.updatePreferences({language:'en',gardenEnabled:false,garden:{...g,hidden:['kleehase']}});
 const backup=JSON.parse(JSON.stringify(await collectBackup()));expect(validateBackup(backup)).toBeTruthy();
 await restoreBackup(backup);await restoreBackup(backup);expect((await openKnowledge('kleehase'))?.offeredIds).toEqual([articles[0].id]);
 clock('2026-12-21');expect((await openKnowledge('kleehase'))?.currentId).toBe(articles[1].id);
 expect((await db.settings.get('preferences'))?.garden?.reading?.blattfuchs?.offeredIds).toEqual([knowledge.blattfuchs[0].id]);
 const after=(await collectBackup()).data;for(const name of ['dailyObservations','logEntries','days','challenges','patterns','trackers'] as const)expect(after[name]).toEqual(before[name]);
 await eraseJournal();expect((await db.settings.get('preferences'))?.garden?.reading).toBeUndefined();expect(await openKnowledge('kleehase')).toBeUndefined();
});
it('defers a changed week start until its next boundary without duplicate offers on the same date',async()=>{
 clock('2026-12-19');await restoreBackup(acceptanceFixture(71));await openKnowledge('kleehase');
 await changeGardenWeekStart(6);expect((await openKnowledge('kleehase'))?.offeredIds).toHaveLength(1);
 clock('2026-12-20');expect((await openKnowledge('kleehase'))?.currentId).toBe(articles[1].id);
 await changeGardenWeekStart(0);expect((await openKnowledge('kleehase'))?.offeredIds).toHaveLength(2);
 clock('2026-12-21');expect((await openKnowledge('kleehase'))?.currentId).toBe(articles[2].id);
 clock('2026-12-01');expect((await openKnowledge('kleehase'))?.offeredIds).toHaveLength(3);
});
it('rejects malformed or duplicate knowledge progress without changing the existing journal',async()=>{
 clock('2026-12-19');await restoreBackup(acceptanceFixture(71));await openKnowledge('kleehase');const b=await collectBackup();
 b.data.settings[0].garden!.reading!.kleehase!.offeredIds.push(articles[0].id);
 await expect(restoreBackup(b)).rejects.toThrow();expect((await openKnowledge('kleehase'))?.offeredIds).toHaveLength(1);
});
for(const n of [1,7,17,18,71,91] as const)it(`exports a separate validated synthetic day-${n} acceptance backup`,async()=>{
 const fixture=acceptanceFixture(n);expect(validateBackup(fixture)).toBeTruthy();await restoreBackup(fixture);const p=await refreshGarden();expect(p.days).toBe(n);
 const a=gardenAvailability(p.state);if(n===1)expect(p.state.owned).toHaveLength(0);if(n===7){expect(a.free).toBe(1);expect(p.counts.routine).toBe(7);expect(p.counts.movement).toBe(3);}if(n===17){expect(a.free).toBe(0);expect(p.state.readyThemes).toHaveLength(5);}if(n===18){expect(a.free).toBe(1);await chooseCompanion('blattfuchs');}if(n>=71)expect(p.state.owned).toHaveLength(5);
 mkdirSync('test-results/final-acceptance/fixtures',{recursive:true});writeFileSync(`test-results/final-acceptance/fixtures/SYNTHETIC-forest-day-${String(n).padStart(3,'0')}.json`,JSON.stringify(fixture,null,2));
});
it('keeps negative-challenge confirmations reversible and protects independent consumption details',async()=>{
 const d=date('2026-12-19');const first=await answerPresence('food:processed-meat',d,'negative');expect((await db.getDailyObservation('food:processed-meat',d))?.state).toBe('negative');expect(await first.undo()).toBe(true);
 await changeEvent('meal',{id:'meal',trackerId:'meals:eating-out',date:d,state:'positive',food:{categoryIds:['food:processed-meat']}});
 await expect(answerPresence('food:processed-meat',d,'negative')).rejects.toThrow('Review');expect(await db.logEntries.get('meal')).toBeTruthy();
 await changeEvent('meal');await changeEvent('unknown-meal',{id:'unknown-meal',trackerId:'meals:eating-out',date:d,state:'positive',meal:{ingredients:'unknown'}});
 await answerPresence('abstinence:snack-free',d,'positive');expect((await db.getDailyObservation('abstinence:snack-free',d))?.state).toBe('positive');expect(await db.logEntries.get('unknown-meal')).toBeTruthy();
});
