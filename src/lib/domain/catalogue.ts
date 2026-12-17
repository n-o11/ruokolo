import { acceptanceGroups, additions, categoryFor } from './acceptance-catalogue';
import type { TrackerDefinition, TrackerKind } from './trackers';

type CatalogueEntry = readonly [id: string, name: string, kind?: TrackerKind, unit?: string];

const catalogue: readonly {
  id: string;
  name: string;
  entries: readonly CatalogueEntry[];
}[] = [
  {
    id: 'food',
    name: 'Food & drinks',
    entries: [
      ['fruit','Fruit'],
      ['vegetables','Vegetables'],
      ['legumes','Legumes'],
      ['nuts-and-seeds','Nuts & seeds'],
      ['whole-grains','Whole grains'],
      ['fermented-foods','Fermented foods'],
      ['dairy','Dairy'],
      ['lactose','Lactose'], ['fruit-juice','Fruit juice'], ['smoothies','Smoothies'], ['energy-drinks','Energy drinks'],
      ['eggs','Eggs'],
      ['red-meat','Red meat'],
      ['processed-meat','Processed meat'],
      ['poultry','Poultry'],
      ['fish-and-seafood','Fish & seafood'],
      ['chips-and-salty-snacks','Chips & salty snacks'],
      ['sweets-and-candy','Sweets & candy'],
      ['sweet-baked-goods','Sweet baked goods'],
      ['fast-food','Fast food'],
      ['ultra-processed-food','Ultra-processed food'],
      ['sugary-drinks','Sugary drinks'],
      ['sugar-free-soft-drinks','Sugar-free soft drinks'],
      ['caffeinated-drinks','Caffeinated drinks'],
      ['alcohol','Alcohol'],
      ['grains','Grains'],
      ['herbs-and-spices','Herbs & spices']
    ]
  },
  {
    id: 'meals',
    name: 'Meal origin & ingredient knowledge',
    entries: [
      ['home-cooked-main-meals','Home-cooked meals'],
      ['restaurant-meals','Restaurant meals'],
      ['takeaway-delivery','Takeaway/delivery'],
      ['ready-made-meals','Ready-made meals'],
      ['street-food','Street food'],
      ['uncertain-ingredients','Uncertain ingredients']
    ]
  },
  {
    id: 'symptoms',
    name: 'Symptoms & wellbeing',
    entries: [
      ['muscle-tension','Muscle tension'],
      ['muscle-soreness','Muscle soreness'],
      ['runny-nose','Runny nose'],
      ['abdominal-discomfort','Abdominal discomfort'],
      ['headache','Headache'],
      ['cough','Cough'],
      ['allergy-symptoms','Allergy symptoms'],
      ['dental-discomfort','Dental discomfort'],
      ['eye-discomfort','Eye discomfort'],
      ['back-pain','Back pain'],
      ['sore-throat','Sore throat'],
      ['bloating','Bloating'],
      ['diarrhea','Diarrhea'],
      ['constipation','Constipation'],
      ['nausea','Nausea'],
      ['fatigue','Fatigue'],
      ['dizziness','Dizziness'],
      ['restless-legs','Restless legs'],
      ['feeling-cold','Feeling cold'],
      ['skin-irritation','Skin irritation'],
      ['fever','Fever'],
      ['joint-pain','Joint pain'],
      ['breakouts','Breakouts'], ['oily-skin','Oily skin'], ['dry-skin','Dry skin'],
      ['difficulty-concentrating','Difficulty concentrating'], ['brain-fog','Brain fog'],
      ['irritability','Irritability'], ['tired-eyes','Tired eyes'], ['daytime-sleepiness','Daytime sleepiness']
    ]
  },
  {
    id: 'medication',
    name: 'Medication & supplements',
    entries: [
      ['painkillers','Painkillers'],
      ['allergy-medication','Allergy medication'],
      ['digestive-medication','Digestive medication'],
      ['cold-and-flu-medication','Cold & flu medication'],
      ['antibiotics','Antibiotics'],
      ['sleep-medication','Sleep medication'],
      ['hormonal-medication','Hormonal medication'],
      ['regular-medication','Regular medication'],
      ['other-medication','Other medication'],
      ['vitamins','Vitamins'],
      ['minerals','Minerals'],
      ['other-supplements','Other supplements'],
      ['sports-supplements','Sports supplements']
    ]
  },
  {
    id: 'lifestyle',
    name: 'Activity & lifestyle',
    entries: [
      ['yoga','Yoga'],
      ['workout','Workout'],
      ['walking','Walking'],
      ['running','Running'], ['hiking','Hiking'], ['pilates','Pilates'],
      ['strength-training','Strength training'], ['cardio','Cardio'], ['stretching','Stretching'],
      ['dancing','Dancing'], ['team-sports','Team sports'],
      ['time-outdoors','Time outdoors','duration','min'],
      ['late-night-eating','Late-night eating'], ['social-interaction','Social interaction'],
      ['cycling','Cycling'],
      ['swimming','Swimming'],
      ['meditation','Meditation'],
      ['fasting','Fasting','duration','h'],
      ['water-intake','Water intake','quantity','L'],
      ['sleep-duration','Sleep duration','duration','h'],
      ['sleep-quality','Sleep quality','rating'],
      ['massage','Massage'],
      ['sauna','Sauna'],
      ['energy-level','Energy level','rating'],
      ['stress-level','Stress level','rating'],
      ['mood','Mood','rating']
    ]
  },
  {
    id: 'menstruation',
    name: 'Menstruation',
    entries: [
      ['period-bleeding','Period/bleeding']
    ]
  },
  {
    id: 'abstinence',
    name: 'Abstinence & dietary patterns',
    entries: [
      ['dairy-free','Dairy-free'],
      ['meat-free','Meat-free'],
      ['red-meat-free','Red meat-free'],
      ['vegetarian-day','Vegetarian day'],
      ['vegan-day','Vegan day'],
      ['caffeine-free','Caffeine-free'],
      ['added-sugar-free','Added sugar-free'],
      ['alcohol-free','Alcohol-free'],
      ['smoke-free','Smoke-free'],
      ['nicotine-free','Nicotine-free'],
      ['cannabis-free','Cannabis-free'],
      ['recreational-drug-free','Recreational drug-free'],
      ['soft-drink-free','Soft drink-free'],
      ['fast-food-free','Fast food-free'],
      ['snack-free','Snack-free']
    ]
  },
  {
    id: 'digital', name: 'Digital habits', entries: [
      ['screen-free-morning','Screen-free first 30 minutes after waking'],
      ['screen-free-bedtime','Screen-free last 30 minutes before bed'],
      ['recreational-screen-time','Recreational screen time','duration','h'],
      ['work-study-screen-time','Work & study screen time','duration','h'],
      ['social-media','Social media'], ['phone-in-bed','Phone in bed'],
      ['gaming','Gaming'], ['screen-free-evening','Screen-free evening']
    ]
  },
  {
    id: 'travel',
    name: 'Travel & Routine',
    entries: [
      ['travel-day','Travel day'],
      ['flight','Flight'],
      ['long-haul-flight','Long-haul flight'],
      ['location-change','Location change'],
      ['time-zone-change','Time zone change'],
      ['hotel-stay','Hotel stay'],
      ['routine-change','Change in daily routine']
    ]
  }
];



const originalTrackers: TrackerDefinition[] = catalogue.flatMap(({ id: groupId, entries }) =>
  entries.map(([id, name, kind = 'presence', unit], order) => ({
    id: `${groupId}:${id}`, name, groupId, kind, unit, order,
    enabled: false, pinned: false, archived: false,
    ...(['energy-level','stress-level'].includes(id) ? { labels: ['Very low', 'Low', 'Moderate', 'High', 'Very high'] } : {})
  }))
);

export const trackerGroups = acceptanceGroups;
export const defaultTrackers = [...originalTrackers.map(t => ({...t, groupId: categoryFor(t)})), ...additions];

for(const [id,name,groupId] of [['weather:daily','Weather & environment','weather'],['work:daily','Work & time off','work'],['social:outdoors','Time outdoors context','social'],['weather:mixed','Mixed weather','weather'],['meals:eating-out','Restaurant, takeaway & delivery','meals']]) defaultTrackers.push({id,name,groupId,kind:'presence',order:200,enabled:false,pinned:false,archived:false});

for(const tracker of defaultTrackers)tracker.groupId=categoryFor(tracker);
