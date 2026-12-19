import {defaultTrackers} from '../domain/catalogue';
import type {TrackerDefinition} from '../domain/trackers';
import {plantLogTracker} from '../domain/plant-log';
export const stages=[1,4,9,16,25,36,46,58] as const;
export const fullyGrownDay=stages[6],nightViewDay=stages[7];
export const spots=[7,18,32,49,70] as const;
export const gardenMilestones=[91,181,271,361,451,541,631,721,811] as const;
export const themeDays=7,dayHour=7,nightHour=19;
export type Theme='routine'|'movement'|'wellbeing'|'rest'|'food';
export const companions=[
 {gardenId:'forest',id:'kleehase',name:{de:'Kleehase',en:'Clover Rabbit'},topic:{de:'Routinen',en:'Routines'},theme:'routine'},
 {gardenId:'forest',id:'blattfuchs',name:{de:'Blattfuchs',en:'Leaf Fox'},topic:{de:'Bewegung',en:'Movement'},theme:'movement'},
 {gardenId:'forest',id:'farnreh',name:{de:'Farnreh',en:'Fern Deer'},topic:{de:'Psychisches Wohlbefinden',en:'Mental wellbeing'},theme:'wellbeing'},
 {gardenId:'forest',id:'mooskatze',name:{de:'Mooskatze',en:'Moss Cat'},topic:{de:'Schlaf und Erholung',en:'Sleep and rest'},theme:'rest'},
 {gardenId:'forest',id:'pilzvogel',name:{de:'Pilzvogel',en:'Mushroom Bird'},topic:{de:'Ernährung und Pflanzenvielfalt',en:'Food and plant variety'},theme:'food'}
] as const;
export type CompanionId=typeof companions[number]['id'];
export interface GardenDefinition {id:string;name:{de:string;en:string};ready:boolean;asset?:string;symbol:string;}
export const gardens:GardenDefinition[]=[
 {id:'forest',name:{de:'Waldgarten',en:'Forest Garden'},ready:true,asset:'garden-07.webp',symbol:'forest'},
 {id:'tahiti',name:{de:'Tropischer Garten',en:'Tropical Garden'},ready:false,symbol:'palm'},
 {id:'japan',name:{de:'Japanischer Garten',en:'Japanese Garden'},ready:false,symbol:'flower'},
 {id:'alps',name:{de:'Alpengarten',en:'Alpine Garden'},ready:false,symbol:'mountain'},
 {id:'desert',name:{de:'Wüstengarten',en:'Desert Garden'},ready:false,symbol:'desert'},
 {id:'mediterranean',name:{de:'Mediterraner Garten',en:'Mediterranean Garden'},ready:false,symbol:'branch'},
 {id:'moorish',name:{de:'Maurischer Garten',en:'Moorish Garden'},ready:false,symbol:'arch'},
 {id:'nordic',name:{de:'Nordischer Garten',en:'Nordic Garden'},ready:false,symbol:'pine'},
 {id:'cottage',name:{de:'Bauerngarten',en:'Cottage Garden'},ready:false,symbol:'house'},
 {id:'rainforest',name:{de:'Regenwaldgarten',en:'Rainforest Garden'},ready:false,symbol:'waterfall'}
];
const movement=new Set(['walking','running','cycling','swimming','hiking','yoga','pilates','strength-training','cardio','stretching','dancing','team-sports','workout'].map(id=>'lifestyle:'+id));
const catalogueIds=new Set(defaultTrackers.map(t=>t.id));
const customThemes:Record<string,Theme>={food:'food',meals:'food',digital:'routine',lifestyle:'movement',sleep:'rest',mental:'wellbeing'};
export function themeFor(tracker:{id:string;groupId:string;goal?:{source:string};sourceId?:string}):Theme|undefined {
 const id=tracker.goal?.source ?? tracker.sourceId ?? tracker.id;
 if(id.startsWith('food:')||id.startsWith('meals:'))return 'food';
 if(id.startsWith('digital:'))return 'routine';
 if(['lifestyle:sleep-duration','lifestyle:sleep-quality','lifestyle:meditation','mental:relaxation'].includes(id)||tracker.groupId==='sleep')return 'rest';
 if(movement.has(id))return 'movement';
 if(['lifestyle:mood','lifestyle:stress-level','lifestyle:energy-level'].includes(id)||tracker.groupId==='mental')return 'wellbeing';
 // Custom trackers use the category assigned in Settings, never their names.
 // Keep established catalogue/source mappings above unchanged.
 if(!catalogueIds.has(tracker.id)&&Object.hasOwn(customThemes,tracker.groupId))return customThemes[tracker.groupId];
}
export function qualifyingTrackers(theme:Theme,trackers:TrackerDefinition[]=defaultTrackers){return [...new Map([plantLogTracker,...trackers].map(t=>[t.id,t])).values()].filter(t=>themeFor(t)===theme);}
export interface GardenState {version:1;highDays:number;readyThemes:Theme[];owned:CompanionId[];hidden:CompanionId[];selectedGardens:string[];currentGarden:string;reviewedCompanions?:string[];reading?:Partial<Record<CompanionId,import('./reading').ReadingProgress>>;}
export const emptyGarden=():GardenState=>({version:1,highDays:0,readyThemes:[],owned:[],hidden:[],selectedGardens:['forest'],currentGarden:'forest'});
export function stageAt(days:number){return stages.filter(n=>days>=n).length;}
export function backgroundAt(stage:number,hour:number){return 'garden-0'+(stage===8?(hour>=nightHour||hour<dayHour?8:7):Math.max(1,stage))+'.webp';}
export function gardenChoices(state:GardenState){return gardens.filter(g=>g.ready&&g.asset&&!state.selectedGardens.includes(g.id)).slice(0,2);}
