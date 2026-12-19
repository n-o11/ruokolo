import {stages,fullyGrownDay,nightViewDay} from './config';
type Language='en'|'de';
export function growthText(days:number,language:Language){
 if(days<stages[0])return language==='de'?'Dein Garten beginnt mit deinem ersten Tagebucheintrag.':'Your garden begins with your first journal entry.';
 const next=stages.find(n=>n>days);
 if(!next)return language==='de'?'Dein Waldgarten ist vollständig gewachsen.':'Your Forest Garden is fully grown.';
 const remaining=next-days;
 if(next===nightViewDay)return language==='de'
  ?`Dein Garten ist vollständig gewachsen. Noch ${remaining} ${remaining===1?'Tag':'Tage'} mit Einträgen, bis du ihn auch bei Nacht sehen kannst.`
  :`Your garden is fully grown. The night view becomes available after ${remaining} more ${remaining===1?'day':'days'} with journal entries.`;
 return language==='de'
  ?`Noch ${remaining} ${remaining===1?'Tag':'Tage'} mit Einträgen, bis dein Garten weiterwächst.`
  :`Your garden will grow again after ${remaining} more ${remaining===1?'day':'days'} with journal entries.`;
}
export function completionText(days:number,language:Language){
 const remaining=Math.max(0,fullyGrownDay-days);
 if(!remaining)return language==='de'?'Dein Garten ist vollständig gewachsen.':'Your garden is fully grown.';
 return language==='de'
  ?`Noch ${remaining} ${remaining===1?'Tag':'Tage'} mit Einträgen, bis dein Garten vollständig gewachsen ist.`
  :`${remaining} more ${remaining===1?'day':'days'} until your garden is fully grown.`;
}
