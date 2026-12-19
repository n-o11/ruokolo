import {acceptsPresence} from '../domain/tracker-input';
import type {BackupData} from '../domain/backup';
import {toLocalDate,parseLocalDate} from '../domain/local-date';
import {defaultTrackers} from '../domain/catalogue';
import {companions,emptyGarden,themeDays,themeFor,type GardenState,type Theme} from './config';
export function gardenProgress(data:Pick<BackupData,'trackers'|'dailyObservations'|'logEntries'|'days'|'challengeProgress'|'challenges'>,today=toLocalDate(),saved:GardenState=emptyGarden()){
 const days=new Set<string>(),themes:Record<Theme,Set<string>>={routine:new Set(),movement:new Set(),wellbeing:new Set(),rest:new Set(),food:new Set()};
 const trackers=new Map([...defaultTrackers,...data.trackers].map(t=>[t.id,t]));
 function add(date:string,theme?:Theme){if(date>today)return;try{parseLocalDate(date);}catch{return;}days.add(date);if(theme)themes[theme].add(date);}
 for(const row of [...data.dailyObservations,...data.logEntries]){
  const tracker=trackers.get(row.trackerId);
  const value=row.state==='positive'?row.value:undefined;
  const meaningfulValue=value?.kind==='number'?Number.isFinite(value.amount)&&Boolean(value.unit.trim()):value?.kind==='text'?Boolean(value.text.trim()):value?.kind==='items'?value.itemIds.some(id=>id.trim()):false;
  const genuine=row.state!=='positive'||Boolean(row.note?.trim())||('id' in row)||(tracker&&acceptsPresence(tracker))||meaningfulValue;
  if(genuine)add(row.date,tracker?themeFor(tracker):undefined);
 }
 for(const row of data.days)if(row.note?.trim()||row.waterEnough!==undefined)add(row.date);
 for(const row of data.challengeProgress){const challenge=data.challenges.find(c=>c.id===row.challengeId);const rules=challenge?.revisions.filter(r=>r.effective<=row.date).at(-1)?.rules;const source=rules?.source;const tracker=source&&'trackerId'in source?trackers.get(source.trackerId):undefined;add(row.date,tracker?themeFor(tracker):source?.kind==='plants'?'food':source?.kind==='manual'&&rules?.kind==='habit'?'routine':undefined);}
 const counts=Object.fromEntries(Object.entries(themes).map(([theme,days])=>[theme,days.size])) as Record<Theme,number>;
 const state={...saved,highDays:Math.max(saved.highDays,days.size),readyThemes:[...new Set([...saved.readyThemes,...companions.filter(c=>counts[c.theme]>=themeDays).map(c=>c.theme)])]};
 return {days:days.size,counts,state};
}
