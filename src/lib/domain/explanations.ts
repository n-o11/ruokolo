export interface Explanation {text:string;source?:{name:string;url:string};}
const sleepSource={name:'CDC · About sleep',url:'https://www.cdc.gov/sleep/about/index.html'};
const activitySource={name:'WHO · Physical activity',url:'https://www.who.int/news-room/fact-sheets/detail/physical-activity'};
const activityIds=new Set(['yoga','workout','walking','running','hiking','pilates','strength-training','cardio','stretching','dancing','team-sports','cycling','swimming'].map(id=>'lifestyle:'+id));
export function trackerExplanation(id:string):Explanation|undefined {
 if(id==='lifestyle:sleep-duration')return {text:'How long you sleep may be related to your energy, mood and concentration the following day. Tracking your sleep can help you explore these connections.',source:{name:'NHLBI · Why sleep is important',url:'https://www.nhlbi.nih.gov/health/sleep/why-sleep-important'}};
 if(id==='lifestyle:sleep-quality')return {text:'Sleep quality includes how uninterrupted and refreshing sleep feels. Recording it separately from duration lets you compare nights of similar length.',source:sleepSource};
 if(['digital:phone-in-bed','digital:screen-free-bedtime','digital:screen-free-evening'].includes(id))return {text:'The CDC suggests turning off electronic devices at least 30 minutes before bed. Compare bedtime screen use with your recorded sleep.',source:sleepSource};
 if(activityIds.has(id))return {text:'Physical activity can support physical and mental wellbeing. Your entries help you explore your own experience; they do not prove a cause.',source:activitySource};
 if(['food:fruit','food:vegetables','food:whole-grains','food:legumes','food:nuts-and-seeds'].includes(id))return {text:'Different plant foods provide different nutrients. Recording this food group can help you describe your dietary variety.',source:{name:'WHO · Healthy diet',url:'https://www.who.int/news-room/fact-sheets/detail/healthy-diet'}};
 if(['food:alcohol','abstinence:alcohol-free'].includes(id))return {text:'Alcohol consumption carries health risks. Recording consumption can help you describe your habits; journal associations are not a diagnosis.',source:{name:'WHO · Alcohol',url:'https://www.who.int/news-room/fact-sheets/detail/alcohol'}};
}
