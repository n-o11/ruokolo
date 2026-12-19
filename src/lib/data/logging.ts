import {selectionIds} from '../domain/grouped-input';
import type { LocalDate } from '../domain/local-date';
import { isPhysicalSymptom } from '../domain/acceptance-catalogue';
import type { LogEntry, Observation } from '../domain/trackers';
import { assessAbstinence, isFoodTracker } from '../domain/daily';
import { db } from './database';

export class AvoidanceConflict extends Error {}

async function checkAvoidance(date: LocalDate, trackerId: string) {
  const day = await db.readDay(date);
  for (const claim of day.observations) {
    if (claim.state !== 'positive' || !/^abstinence:(snack|added-sugar|alcohol|caffeine)-free$/.test(claim.trackerId)) continue;
    const assessment = assessAbstinence(claim.trackerId, day);
    if (assessment?.status === 'contradicted' && (trackerId === claim.trackerId || assessment.sources.includes(trackerId))) {
      throw new AvoidanceConflict('Conflicting journal entry. Clear the avoidance check or correct the consumption record first.');
    }
  }
}

export type Undo = () => Promise<boolean>;

// This answer is a personal judgement. It never writes to the intake measurement.
export function answerWater(date: LocalDate, answer: boolean): Promise<Undo> {
  return db.transaction('rw', db.days, async () => {
    const previous = (await db.days.get(date))?.waterEnough;
    const written = previous === answer ? undefined : answer;
    async function set(value: boolean | undefined) {
      const row = await db.days.get(date);
      if (value === undefined && !row?.note && row?.reviewed === undefined) await db.days.delete(date);
      else await db.updateDay(date, { waterEnough: value });
    }
    await set(written);
    return () => db.transaction('rw', db.days, async () => {
      if ((await db.days.get(date))?.waterEnough !== written) return false;
      await set(previous);
      return true;
    });
  });
}

// A quick answer may change a plain daily claim, never an event or detailed value.
export class ReviewEntry extends Error {}

export function answerPresence(trackerId: string, date: LocalDate, answer: 'positive' | 'negative') {
  return db.transaction('rw', db.dailyObservations, db.logEntries, db.days, async () => {
    const day = await db.readDay(date);
    const previous = day.observations.find(row => row.trackerId === trackerId);
    const clearing = previous?.state === answer;
    const assessment = assessAbstinence(trackerId, day);
    const children=new Set(selectionIds(trackerId));
    if(day.observations.some(r=>children.has(r.trackerId))||day.events.some(r=>children.has(r.trackerId)))throw new ReviewEntry('Review the existing details before changing this answer.');
    if ((previous?.state === 'positive' && previous.value) || (clearing && previous?.note) ||
        day.events.some(row => row.trackerId === trackerId || row.food?.categoryIds?.includes(trackerId)) ||
        (assessment?.status === 'contradicted')) {
      throw new ReviewEntry('Review the existing details before changing this answer.');
    }
    const undo = await changeObservation(trackerId, date, clearing ? undefined : { state: answer, note: previous?.note });
    return { undo, clearing };
  });
}

export function changeObservation(trackerId: string, date: LocalDate, value?: Observation): Promise<Undo> {
  return updateObservation(trackerId, date, () => value);
}

export function updateObservation(
  trackerId: string, date: LocalDate, change: (previous?: Observation) => Observation | undefined
): Promise<Undo> {
  return db.transaction('rw', db.dailyObservations, db.logEntries, db.days, async () => {
    const previous = await db.getDailyObservation(trackerId, date);
    await db.setDailyObservation(trackerId, date, change(previous));
    await checkAvoidance(date, trackerId);
    const written = await db.getDailyObservation(trackerId, date);
    return () => db.transaction('rw', db.dailyObservations, db.logEntries, db.days, async () => {
      const current = await db.getDailyObservation(trackerId, date);
      if (JSON.stringify(current) !== JSON.stringify(written)) return false;
      await db.setDailyObservation(trackerId, date, previous);
      await checkAvoidance(date, trackerId);
      return true;
    });
  });
}

export function changeEvent(id: string, value?: LogEntry): Promise<Undo> {
  return db.transaction('rw', db.dailyObservations, db.logEntries, db.days, async () => {
    const previous = await db.logEntries.get(id);
    if (value) await db.logEntries.put(value);
    else await db.logEntries.delete(id);
    if (value) await checkAvoidance(value.date, value.trackerId);
    const written = await db.logEntries.get(id);
    return () => db.transaction('rw', db.dailyObservations, db.logEntries, db.days, async () => {
      const current = await db.logEntries.get(id);
      if (JSON.stringify(current) !== JSON.stringify(written)) return false;
      if (previous) await db.logEntries.put(previous);
      else await db.logEntries.delete(id);
      if (previous) await checkAvoidance(previous.date, previous.trackerId);
      return true;
    });
  });
}

