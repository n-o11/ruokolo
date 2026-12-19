import {companions,spots,themeDays,type GardenState,type CompanionId,type Theme} from './config';

export function gardenAvailability(state:GardenState){
 const earned=spots.filter(day=>state.highDays>=day).length;
 const free=Math.max(0,earned-state.owned.length);
 const candidates=companions.filter(c=>c.gardenId===state.currentGarden&&!state.owned.includes(c.id)&&state.readyThemes.includes(c.theme));
 const keys=free?candidates.map(c=>earned+':'+c.id):[];
 return {free,candidates,keys,unseen:keys.filter(key=>!state.reviewedCompanions?.includes(key))};
}
export function companionStatus(state:GardenState,counts:Partial<Record<Theme,number>>,days:number,id:CompanionId){
 const animal=companions.find(c=>c.id===id)!;
 const count=counts[animal.theme]??0;
 const complete=state.readyThemes.includes(animal.theme);
 const owned=state.owned.includes(id);
 const free=gardenAvailability(state).free;
 return {count,complete,owned,ready:!owned&&complete&&free>0,remainingTopic:Math.max(0,themeDays-count),remainingDays:Math.max(0,(spots.find(n=>n>state.highDays)??spots.at(-1)!)-days)};
}
