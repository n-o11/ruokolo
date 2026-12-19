import { bilingual } from '../i18n';
import type { History } from './analytics';
import type { DateRange } from './periods';
import type { LocalDate } from './local-date';
import {plantLogTrackerId} from './plant-log';
export {plantLogTrackerId,plantLogTracker} from './plant-log';


export const plantCategories = ["Vegetables","Fruits","Legumes","Grains","Nuts","Seeds","Herbs","Spices","Fungi","Other"] as const;
export type PlantCategory = typeof plantCategories[number];
export interface Plant { id: string; name: string; category: PlantCategory; aliases: string[] }
export interface PlantAlias { key: string; label: string; plantId: string }

const catalogue: Record<PlantCategory, readonly (readonly [string, string, ...string[]])[]> = {
  Vegetables: [
    ["cassava","Cassava","yuca","manioc"],
    ["taro","Taro"],
    ["bok-choy","Bok choy","pak choi"],
    ["jicama","Jicama"],
    ["yam","Yam"],
    ["daikon","Daikon"],
    ["cabbage","Cabbage"],
    ["brussels-sprout","Brussels sprout"],
    ["carrot","Carrot"],
    ["onion","Onion"],
    ["garlic","Garlic"],
    ["broccoli","Broccoli"],
    ["cauliflower","Cauliflower"],
    ["spinach","Spinach"],
    ["kale","Kale"],
    ["tomato","Tomato"],
    ["pepper","Sweet pepper","bell pepper","capsicum"],
    ["zucchini","Zucchini","courgette"],
    ["cucumber","Cucumber"],
    ["potato","Potato"],
    ["sweet-potato","Sweet potato"],
    ["beet","Beet","beetroot"],
    ["lettuce","Lettuce"],
    ["celery","Celery"],
    ["asparagus","Asparagus"],
    ["aubergine","Eggplant","aubergine"],
    ["leek","Leek"],
    ["radish","Radish"],
    ["parsnip","Parsnip"],
    ["fennel","Fennel"],
    ["okra","Okra"],
    ["artichoke","Artichoke"]
  ],
  Fruits: [
    ["passion-fruit","Passion fruit","passionfruit","maracuja","maracujá","maracuyá"],
    ["coconut","Coconut","coconut milk"],
    ["guava","Guava"],
    ["lychee","Lychee"],
    ["papaya","Papaya"],
    ["jackfruit","Jackfruit"],
    ["plantain","Plantain"],
    ["dragon-fruit","Dragon fruit","pitaya"],
    ["olive","Olive","extra virgin olive oil"],
    ["apple","Apple"],
    ["banana","Banana"],
    ["pear","Pear"],
    ["orange","Orange"],
    ["lemon","Lemon"],
    ["lime","Lime"],
    ["blueberry","Blueberry","blueberries"],
    ["raspberry","Raspberry","raspberries"],
    ["strawberry","Strawberry","strawberries"],
    ["grape","Grape","grapes"],
    ["peach","Peach"],
    ["plum","Plum"],
    ["cherry","Cherry","cherries"],
    ["mango","Mango"],
    ["pineapple","Pineapple"],
    ["kiwi","Kiwi","kiwifruit"],
    ["avocado","Avocado"],
    ["pomegranate","Pomegranate"],
    ["watermelon","Watermelon"],
    ["date","Date palm","dates"],
    ["fig","Fig"],
    ["apricot","Apricot"]
  ],
  Legumes: [
    ["pigeon-pea","Pigeon pea","toor dal"],
    ["lupin","Lupin"],
    ["cowpea","Cowpea","black eyed pea"],
    ["soy","Soy","soybean","soybeans","tofu","edamame","soy milk","soya milk","soya","tempeh"],
    ["chickpea","Chickpea","garbanzo bean","chickpeas","chickpea pasta"],
    ["lentil","Lentil","red lentils","green lentils","lentil pasta","lentils"],
    ["pea","Pea","garden peas","green peas"],
    ["common-bean","Common bean","black beans","kidney beans","pinto beans"],
    ["fava","Fava bean","broad beans"],
    ["peanut","Peanut","groundnut"],
    ["adzuki","Adzuki bean"],
    ["mung","Mung bean"]
  ],
  Grains: [
    ["teff","Teff"],
    ["fonio","Fonio"],
    ["oats","Oats","oat","oatmeal","rolled oats","porridge oats","oat milk"],
    ["wheat","Wheat","bulgur","spelt","couscous","pasta","semolina","durum","durum pasta","durum wheat","wheat pasta","wheat couscous","wheat semolina"],
    ["rice","Rice","brown rice","white rice","rice milk","rice pasta"],
    ["barley","Barley"],
    ["rye","Rye"],
    ["corn","Maize","corn","sweetcorn"],
    ["millet","Millet"],
    ["quinoa","Quinoa"],
    ["buckwheat","Buckwheat"],
    ["sorghum","Sorghum"]
  ],
  Nuts: [
    ["pine-nut","Pine nut"],
    ["almond","Almond","almond milk"],
    ["walnut","Walnut"],
    ["hazelnut","Hazelnut"],
    ["cashew","Cashew","cashew milk"],
    ["pistachio","Pistachio"],
    ["pecan","Pecan"],
    ["macadamia","Macadamia"],
    ["brazil-nut","Brazil nut"]
  ],
  Seeds: [
    ["sesame","Sesame","tahini"],
    ["sunflower","Sunflower seed"],
    ["chia","Chia"],
    ["flax","Flax","linseed","flaxseed"],
    ["pumpkin","Pumpkin","pumpkin seed","pepitas"],
    ["hemp","Hemp seed"],
    ["poppy","Poppy seed"]
  ],
  Herbs: [
    ["basil","Basil"],
    ["parsley","Parsley"],
    ["cilantro","Coriander","cilantro","coriander leaf","coriander seed"],
    ["mint","Mint"],
    ["rosemary","Rosemary"],
    ["thyme","Thyme"],
    ["oregano","Oregano"],
    ["dill","Dill"],
    ["chive","Chive"],
    ["bay","Bay laurel","bay leaf"]
  ],
  Spices: [
    ["cumin","Cumin"],
    ["turmeric","Turmeric"],
    ["ginger","Ginger"],
    ["cinnamon","Cinnamon"],
    ["black-pepper","Black pepper","peppercorn"],
    ["chilli","Chilli pepper","chili","cayenne","paprika"],
    ["clove","Clove"],
    ["cardamom","Cardamom"],
    ["nutmeg","Nutmeg"],
    ["mustard","Mustard seed"],
    ["saffron","Saffron"],
    ["vanilla","Vanilla"]
  ],
  Fungi: [
    ["button-mushroom","Button mushroom","white mushroom","champignon","cremini","crimini","baby bella","portobello","portabella"],
    ["shiitake","Shiitake mushroom","shiitake"],
    ["oyster-mushroom","Oyster mushroom"],
    ["enoki","Enoki mushroom","enoki"],
    ["porcini","Porcini mushroom","porcini","cep"],
    ["chanterelle","Chanterelle mushroom","chanterelle"]
  ],
  Other: [
    ["cocoa","Cocoa","cacao","cocoa powder","cacao powder","dark chocolate","70% dark chocolate"],
    ["coffee","Coffee","espresso","filter coffee"],
    ["tea","Tea","green tea","black tea","white tea","matcha","oolong"]
  ]
};

