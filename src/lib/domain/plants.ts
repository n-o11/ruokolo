import type { History } from './analytics';
import type { DateRange } from './periods';
import type { LocalDate } from './local-date';

export const plantLogTrackerId = 'food:identified-plants';

export const plantCategories = ["Vegetables","Fruits","Legumes","Grains","Nuts","Seeds","Herbs","Spices"] as const;
export type PlantCategory = typeof plantCategories[number];
export interface Plant { id: string; name: string; category: PlantCategory; aliases: string[] }
export interface PlantAlias { key: string; label: string; plantId: string }

const catalogue: Record<PlantCategory, readonly (readonly [string, string, ...string[]])[]> = {
  Vegetables: [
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
    ["soy","Soy","soybean","soybeans","tofu","edamame","soy milk","tempeh"],
    ["chickpea","Chickpea","garbanzo bean","chickpeas"],
    ["lentil","Lentil","red lentils","green lentils","lentils"],
    ["pea","Pea","garden peas","green peas"],
    ["common-bean","Common bean","black beans","kidney beans","pinto beans"],
    ["fava","Fava bean","broad beans"],
    ["peanut","Peanut","groundnut"],
    ["adzuki","Adzuki bean"],
    ["mung","Mung bean"]
  ],
  Grains: [
    ["oats","Oats","oat","oatmeal","rolled oats","porridge oats"],
    ["wheat","Wheat","bulgur","spelt"],
    ["rice","Rice","brown rice","white rice"],
    ["barley","Barley"],
    ["rye","Rye"],
    ["corn","Maize","corn","sweetcorn"],
    ["millet","Millet"],
    ["quinoa","Quinoa"],
    ["buckwheat","Buckwheat"],
    ["sorghum","Sorghum"]
  ],
  Nuts: [
    ["almond","Almond"],
    ["walnut","Walnut"],
    ["hazelnut","Hazelnut"],
    ["cashew","Cashew"],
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
  ]
};

export const bundledPlants: Plant[] = plantCategories.flatMap((category) =>
  catalogue[category].map(([id, name, ...aliases]) => ({ id: 'plant:' + id, name, aliases, category }))
);

export function plantKey(text: string) {
  return text.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function searchPlants(plants: Plant[], mappings: PlantAlias[], query: string) {
  const key = plantKey(query);
  const hits = plants.flatMap((plant) => {
    const labels = [plant.name, ...plant.aliases, ...mappings.filter(({ plantId }) => plantId === plant.id).map(({ label }) => label)];
    const exact = labels.find((label) => plantKey(label) === key);
    const match = exact ?? labels.find((label) => plantKey(label).includes(key));
    return match ? [{ plant, match, exact: Boolean(exact) }] : [];
  });
  return hits.sort((a, b) => Number(b.exact) - Number(a.exact) || a.plant.name.localeCompare(b.plant.name));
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
