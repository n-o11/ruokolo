import type {Backup} from '../../src/lib/domain/backup';
import {defaultTrackers} from '../../src/lib/domain/catalogue';
import {parseLocalDate} from '../../src/lib/domain/local-date';
import {companions,emptyGarden} from '../../src/lib/garden/config';
import {readFileSync} from 'node:fs';
const packageInfo=JSON.parse(readFileSync('package.json','utf8'));
export function forestFixture():Backup{
 const fixture:Backup={format:'eatpattern-backup',formatVersion:2,appVersion:packageInfo.version,exportedAt:'2026-12-18T12:00:00.000Z',data:{trackers:structuredClone(defaultTrackers),dailyObservations:[],logEntries:[],days:[],groups:[],challenges:[],challengeProgress:[],plants:[],plantAliases:[],patterns:[],settings:[{id:'preferences',theme:'system',language:'de',onboardingComplete:true,wellbeingDefaultsInitialized:true,gardenEnabled:true,garden:{...emptyGarden(),highDays:70,readyThemes:companions.map(c=>c.theme),owned:companions.map(c=>c.id)}}]}};
 for(const row of fixture.data.trackers)if(['symptoms:headache','lifestyle:energy-level','lifestyle:mood','lifestyle:stress-level'].includes(row.id))row.enabled=true;
 for(let i=0;i<70;i++){const date=parseLocalDate(new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10));for(const trackerId of ['food:fruit','lifestyle:walking','digital:screen-free-morning'])fixture.data.dailyObservations.push({trackerId,date,state:'negative'});for(const trackerId of ['lifestyle:mood','lifestyle:sleep-quality'])fixture.data.dailyObservations.push({trackerId,date,state:'positive',value:{kind:'number',amount:3,unit:'score',measure:'rating'}});}
 return fixture;
}

// Only test code generates these acceptance profiles; none are shipped assets.
export function acceptanceFixture(day:number):Backup{
 if(!Number.isInteger(day)||day<0)throw new Error('Expected nonnegative synthetic journal days.');
 const fixture=forestFixture();fixture.exportedAt='2026-12-19T12:00:00.000Z';fixture.data.dailyObservations=[];
 for(let i=0;i<day;i++){
  const date=parseLocalDate(new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10));
  fixture.data.dailyObservations.push({trackerId:'digital:screen-free-morning',date,state:'negative'});
  for(const trackerId of ['food:fruit','lifestyle:walking'])if(day!==7||i<3)fixture.data.dailyObservations.push({trackerId,date,state:'negative'});
  for(const trackerId of ['lifestyle:mood','lifestyle:sleep-quality'])if(day!==7||i<3)fixture.data.dailyObservations.push({trackerId,date,state:'positive',value:{kind:'number',amount:3,unit:'score',measure:'rating'}});
 }
 const state=emptyGarden();state.owned=day>=71?companions.map(c=>c.id):day>=17?['kleehase']:[];
 fixture.data.settings[0].garden={...state,highDays:day,readyThemes:day===7?['routine']:day>=17?companions.map(c=>c.theme):[]};
 return fixture;
}
