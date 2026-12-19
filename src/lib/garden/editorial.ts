import {spots,themeDays,type CompanionId,type Theme} from './config';
import type {Bilingual} from './knowledge';

const seven:Bilingual={de:themeDays===7?'sieben':String(themeDays),en:themeDays===7?'seven':String(themeDays)};
export const settingsExplanation:Bilingual={
 de:'Dein Garten wächst an Tagen, an denen du etwas in deinem Tagebuch festhältst. Mit der Zeit ziehen tierische Begleiter ein, die dich motivieren und dir Wissenswertes vermitteln.',
 en:'Your garden grows on days when you record something in your journal. Over time, you can welcome animal companions who share interesting facts and encourage you along the way.'
};
export function helpParagraphs(language:'en'|'de',allCollected=false){
 const later=new Intl.ListFormat(language,{style:'long',type:'conjunction'}).format(spots.slice(1).map(String));
 return language==='de'?[
  'Je häufiger du dein Tagebuch nutzt, desto mehr Tiere können in deinen Garten einziehen.',
  `Deinen ersten Begleiter kannst du nach ${spots[0]} Tagen mit Einträgen bekommen. Weitere kommen nach ${later} Tagen dazu.`,
  `Jedes Tier interessiert sich für ein bestimmtes Thema. Möchtest du zum Beispiel den Blattfuchs kennenlernen, trage an ${seven.de} verschiedenen Tagen etwas zu deiner Bewegung ein.`,
  'Erfüllst du die Voraussetzungen für mehrere Tiere, kannst du dir eines aussuchen.',
  'Die Tage müssen nicht aufeinanderfolgen. Auch frühere Einträge zählen, und du verlierst durch Pausen nichts.',
  allCollected?'Tippe auf einen Begleiter, um seine Wissenstexte zu lesen.':'Tippe auf ein noch gesperrtes Tier, um zu erfahren, wie du es freischaltest.'
 ]:[
  'The more often you use your journal, the more animals can move into your garden.',
  `You can unlock your first companion after ${spots[0]} days with journal entries. More become available after ${later} days.`,
  `Each animal has its own area of interest. To meet the Leaf Fox, for example, log something about your physical activity on ${seven.en} different days.`,
  'If you meet the requirements for several animals, you can choose which one to welcome into your garden.',
  'The days do not have to be consecutive. Previous entries count too, and taking a break will never cost you your progress.',
  allCollected?'Tap a companion to read its articles.':'Tap a locked companion to see how to unlock it.'
 ];
}
export const companionCopy:Record<CompanionId,{unlock:Bilingual;introduction:Bilingual;nominative:Bilingual;accusative:Bilingual}>={
 kleehase:{
  nominative:{de:'Der Kleehase',en:'The Clover Rabbit'},accusative:{de:'den Kleehasen',en:'the Clover Rabbit'},
  unlock:{de:`Trage an ${seven.de} verschiedenen Tagen etwas zu deinen Gewohnheiten ein, zum Beispiel zu deiner Handynutzung nach dem Aufwachen oder vor dem Schlafengehen.`,en:`Log something about your habits on ${seven.en} different days, such as using your phone after waking up or before bed.`},
  introduction:{de:'Ich zeige dir, wie Gewohnheiten entstehen, warum manche so hartnäckig sind und wie sich neue Routinen leichter in deinen Alltag integrieren lassen.',en:"I'll show you how habits form, why some are so hard to break and how to make new routines part of your everyday life."}
 },
 blattfuchs:{
  nominative:{de:'Der Blattfuchs',en:'The Leaf Fox'},accusative:{de:'den Blattfuchs',en:'the Leaf Fox'},
  unlock:{de:`Trage an ${seven.de} verschiedenen Tagen ein, wie du dich bewegt hast. Dazu zählen beispielsweise Spaziergänge, Sport oder deine tägliche Schrittzahl.`,en:`Log your physical activity on ${seven.en} different days. This could include going for a walk, exercising or recording your daily step count.`},
  introduction:{de:'Bei mir erfährst du, was Bewegung in deinem Körper bewirkt und warum auch die kleinen Aktivitäten im Alltag interessant sind.',en:"I'll show you what happens in your body when you move and why even small everyday activities matter."}
 },
 farnreh:{
  nominative:{de:'Das Farnreh',en:'The Fern Deer'},accusative:{de:'das Farnreh',en:'the Fern Deer'},
  unlock:{de:`Halte an ${seven.de} verschiedenen Tagen fest, wie du dich fühlst. Du kannst zum Beispiel deine Stimmung, dein Stresslevel oder deine Energie bewerten.`,en:`Record how you feel on ${seven.en} different days. You can rate your mood, stress levels or energy, for example.`},
  introduction:{de:'Ich beschäftige mich mit Stress, Stimmung und psychischem Wohlbefinden. Bei mir erfährst du mehr darüber, was sie beeinflussen kann.',en:"I'm interested in stress, mood and mental wellbeing. I'll help you explore what can influence them."}
 },
 mooskatze:{
  nominative:{de:'Die Mooskatze',en:'The Moss Cat'},accusative:{de:'die Mooskatze',en:'the Moss Cat'},
  unlock:{de:`Trage an ${seven.de} verschiedenen Tagen etwas zu deinem Schlaf oder deiner Erholung ein, zum Beispiel wie lange oder wie gut du geschlafen hast.`,en:`Log something about your sleep or rest on ${seven.en} different days, such as how long or how well you slept.`},
  introduction:{de:'Ich verrate dir, was während des Schlafens passiert, warum wir manchmal müde aufwachen und was zu erholsamem Schlaf beitragen kann.',en:"I'll tell you what happens while you sleep, why you sometimes wake up tired and what can help you get a restful night's sleep."}
 },
 pilzvogel:{
  nominative:{de:'Der Pilzvogel',en:'The Mushroom Bird'},accusative:{de:'den Pilzvogel',en:'the Mushroom Bird'},
  unlock:{de:`Trage an ${seven.de} verschiedenen Tagen etwas zu deiner Ernährung ein. Dazu zählen beispielsweise Mahlzeiten, Obst, Gemüse oder die Pflanzen, die du gegessen hast.`,en:`Log something about your diet on ${seven.en} different days. This could include meals, fruit, vegetables or the plants you have eaten.`},
  introduction:{de:'Ich nehme dich mit in die Welt der Ernährung. Bei mir erfährst du mehr über Pflanzenvielfalt, Nährstoffe und die Bewohner deines Darms.',en:"I'll introduce you to the world of nutrition, from plant diversity and nutrients to the tiny inhabitants of your gut."}
 }
};
export function remainingTopicText(theme:Theme,count:number,language:'en'|'de'){
 const labels:Record<Theme,Bilingual>={routine:{en:'habit entries',de:'Gewohnheitseinträgen'},movement:{en:'physical activity entries',de:'Bewegungseinträgen'},wellbeing:{en:'wellbeing entries',de:'Einträgen zu deinem Wohlbefinden'},rest:{en:'sleep or rest entries',de:'Einträgen zu Schlaf oder Erholung'},food:{en:'food entries',de:'Ernährungseinträgen'}};
 return language==='de'?`Noch ${count===1?'ein Tag':count+' Tage'} mit ${labels[theme].de}.`:`${count} more ${count===1?'day':'days'} with ${labels[theme].en}.`;
}