export const bundledPlants: Plant[] = plantCategories.flatMap((category) =>
  catalogue[category].map(([id, name, ...aliases]) => ({ id: 'plant:' + id, name, aliases, category }))
);

export function plantKey(text: string) {
  return text.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
}

// Search normalization must never change persisted plantAliases keys.
export function lookupKey(text: string) {
  return plantKey(text).normalize('NFD').replace(/\p{M}/gu, '').replace(/[-\s]+/g, ' ');
}

function plural(label: string) {
  if (/[^aeiou]y$/.test(label)) return label.slice(0, -1) + 'ies';
  if (/leaf$/.test(label)) return label.slice(0, -1) + 'ves';
  if (/(ch|sh|x|tomato|potato)$/.test(label)) return label + 'es';
  return label + 's';
}

export function searchPlants(plants: Plant[], mappings: PlantAlias[], query: string) {
  const germanTerms: Record<string, string[]> = {
    'plant:oats': ['Haferflocken', 'Hafermilch', 'Haferdrink'],
    'plant:soy': ['Sojabohnen', 'Sojamilch', 'Sojadrink'],
    'plant:almond': ['Mandelmilch', 'Mandeldrink'],
    'plant:rice': ['Reismilch', 'Reisdrink'],
    'plant:coconut': ['Kokosmilch'],
    'plant:cocoa': ['Kakaopulver'],
    'plant:tea': ['Grüner Tee', 'Schwarzer Tee', 'Weißer Tee']
  };
  const normalized = lookupKey(query);
  const chocolate = /^(?:(\d+(?:\.\d+)?)\s*% )?dark chocolate(?: (\d+(?:\.\d+)?)\s*%)?$/.exec(normalized);
  const percentage = Number(chocolate?.[1] ?? chocolate?.[2] ?? 70);
  const key = chocolate && percentage >= 70 && percentage <= 100
    ? 'dark chocolate' : normalized.replace(/^mushrooms$/, 'mushroom');
  if (!key) return [];
  const hits = plants.flatMap(plant => {
    const personal = mappings.filter(row => row.plantId === plant.id).map(row => row.label);
    const labels = [...personal, plant.name, bilingual(plant.name).slice(plant.name.length).trim(), ...plant.aliases,
      ...(Object.hasOwn(germanTerms, plant.id) ? germanTerms[plant.id] : [])].filter(Boolean);
    const matches = labels.map((label, index) => {
      const term = lookupKey(label);
      const exact = term === key || plural(term) === key || term === plural(key);
      const rank = exact ? index < personal.length ? 0 : label === plant.name ? 1 : 2
        : term.startsWith(key) ? 3 : term.includes(key) ? 4 : 5;
      return { plant, match: label, exact, rank };
    }).sort((a,b) => a.rank - b.rank);
    return matches[0].rank < 5 ? [matches[0]] : [];
  });
  return hits.sort((a,b) => a.rank - b.rank || a.plant.name.localeCompare(b.plant.name));
}

