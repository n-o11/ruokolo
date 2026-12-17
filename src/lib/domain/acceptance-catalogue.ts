import { categories } from './categories';
import type { TrackerDefinition } from './trackers';
const mentalSymptoms = new Set(['symptoms:irritability', 'symptoms:difficulty-concentrating', 'symptoms:brain-fog']);
export function isPhysicalSymptom(tracker: TrackerDefinition) {
 return categoryFor(tracker) === 'symptoms' || (tracker.id.startsWith('symptoms:') && !mentalSymptoms.has(tracker.id));
}
export const legacyCatalogueIds = new Set(['food:fruit-juice','food:smoothies','symptoms:daytime-sleepiness']);
export const acceptanceGroups = categories;
export function categoryFor(tracker: TrackerDefinition): string {
 const id=tracker.id;
 if(id==='travel:routine-change'&&['travel','social'].includes(tracker.groupId))return 'social';
 if(tracker.groupId==='work')return 'social';
 if(tracker.groupId!==id.split(':')[0])return tracker.groupId;
 if(!acceptanceGroups.some(g=>g.id===tracker.groupId))return tracker.groupId;
 if (['lifestyle:energy-level','lifestyle:mood','lifestyle:stress-level','symptoms:irritability','symptoms:difficulty-concentrating','symptoms:brain-fog'].includes(id)) return 'mental';
 if (['lifestyle:sleep-duration','lifestyle:sleep-quality','lifestyle:meditation','lifestyle:massage','lifestyle:sauna'].includes(id)) return 'sleep';
 if(id==='lifestyle:water-intake') return 'food';
 if(['abstinence:vegan-day','abstinence:vegetarian-day','lifestyle:fasting','lifestyle:late-night-eating'].includes(id)) return 'meals';
 if(['lifestyle:time-outdoors','lifestyle:social-interaction'].includes(id)) return 'social';
 if(id==='food:alcohol') return 'substances';
 return tracker.groupId;
}
export const additions: TrackerDefinition[] = [
  {
    "id": "symptoms:visual-disturbances",
    "name": "Visual disturbances",
    "kind": "presence",
    "groupId": "symptoms",
    "order": 100,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "mental:low-mood",
    "name": "Low mood",
    "kind": "presence",
    "groupId": "mental",
    "order": 100,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "mental:anxiety",
    "name": "Anxiety",
    "kind": "presence",
    "groupId": "mental",
    "order": 101,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "mental:panic-attacks",
    "name": "Panic attacks",
    "kind": "presence",
    "groupId": "mental",
    "order": 102,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "mental:restlessness",
    "name": "Restlessness",
    "kind": "presence",
    "groupId": "mental",
    "order": 103,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "mental:lack-of-motivation",
    "name": "Lack of motivation",
    "kind": "presence",
    "groupId": "mental",
    "order": 104,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "mental:loss-of-interest",
    "name": "Loss of interest or pleasure",
    "kind": "presence",
    "groupId": "mental",
    "order": 105,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "mental:emotional-exhaustion",
    "name": "Emotional exhaustion",
    "kind": "presence",
    "groupId": "mental",
    "order": 106,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "mental:overwhelmed",
    "name": "Feeling overwhelmed",
    "kind": "presence",
    "groupId": "mental",
    "order": 107,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "mental:rumination",
    "name": "Rumination",
    "kind": "presence",
    "groupId": "mental",
    "order": 108,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "mental:intrusive-thoughts",
    "name": "Intrusive thoughts",
    "kind": "presence",
    "groupId": "mental",
    "order": 109,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "mental:loneliness",
    "name": "Loneliness",
    "kind": "presence",
    "groupId": "mental",
    "order": 110,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "mental:connected",
    "name": "Feeling connected",
    "kind": "presence",
    "groupId": "mental",
    "order": 111,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "mental:contentment",
    "name": "Contentment",
    "kind": "presence",
    "groupId": "mental",
    "order": 112,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "mental:relaxation",
    "name": "Relaxation",
    "kind": "presence",
    "groupId": "mental",
    "order": 113,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "connection:hugs",
    "name": "Hugs",
    "kind": "presence",
    "groupId": "connection",
    "order": 100,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "connection:cuddling",
    "name": "Cuddling",
    "kind": "presence",
    "groupId": "connection",
    "order": 101,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "connection:affectionate-touch",
    "name": "Affectionate physical touch",
    "kind": "presence",
    "groupId": "connection",
    "order": 102,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "connection:sexual-activity",
    "name": "Sexual activity",
    "kind": "presence",
    "groupId": "connection",
    "order": 103,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "connection:orgasm",
    "name": "Orgasm",
    "kind": "presence",
    "groupId": "connection",
    "order": 104,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "connection:missed-physical-closeness",
    "name": "Missed physical closeness",
    "kind": "presence",
    "groupId": "connection",
    "order": 105,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "connection:missed-emotional-closeness",
    "name": "Missed emotional closeness",
    "kind": "presence",
    "groupId": "connection",
    "order": 106,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "connection:missed-sexual-intimacy",
    "name": "Missed sexual intimacy",
    "kind": "presence",
    "groupId": "connection",
    "order": 107,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "food:juice-and-smoothies",
    "name": "Fruit juice & smoothies",
    "kind": "presence",
    "groupId": "food",
    "order": 100,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "food:sour-candy",
    "name": "Sour candy",
    "kind": "presence",
    "groupId": "food",
    "order": 101,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "food:liquorice",
    "name": "Liquorice",
    "kind": "presence",
    "groupId": "food",
    "order": 102,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "food:sweeteners",
    "name": "Sugar substitutes / sweeteners",
    "kind": "presence",
    "groupId": "food",
    "order": 103,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "food:savoury-baked-goods",
    "name": "Savoury baked goods",
    "kind": "presence",
    "groupId": "food",
    "order": 104,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "meals:between-meal-eating",
    "name": "Between-meal eating",
    "kind": "presence",
    "groupId": "meals",
    "order": 100,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "meals:juice-cleanse",
    "name": "Juice cleanse",
    "kind": "presence",
    "groupId": "meals",
    "order": 101,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "sleep:difficulty-falling-asleep",
    "name": "Difficulty falling asleep",
    "kind": "presence",
    "groupId": "sleep",
    "order": 100,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "sleep:nighttime-awakenings",
    "name": "Nighttime awakenings",
    "kind": "presence",
    "groupId": "sleep",
    "order": 101,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "sleep:nap",
    "name": "Nap",
    "kind": "presence",
    "groupId": "sleep",
    "order": 102,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "sleep:nighttime-urination",
    "name": "Waking to use the bathroom",
    "kind": "presence",
    "groupId": "sleep",
    "order": 103,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "medication:antidepressants",
    "name": "Antidepressants",
    "kind": "presence",
    "groupId": "medication",
    "order": 100,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "medication:antidiarrheals",
    "name": "Antidiarrheal medication",
    "kind": "presence",
    "groupId": "medication",
    "order": 101,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "medication:protein-powder",
    "name": "Protein powder",
    "kind": "presence",
    "groupId": "medication",
    "order": 102,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "substances:smoking",
    "name": "Smoking",
    "kind": "presence",
    "groupId": "substances",
    "order": 100,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "substances:vaping",
    "name": "Vaping",
    "kind": "presence",
    "groupId": "substances",
    "order": 101,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "substances:other-nicotine",
    "name": "Other nicotine products",
    "kind": "presence",
    "groupId": "substances",
    "order": 102,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "substances:cannabis",
    "name": "Cannabis",
    "kind": "presence",
    "groupId": "substances",
    "order": 103,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "substances:stimulants",
    "name": "Stimulants",
    "kind": "presence",
    "groupId": "substances",
    "order": 104,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "substances:psychedelics",
    "name": "Hallucinogens / psychedelics",
    "kind": "presence",
    "groupId": "substances",
    "order": 105,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "substances:psilocybin",
    "name": "Psilocybin mushrooms",
    "kind": "presence",
    "groupId": "substances",
    "order": 106,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "substances:opioids",
    "name": "Opiates / opioids",
    "kind": "presence",
    "groupId": "substances",
    "order": 107,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "substances:sedating-substances",
    "name": "Sedating substances",
    "kind": "presence",
    "groupId": "substances",
    "order": 108,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "substances:dissociatives",
    "name": "Dissociatives",
    "kind": "presence",
    "groupId": "substances",
    "order": 109,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "substances:other-drugs",
    "name": "Other recreational drugs",
    "kind": "presence",
    "groupId": "substances",
    "order": 110,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "social:outdoors-voluntary",
    "name": "Uncommitted time outdoors",
    "kind": "presence",
    "groupId": "social",
    "order": 100,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "social:outdoors-obligation",
    "name": "Time outdoors for obligations",
    "kind": "presence",
    "groupId": "social",
    "order": 101,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "social:in-person",
    "name": "In-person contact",
    "kind": "presence",
    "groupId": "social",
    "order": 102,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "social:phone",
    "name": "Phone contact",
    "kind": "presence",
    "groupId": "social",
    "order": 103,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "social:video",
    "name": "Video call",
    "kind": "presence",
    "groupId": "social",
    "order": 104,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "social:text",
    "name": "Text / chat contact",
    "kind": "presence",
    "groupId": "social",
    "order": 105,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "social:voluntary",
    "name": "Voluntary social contact",
    "kind": "presence",
    "groupId": "social",
    "order": 106,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "social:work-related",
    "name": "Work-related social contact",
    "kind": "presence",
    "groupId": "social",
    "order": 107,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "social:obligations",
    "name": "Social contact for other obligations",
    "kind": "presence",
    "groupId": "social",
    "order": 108,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "social:wanted-more-contact",
    "name": "Wanted more social contact",
    "kind": "presence",
    "groupId": "social",
    "order": 109,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "social:wanted-time-alone",
    "name": "Wanted more time alone",
    "kind": "presence",
    "groupId": "social",
    "order": 110,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "social:satisfaction",
    "name": "Social contact satisfaction",
    "kind": "rating",
    "groupId": "social",
    "order": 111,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "travel:night-away",
    "name": "Night away from home",
    "kind": "presence",
    "groupId": "travel",
    "order": 100,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "travel:unfamiliar-environment",
    "name": "Unfamiliar environment",
    "kind": "presence",
    "groupId": "travel",
    "order": 101,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "work:work-day",
    "name": "Work day",
    "kind": "presence",
    "groupId": "work",
    "order": 100,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "work:day-off",
    "name": "Day off",
    "kind": "presence",
    "groupId": "work",
    "order": 101,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "work:vacation",
    "name": "Vacation day",
    "kind": "presence",
    "groupId": "work",
    "order": 102,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "work:sick-day",
    "name": "Sick day",
    "kind": "presence",
    "groupId": "work",
    "order": 103,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "work:early-shift",
    "name": "Early shift",
    "kind": "presence",
    "groupId": "work",
    "order": 104,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "work:late-shift",
    "name": "Late shift",
    "kind": "presence",
    "groupId": "work",
    "order": 105,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "work:night-shift",
    "name": "Night shift",
    "kind": "presence",
    "groupId": "work",
    "order": 106,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "weather:sunny",
    "name": "Sunny / clear",
    "kind": "presence",
    "groupId": "weather",
    "order": 100,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "weather:partly-cloudy",
    "name": "Partly cloudy",
    "kind": "presence",
    "groupId": "weather",
    "order": 101,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "weather:overcast",
    "name": "Overcast / grey",
    "kind": "presence",
    "groupId": "weather",
    "order": 102,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "weather:rain",
    "name": "Rain",
    "kind": "presence",
    "groupId": "weather",
    "order": 103,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "weather:snow",
    "name": "Snow",
    "kind": "presence",
    "groupId": "weather",
    "order": 104,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "weather:fog",
    "name": "Fog",
    "kind": "presence",
    "groupId": "weather",
    "order": 105,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "weather:wind",
    "name": "Wind",
    "kind": "presence",
    "groupId": "weather",
    "order": 106,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "weather:hot",
    "name": "Hot",
    "kind": "presence",
    "groupId": "weather",
    "order": 107,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "weather:cold",
    "name": "Cold",
    "kind": "presence",
    "groupId": "weather",
    "order": 108,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "weather:humid",
    "name": "Humid",
    "kind": "presence",
    "groupId": "weather",
    "order": 109,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "weather:poor-air",
    "name": "Smog / poor air quality",
    "kind": "presence",
    "groupId": "weather",
    "order": 110,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "weather:liked-weather",
    "name": "Did you like today's weather?",
    "kind": "presence",
    "groupId": "weather",
    "order": 111,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "abstinence:lactose-free",
    "name": "Lactose-free",
    "kind": "presence",
    "groupId": "abstinence",
    "order": 100,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "abstinence:no-between-meal-eating",
    "name": "No between-meal eating",
    "kind": "presence",
    "groupId": "abstinence",
    "order": 101,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "abstinence:no-salty-snacks",
    "name": "No salty snacks",
    "kind": "presence",
    "groupId": "abstinence",
    "order": 102,
    "enabled": false,
    "pinned": false,
    "archived": false
  },
  {
    "id": "abstinence:no-sweets",
    "name": "No sweets",
    "kind": "presence",
    "groupId": "abstinence",
    "order": 103,
    "enabled": false,
    "pinned": false,
    "archived": false
  }
];

additions.push({id:'food:caffeine',name:'Caffeine',groupId:'food',kind:'presence',order:199,enabled:false,pinned:false,archived:false});
legacyCatalogueIds.add('food:caffeinated-drinks');

legacyCatalogueIds.add('mental:low-mood');legacyCatalogueIds.add('meals:restaurant-meals');legacyCatalogueIds.add('meals:takeaway-delivery');

legacyCatalogueIds.add('medication:regular-medication');
