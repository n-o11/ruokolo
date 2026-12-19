import { defaultTrackers, trackerGroups } from './domain/catalogue';
import { bundledPlants } from './domain/plants';
import { templates } from './domain/templates';
import { translate, type Language } from './i18n';
const names = new Map([...defaultTrackers, ...trackerGroups, ...bundledPlants, ...templates].map(item => [item.id, item.name]));
names.set('water:drank', 'Drank water');
names.set('food:identified-plants', 'Plants logged');
const revisedDescriptions: Record<string,string> = {
 'Track days with a workout or link a different activity.':'Track days with a workout.',
 'Use a manual habit or link a tracker you already use.':'Record a habit manually.'
};

type Named = { sourceId?: string; id?: string; name: string; challenge?: Named; goal?: { source: string; amount: number; unit: string; direction: string } };
export function displayName(item: Named, language: Language): string;
export function displayName(item: Named | undefined, language: Language): string | undefined;
export function displayName(item: Named | undefined, language: Language): string | undefined {
  if (!item) return undefined;
  if(item.id==='mental:connected'&&item.name==='Feeling connected')return translate('Felt connected to others',language);
  if(item.id==='mental:relaxation'&&item.name==='Relaxation')return translate('Felt relaxed',language);
  if(item.id==='weather:daily'&&item.name==='Weather & environment')return translate('Weather',language);
  if(item.id==='medication:painkillers' && item.name==='Painkillers')return language==='de'?'Schmerzmittel':'Pain medication';
  if(item.sourceId && names.get(item.sourceId)===item.name)return translate(item.name,language);
  if (item.challenge && item.name === item.challenge.name) return displayName(item.challenge, language);
  if (item.goal) {
    const source = defaultTrackers.find(t => t.id === item.goal!.source);
    if (!source) return item.name;
    const original = source?.name + (item.goal.direction === 'minimum' ? ' \u2265 ' : ' \u2264 ') + item.goal.amount + ' ' + item.goal.unit;
    if (item.name === original) return translate(source!.name, language) + (item.goal.direction === 'minimum' ? ' \u2265 ' : ' \u2264 ') + new Intl.NumberFormat(language).format(item.goal.amount) + ' ' + item.goal.unit;
  }
  const standard = templates.find(template => template.name === item.name && 'description' in item && (item.description === template.description || typeof item.description === 'string' && revisedDescriptions[item.description] === template.description));
  if (standard) return translate(item.name, language);
  return item.id && names.get(item.id) === item.name ? translate(item.name, language) : item.name;
}

export function displayDescription(item: { name: string; description: string }, language: Language) {
  const template = templates.find(template => template.name === item.name && (template.description === item.description || template.description === revisedDescriptions[item.description]));
  return template ? translate(template.description, language) : item.description;
}

export function trackerSearchText(tracker: { id: string; name: string }) {
  const aliases: Record<string, string> = {
 'medication:painkillers':'pain medication analgesics',
 'food:poultry':'white meat weißes Fleisch',
    'food:fast-food': 'fries chips burgers Pommes Burger',
    'food:fruit-juice': 'freshly squeezed juice frisch gepresster Saft',
    'food:sugar-free-soft-drinks': 'diet drinks artificially sweetened drinks light Süßstoffe Suessstoffe',
    'symptoms:brain-fog': 'Gehirnnebel',
    'symptoms:tired-eyes': 'eye strain überanstrengte Augen',
    'lifestyle:walking': 'spazieren Spaziergang walking',
    'lifestyle:running': 'jogging Joggen running'
  };
  return [tracker.name, translate(tracker.name, 'de'), Object.hasOwn(aliases, tracker.id) ? aliases[tracker.id] : ''].join(' ').toLocaleLowerCase();
}

// Short contextual labels belong to grouped inputs, not stored tracker names.
const groupedLabels:Record<string,string>={
 'social:in-person':'In person','social:phone':'Phone','social:text':'Text / chat',
 'social:voluntary':'Voluntary','social:work-related':'Work-related','social:obligations':'Other obligations',
 'social:wanted-more-contact':'Wanted more contact','social:wanted-time-alone':'Wanted more time alone',
 'social:outdoors-voluntary':'Without obligations','social:outdoors-obligation':'For obligations',
 'weather:poor-air':'Poor air quality','weather:mixed':'Mixed','work:vacation':'Vacation'
};
export function groupedOptionLabel(tracker:{id:string;name:string},language:Language){
 const standard=defaultTrackers.find(item=>item.id===tracker.id);
 return standard?.name===tracker.name && groupedLabels[tracker.id] ? translate(groupedLabels[tracker.id],language) : displayName(tracker,language);
}