export function confirmRemainingFood(date: LocalDate): Promise<Undo | undefined> {
  return db.transaction('rw', db.trackers, db.dailyObservations, db.logEntries, db.days, async () => {
    const [trackers, day] = await Promise.all([db.trackers.toArray(), db.readDay(date)]);
    const recorded = new Set([
      ...day.observations.map(({ trackerId }) => trackerId),
      ...day.events.flatMap(({ trackerId, food }) => [trackerId, ...(food?.categoryIds ?? [])])
    ]);
    const targets = trackers.filter((tracker) => tracker.enabled && !tracker.archived &&
      tracker.kind === 'presence' && isFoodTracker(tracker) && !recorded.has(tracker.id));
    if (!targets.length) return undefined;
    const rows = targets.map(({ id }) => ({ trackerId: id, date, state: 'negative' as const }));
    await db.dailyObservations.bulkPut(rows);
    return () => db.transaction('rw', db.dailyObservations, async () => {
      const keys: [string, LocalDate][] = targets.map(({ id }) => [id, date]);
      const current = await db.dailyObservations.bulkGet(keys);
      if (current.some((record) => record?.state !== 'negative' || record.note)) return false;
      await db.dailyObservations.bulkDelete(keys);
      return true;
    });
  });
}

export async function confirmNoSymptoms(date: LocalDate): Promise<Undo | undefined> {
  return db.transaction('rw', db.trackers, db.dailyObservations, db.logEntries, async () => {
    const [trackers, observations, events] = await Promise.all([
      db.trackers.toArray(),
      db.dailyObservations.where('date').equals(date).toArray(),
      db.logEntries.where('date').equals(date).toArray()
    ]);
    const reported = new Set([...observations, ...events].filter((record) => record.state === 'positive')
      .map((record) => record.trackerId));
    const previous = new Map(observations.map((record) => [record.trackerId, record]));
    const targets = trackers.filter((tracker) => tracker.enabled && !tracker.archived &&
      tracker.kind === 'presence' && isPhysicalSymptom(tracker) &&
      !reported.has(tracker.id) && !previous.has(tracker.id) && !events.some(event => event.trackerId === tracker.id));
    if (!targets.length) return undefined;
    await db.dailyObservations.bulkPut(targets.map(({ id }) => ({
      trackerId: id, date, state: 'negative', note: previous.get(id)?.note
    })));
    return () => db.transaction('rw', db.dailyObservations, async () => {
      const current = await db.dailyObservations.bulkGet(targets.map(({ id }) => [id, date]));
      if (current.some((record, index) => record?.state !== 'negative' ||
        record.note !== previous.get(targets[index].id)?.note)) return false;
      for (const { id } of targets) await db.setDailyObservation(id, date, previous.get(id));
      return true;
    });
  });
}

// Capture the whole selected-date group so removal and Undo also cover legacy events.
export async function removeGroupedEntry(parent:string,date:LocalDate):Promise<Undo> {
 const {selectionIds}=await import('../domain/grouped-input');const ids=new Set([parent,...selectionIds(parent)]);
 return db.transaction('rw',db.dailyObservations,db.logEntries,async()=>{
 const daily=(await db.dailyObservations.where('date').equals(date).toArray()).filter(r=>ids.has(r.trackerId));
 const events=(await db.logEntries.where('date').equals(date).toArray()).filter(r=>ids.has(r.trackerId));
 await db.dailyObservations.bulkDelete(daily.map(r=>[r.trackerId,date]));await db.logEntries.bulkDelete(events.map(r=>r.id));
 return ()=>db.transaction('rw',db.dailyObservations,db.logEntries,async()=>{
 if((await db.dailyObservations.where('date').equals(date).toArray()).some(r=>ids.has(r.trackerId))||(await db.logEntries.where('date').equals(date).toArray()).some(r=>ids.has(r.trackerId)))return false;
 await db.dailyObservations.bulkPut(daily);await db.logEntries.bulkPut(events);return true;});
 });
}

// Rating toggles use the same guarded Undo transaction as other journal changes.
export function answerRating(trackerId:string,date:LocalDate,amount:number):Promise<Undo>{
 return updateObservation(trackerId,date,previous=>{
 const same=previous?.state==='positive'&&previous.value?.kind==='number'&&previous.value.unit==='score'&&previous.value.amount===amount;
 if(same)return previous.note?{state:'positive',note:previous.note,noteOnly:true}:undefined;
 return {state:'positive',value:{kind:'number',amount,unit:'score',measure:'rating'},note:previous?.note};
 });
}

export async function updateGroupedEntry(parent:string,date:LocalDate,write:()=>Promise<void>):Promise<Undo>{
 const ids=new Set([parent,...selectionIds(parent)]);
 return db.transaction('rw',db.trackers,db.dailyObservations,db.logEntries,async()=>{
 const capture=async()=>({daily:(await db.dailyObservations.where('date').equals(date).toArray()).filter(r=>ids.has(r.trackerId)),events:(await db.logEntries.where('date').equals(date).toArray()).filter(r=>ids.has(r.trackerId))});
 const previous=await capture();await write();const written=await capture();
 return ()=>db.transaction('rw',db.dailyObservations,db.logEntries,async()=>{if(JSON.stringify(await capture())!==JSON.stringify(written))return false;await db.dailyObservations.bulkDelete(written.daily.map(r=>[r.trackerId,date]));await db.logEntries.bulkDelete(written.events.map(r=>r.id));await db.dailyObservations.bulkPut(previous.daily);await db.logEntries.bulkPut(previous.events);return true;});
 });
}
