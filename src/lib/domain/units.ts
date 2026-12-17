export const unitDefinitions: Record<string, [string, number, number?]> = {
 ml:['volume',1],l:['volume',1000],'us fl oz':['volume',29.5735295625],
 km:['distance',1000],mi:['distance',1609.344],m:['distance',1],cm:['distance',.01],in:['distance',.0254],
 g:['mass',1],kg:['mass',1000],mg:['mass',.001],oz:['mass',28.349523125],lb:['mass',453.59237],
 h:['duration',60],hr:['duration',60],hours:['duration',60],min:['duration',1],minutes:['duration',1],
 '°c':['temperature',1,0],'°f':['temperature',5/9,-32*5/9],steps:['steps',1],count:['count',1]
};
export function convertUnit(amount:number,from:string,to:string):number|undefined {
 if(!Number.isFinite(amount))return;
 const a=from.trim().toLowerCase(),b=to.trim().toLowerCase();if(a===b)return amount;
 const s=Object.hasOwn(unitDefinitions,a)?unitDefinitions[a]:undefined,t=Object.hasOwn(unitDefinitions,b)?unitDefinitions[b]:undefined;
 if(!s||!t||s[0]!==t[0])return;
 return (amount*s[1]+(s[2]??0)-(t[2]??0))/t[1];
}
export function preferredUnit(unit:string,system:'metric'|'us') {
 if(['cm','in'].includes(unit.toLowerCase()))return system==='us'?'in':'cm';
 const dimension=unitDefinitions[unit.toLowerCase()]?.[0];
 return ({volume:system==='us'?'US fl oz':'L',distance:system==='us'?'mi':'km',mass:system==='us'?'oz':'g',temperature:system==='us'?'°F':'°C'} as Record<string,string>)[dimension]??unit;
}
