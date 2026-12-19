import {repairWellbeingDefaults} from '../../src/lib/data/wellbeing-defaults';
import 'fake-indexeddb/auto';
import { afterEach, expect, it } from 'vitest';
import { convertUnit, preferredUnit } from '../../src/lib/domain/units';
import { defaultTrackers } from '../../src/lib/domain/catalogue';
import { categoryFor, isPhysicalSymptom } from '../../src/lib/domain/acceptance-catalogue';
import { upgradeStress } from '../../src/lib/domain/upgrades';
import { weekAt } from '../../src/lib/domain/periods';
import { challengePeriods } from '../../src/lib/domain/challenges';
import { parseLocalDate } from '../../src/lib/domain/local-date';
import { EatPatternDatabase } from '../../src/lib/data/database';
import { collectBackup, restoreBackup } from '../../src/lib/data/backup';

let database = new EatPatternDatabase('acceptance-corrections');
afterEach(async () => { await database.delete(); database=new EatPatternDatabase('acceptance-corrections'); });
it('converts customary units, affine temperatures, and distinguishes counts and fluid ounces', () => {
  expect(convertUnit(1,'US fl oz','ml')).toBeCloseTo(29.5735295625);
  expect(convertUnit(1,'oz','g')).toBeCloseTo(28.349523125);
  expect(convertUnit(1,'lb','kg')).toBeCloseTo(.45359237);
  expect(convertUnit(1,'mi','km')).toBeCloseTo(1.609344);
  expect(convertUnit(1,'in','cm')).toBeCloseTo(2.54);
  expect(convertUnit(32,'°F','°C')).toBeCloseTo(0);
  expect(convertUnit(-40,'°C','°F')).toBeCloseTo(-40);
  expect(convertUnit(1000,'steps','km')).toBeUndefined();
  expect(convertUnit(1,'oz','US fl oz')).toBeUndefined();
  expect(preferredUnit('cm','us')).toBe('in');
});
it('retains existing Monday challenge periods while new Saturday and Sunday periods differ', () => {
  const date=parseLocalDate('2026-12-17');
  expect(weekAt(date,0,0).start).toBe('2026-12-14');
  expect(weekAt(date,0,5).start).toBe('2026-12-12');
  expect(weekAt(date,0,6).start).toBe('2026-12-13');
  const rules={start:parseLocalDate('2026-12-14'), recurrence:'week' as const,kind:'habit' as const,source:{kind:'manual' as const},target:100};
  expect([...challengePeriods([{effective:rules.start,rules}],date)][0].end).toBe('2026-12-20');
});
it('preserves custom category choices and independent social, weather and shift selections', async () => {
  expect(categoryFor({...defaultTrackers.find(t=>t.id==='lifestyle:mood')!,groupId:'personal'})).toBe('personal');
  expect(isPhysicalSymptom(defaultTrackers.find(t=>t.id==='symptoms:irritability')!)).toBe(false);
  expect(isPhysicalSymptom(defaultTrackers.find(t=>t.id==='symptoms:fatigue')!)).toBe(true);
  const date=parseLocalDate('2026-12-17');
  const ids=['social:phone','social:text','social:voluntary','social:work-related','work:early-shift','work:night-shift','weather:rain','weather:wind'];
  for(const id of ids) await database.setDailyObservation(id,date,{state:'positive'});
  await database.updatePreferences({unitSystem:'us',weekStart:5,language:'de'});
  await repairWellbeingDefaults(database);
  const backup=await collectBackup(database);
  await restoreBackup(JSON.parse(JSON.stringify(backup)),database);
  expect((await database.readDay(date)).observations).toHaveLength(ids.length);
  expect((await collectBackup(database)).data).toEqual(backup.data);
});
it('upgrades stress without overwriting unknown answers or notes', () => {
  const tracker={...defaultTrackers.find(t=>t.id==='lifestyle:stress-level')!}; delete tracker.labels;
  const data={trackers:[tracker],dailyObservations:[{trackerId:tracker.id,date:parseLocalDate('2026-12-17'),state:'positive' as const,value:{kind:'number' as const,unit:'score',amount:2},note:'Keep'}],logEntries:[],patterns:[]};
  upgradeStress(data); upgradeStress(data);
  expect(data.dailyObservations[0]).toMatchObject({value:{amount:3},note:'Keep'});
  expect(tracker.labels).toHaveLength(5);
});
