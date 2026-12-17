import type { BackupData } from './backup';
// v0.9.2 used three energy levels. Preserve their meaning on the five-level scale.
export function upgradeEnergy(data: Pick<BackupData, 'trackers' | 'dailyObservations' | 'logEntries' | 'patterns'>) {
  const tracker = data.trackers.find(t => t.id === 'lifestyle:energy-level');
  if (!tracker || tracker.labels) return;
  tracker.labels = ['Very low', 'Low', 'Moderate', 'High', 'Very high'];
  const map = (value: number) => value === 1 ? 2 : value === 2 ? 3 : value === 3 ? 4 : value;
  for (const row of [...data.dailyObservations, ...data.logEntries]) {
    if (row.trackerId === tracker.id && row.state === 'positive' && row.value?.kind === 'number' && row.value.unit === 'score' && (!row.value.measure || row.value.measure === 'rating')) row.value.amount = map(row.value.amount);
  }
  for (const pattern of data.patterns) for (const side of [pattern.first, pattern.outcome]) {
    if (side.trackerId !== tracker.id) continue;
    if (side.criterion.kind === 'levels') side.criterion.levels = side.criterion.levels.map(map);
    if (side.criterion.kind === 'threshold' && side.criterion.unit === 'score') side.criterion.value = map(side.criterion.value);
  }
}

export function upgradeStress(data: Pick<BackupData, 'trackers' | 'dailyObservations' | 'logEntries' | 'patterns'>) {
 const t=data.trackers.find(t=>t.id==='lifestyle:stress-level');if(!t||t.labels)return;
 t.labels=['Very low','Low','Moderate','High','Very high'];
 const map=(n:number)=>n===1?2:n===2?3:n===3?4:n;
 for(const row of [...data.dailyObservations,...data.logEntries])if(row.trackerId===t.id&&row.state==='positive'&&row.value?.kind==='number'&&row.value.unit==='score'&&(!row.value.measure||row.value.measure==='rating'))row.value.amount=map(row.value.amount);
 for(const p of data.patterns)for(const side of [p.first,p.outcome])if(side.trackerId===t.id){
  if(side.criterion.kind==='levels')side.criterion.levels=side.criterion.levels.map(map);
  if(side.criterion.kind==='threshold'&&side.criterion.unit==='score')side.criterion.value=map(side.criterion.value);
 }
}