// Generic products need ingredient confirmation. No recipe is assumed.
const bases: Record<string, string[]> = {
  pasta: ['wheat','rice','chickpea','lentil','corn'],
  couscous: ['wheat','corn','rice','millet'],
  semolina: ['wheat','corn','rice'],
  'plant milk': ['oats','soy','almond','rice','coconut','cashew']
};

export function productChoices(text: string) {
  const german: Record<string, string> = { nudeln: 'pasta', griess: 'semolina', pflanzenmilch: 'plant milk', pflanzendrink: 'plant milk' };
  const key = lookupKey(text).replace(/ß/g, 'ss');
  const term = (Object.hasOwn(german, key) ? german[key] : key).replace(/^(plant based milk|milk alternative|milk blend)$/, 'plant milk');
  return Object.hasOwn(bases, term) ? bases[term].map(id => 'plant:' + id) : undefined;
}

export interface PlantSource { eventId: string; date: LocalDate; label: string; trackerId: string }

export function plantDiversity(history: History, plants: Plant[], range: DateRange, excluded: (date: LocalDate) => boolean = () => false) {
  const known = new Map(plants.map((plant) => [plant.id, plant]));
  const results = new Map<string, { plant: Plant; sources: PlantSource[] }>();
  for (const [date, day] of history) {
    if (date < range.start || date > range.end || excluded(date)) continue;
    for (const event of day.events) {
      if (event.state !== 'positive') continue;
      for (const id of new Set(event.plantIds ?? [])) {
        const plant = known.get(id);
        if (!plant) continue;
        const entry = results.get(id) ?? { plant, sources: [] };
        if (entry.sources.some(({ eventId }) => eventId === event.id)) continue;
        entry.sources.push({ eventId: event.id, date, label: event.food?.name || event.note || '', trackerId: event.trackerId });
        results.set(id, entry);
      }
    }
  }
  return [...results.values()].sort((a, b) => a.plant.name.localeCompare(b.plant.name));
}
