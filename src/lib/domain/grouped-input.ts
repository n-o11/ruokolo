export const groupedInputs: Record<string,{label:string; multiple:boolean; ids:string[]}[]> = {
 'lifestyle:social-interaction':[
 {label:'Contact types',multiple:true,ids:['social:in-person','social:phone','social:video','social:text']},
 {label:'Contact contexts',multiple:true,ids:['social:voluntary','social:work-related','social:obligations']},
 {label:'Social needs',multiple:true,ids:['social:wanted-more-contact','social:wanted-time-alone']}],
 'weather:daily':[
 {label:'Predominant weather',multiple:false,ids:['weather:sunny','weather:partly-cloudy','weather:overcast','weather:rain','weather:snow','weather:fog','weather:mixed']},
 {label:'Additional conditions',multiple:true,ids:['weather:wind','weather:hot','weather:cold','weather:humid','weather:poor-air']}],
 'work:daily':[
 {label:'Day type',multiple:false,ids:['work:work-day','work:day-off','work:vacation','work:sick-day']},
 {label:'Shift types',multiple:true,ids:['work:early-shift','work:late-shift','work:night-shift']}],
 'lifestyle:time-outdoors':[{label:'Time outdoors',multiple:true,ids:['social:outdoors-voluntary','social:outdoors-obligation']}]
};
export const groupedChildren = new Set([...Object.values(groupedInputs).flatMap(groups=>groups.flatMap(g=>g.ids)),'social:outdoors','social:satisfaction','weather:liked-weather','meals:restaurant-meals','meals:takeaway-delivery']);
export const groupedParent = (id:string) => Object.keys(groupedInputs).find(parent=>groupedInputs[parent].some(g=>g.ids.includes(id))) ?? (id==='social:outdoors'?'lifestyle:time-outdoors':['meals:restaurant-meals','meals:takeaway-delivery'].includes(id)?'meals:eating-out':id==='social:satisfaction'?'lifestyle:social-interaction':id==='weather:liked-weather'?'weather:daily':undefined);

// Presentation only: keep the original definitions available for Patterns and backups.
export function withGroupedParents<T extends {id:string;enabled?:boolean;archived?:boolean}>(trackers:T[]) {return trackers.map(parent=>!parent.archived && trackers.some(child=>child.enabled&&!child.archived&&groupedParent(child.id)===parent.id)?{...parent,enabled:true}:parent);}
export function ordinaryTrackers<T extends {id:string;enabled?:boolean;archived?:boolean}>(trackers:T[]) { return withGroupedParents(trackers).filter(t=>!groupedChildren.has(t.id)); }
export function selectionIds(parent:string){return [...groupedChildren].filter(id=>groupedParent(id)===parent);}

export function groupedObservation(parent:string,date:import('./local-date').LocalDate,records:import('./trackers').DailyObservation[]):import('./trackers').DailyObservation|undefined {
 const actual=records.find(r=>r.trackerId===parent);if(actual)return actual;const children=records.filter(r=>groupedParent(r.trackerId)===parent);
 if(!children.length)return;return children.some(r=>r.state==='positive')?{trackerId:parent,date,state:'positive'}:{trackerId:parent,date,state:'unknown'};
}
