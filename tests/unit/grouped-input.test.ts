import {it,expect} from 'vitest';
import {ordinaryTrackers,groupedObservation,groupedInputs,groupedChildren,groupedParent} from '../../src/lib/domain/grouped-input';
import {unitSystem} from '../../src/lib/i18n';
import {historicalTrackers,trackerDay,indexHistory,summarizeTracker,summarizeGroup} from '../../src/lib/domain/analytics';
import {defaultTrackers} from '../../src/lib/domain/catalogue';
import {parseLocalDate} from '../../src/lib/domain/local-date';
import {measurementText} from '../../src/lib/domain/insight-presentation';
it('includes legacy and combined eating-out events in meal statistics without rewriting history',()=>{
 const date=parseLocalDate('2026-12-17');
 const events=[{id:'legacy',trackerId:'meals:takeaway-delivery',date,state:'positive' as const,meal:{ingredients:'unknown' as const}},{id:'current',trackerId:'meals:eating-out',date,state:'positive' as const,meal:{ingredients:'known' as const}}];
 const history=indexHistory([],events,[]), before=structuredClone(events);
 const summary=summarizeGroup(history,['meals:eating-out'],{start:date,end:date},date);
 expect(summary.eventCount).toBe(2);expect([...summary.origins.values()].reduce((a,b)=>a+b,0)).toBe(2);
 expect(summary.ingredients).toEqual({known:1,partial:0,unknown:1,missing:0});expect(events).toEqual(before);
});
it('keeps individual selections identifiable without separate daily rows',()=>{expect(groupedParent('social:phone')).toBe('lifestyle:social-interaction');expect(groupedChildren.has('work:night-shift')).toBe(true);expect(groupedInputs['weather:daily'][0].multiple).toBe(false);expect(groupedInputs['work:daily'][1].multiple).toBe(true);});
it('formats compatible analytic aggregates using preferred units without rewriting observations',()=>{const date=parseLocalDate('2026-12-17');const observation={trackerId:'lifestyle:water-intake',date,state:'positive' as const,value:{kind:'number' as const,measure:'quantity' as const,amount:295.735295625,unit:'ml'}};const history=indexHistory([observation],[],[]);unitSystem.set('us');try{const stats=summarizeTracker(history,defaultTrackers.find(t=>t.id===observation.trackerId)!,{start:date,end:date},date);expect(stats.values[0].unit).toBe('US fl oz');expect(stats.values[0].average).toBeCloseTo(10);expect(measurementText(1.609344,'km','quantity')).toBe('1 mi');expect(observation.value.unit).toBe('ml');}finally{unitSystem.set('metric');}});

it('presents a legacy selection as one parent without changing its stored unknown state',()=>{const child={...defaultTrackers.find(t=>t.id==='social:phone')!,enabled:true};const parent={...defaultTrackers.find(t=>t.id==='lifestyle:social-interaction')!,enabled:false};expect(ordinaryTrackers([child,parent])).toEqual([{...parent,enabled:true}]);expect(parent.enabled).toBe(false);const date=parseLocalDate('2026-12-17');const record={trackerId:child.id,date,state:'unknown' as const,note:'Keep'};expect(groupedObservation(parent.id,date,[record])?.state).toBe('unknown');expect(record).toMatchObject({state:'unknown',note:'Keep'});});

it('retains legacy grouped event history under its parent in ordinary histories',()=>{const date=parseLocalDate('2026-12-17');const event={id:'legacy',trackerId:'social:phone',date,state:'positive' as const,note:'Original'};const history=indexHistory([],[event],[]);const parent=defaultTrackers.find(t=>t.id==='lifestyle:social-interaction')!;expect(historicalTrackers([parent],history).map(t=>t.id)).toContain(parent.id);expect(trackerDay(history,parent,date,date).state).toBe('positive');expect(history.get(date)?.events[0]).toEqual(event);});
