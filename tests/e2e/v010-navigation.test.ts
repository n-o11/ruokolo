import {test,expect,type Page} from '@playwright/test';
import {forestFixture} from '../helpers/garden-fixture';
import {emptyGarden} from '../../src/lib/garden/config';

test.use({locale:'en',timezoneId:'Europe/Berlin',viewport:{width:390,height:900}});

async function seed(page:Page,days=70,longJournal=false){
  await page.clock.setFixedTime(new Date('2026-12-18T12:00:00+01:00'));
  await page.goto('settings/');
  await expect(page.getByRole('heading',{name:'Settings',exact:true})).toBeVisible();
  const fixture=forestFixture();fixture.data.settings[0].language='en';if(longJournal)for(const tracker of fixture.data.trackers)if(tracker.groupId==='food')tracker.enabled=true;
  if(days!==70){fixture.data.settings[0].garden=emptyGarden();const dates=[...new Set(fixture.data.dailyObservations.map(r=>r.date))].sort().slice(0,days);fixture.data.dailyObservations=fixture.data.dailyObservations.filter(r=>dates.includes(r.date)&&['lifestyle:mood','food:fruit'].includes(r.trackerId));}
  await page.evaluate(async data=>{
    const database=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('eatpattern');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    await new Promise<void>((resolve,reject)=>{const tx=database.transaction(Object.keys(data),'readwrite');for(const [name,rows]of Object.entries(data)){tx.objectStore(name).clear();for(const row of rows)tx.objectStore(name).put(row);}tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);});database.close();
  },fixture.data);
  await page.goto('garden/');await expect(page.locator('.companion-collection button')).toHaveCount(5);
}

test('chooses ready companions at seven and eighteen days and keeps hidden companions',async({page})=>{
  await seed(page,6);const bird=page.locator('.companion-collection button').filter({hasText:'Mushroom Bird'});
  await bird.click();let dialog=page.getByRole('dialog');await expect(dialog).toContainText('6 of 7 days');await expect(dialog.getByRole('button',{name:'Welcome to my garden'})).toHaveCount(0);
  await page.evaluate(async()=>{const r=indexedDB.open('eatpattern');const db=await new Promise<IDBDatabase>(resolve=>r.onsuccess=()=>resolve(r.result));await new Promise<void>(resolve=>{const tx=db.transaction('dailyObservations','readwrite');for(const trackerId of ['lifestyle:mood','food:fruit'])tx.objectStore('dailyObservations').put({trackerId,date:'2026-01-07',state:'unknown'});tx.oncomplete=()=>resolve();});db.close();});
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(dialog).toContainText('7 of 7 days');await dialog.getByRole('button',{name:'Welcome to my garden'}).click();await expect(page.locator('.garden-animal')).toHaveCount(1);await expect(dialog.getByRole('button',{name:'Hide in garden'})).toBeVisible();await dialog.getByRole('button',{name:'Close dialog'}).click();
  await page.locator('.companion-collection button').filter({hasText:'Fern Deer'}).click();await expect(dialog).toContainText('You have met the topic requirement for the Fern Deer.');await expect(dialog.getByRole('button',{name:'Welcome to my garden'})).toHaveCount(0);
  await page.evaluate(async()=>{const r=indexedDB.open('eatpattern');const db=await new Promise<IDBDatabase>(resolve=>r.onsuccess=()=>resolve(r.result));await new Promise<void>(resolve=>{const tx=db.transaction('days','readwrite');for(let i=8;i<=18;i++)tx.objectStore('days').put({date:'2026-01-'+String(i).padStart(2,'0'),note:'Synthetic journal day'});tx.oncomplete=()=>resolve();});db.close();});
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(dialog.getByRole('button',{name:'Welcome to my garden'})).toBeEnabled();await dialog.getByRole('button',{name:'Welcome to my garden'}).click();await expect(page.locator('.garden-animal')).toHaveCount(2);await dialog.getByRole('button',{name:'Hide in garden'}).click();await expect(page.locator('.garden-animal')).toHaveCount(1);await dialog.getByRole('button',{name:'Close dialog'}).click();await page.reload();await expect(page.locator('.garden-animal')).toHaveCount(1);await page.locator('.companion-collection button').filter({hasText:'Fern Deer'}).click();await page.getByRole('dialog').getByRole('button',{name:'Show in garden'}).click();await expect(page.locator('.garden-animal')).toHaveCount(2);
});

test('restores journal date and scroll, preserves camera through resizing and supports keyboard exploration',async({page})=>{
  await seed(page,70,true);const camera=page.locator('.garden-camera');await expect.poll(()=>camera.evaluate(e=>e.scrollLeft/(e.scrollWidth-e.clientWidth))).toBeCloseTo(.66,1);
  await camera.focus();await page.keyboard.press('ArrowLeft');const position=await page.getByRole('slider').inputValue();expect(Number(position)).toBeLessThan(66);
  await page.setViewportSize({width:320,height:780});await expect.poll(async()=>Number(await page.getByRole('slider').inputValue())).toBeCloseTo(Number(position),0);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320);
  await page.setViewportSize({width:844,height:390});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(844);await page.setViewportSize({width:390,height:900});
  await page.getByRole('link',{name:'Today',exact:true}).click();await page.getByRole('button',{name:'Previous day'}).click();const date=await page.getByLabel('Log date').inputValue();const entry=page.getByRole('link',{name:'My garden',exact:true});await page.evaluate(()=>document.querySelector('main')!.scrollTop=180);const before=await page.evaluate(()=>({window:scrollY,main:document.querySelector('main')!.scrollTop}));expect(before.main).toBe(180);await entry.evaluate((e:HTMLAnchorElement)=>e.click());await expect(page.getByRole('heading',{name:'My garden',exact:true})).toBeVisible();await page.getByRole('button',{name:'Back',exact:true}).click();await expect(page.getByLabel('Log date')).toHaveValue(date);await expect.poll(()=>page.evaluate(()=>({window:scrollY,main:document.querySelector('main')!.scrollTop}))).toEqual(before);
});

test('image storage failure preserves the journal and offers a working retry',async({page})=>{
  await page.addInitScript(()=>{const original=CacheStorage.prototype.open;(window as any).restoreGardenCache=()=>CacheStorage.prototype.open=original;CacheStorage.prototype.open=function(name){return name.startsWith('ruokolo-garden:')?Promise.reject(new DOMException('Synthetic quota failure','QuotaExceededError')):original.call(this,name);};});
  await seed(page);await expect(page.getByRole('status')).toContainText('Some garden images are not available offline yet.');await expect(page.locator('.garden-animal')).toHaveCount(5);await page.evaluate(()=>(window as any).restoreGardenCache());await page.getByRole('button',{name:'Prepare images for offline use'}).click();await expect(page.getByRole('button',{name:'Prepare images for offline use'})).toHaveCount(0);await expect.poll(()=>page.evaluate(async()=>(await (await caches.open('ruokolo-garden:/ruokolo:forest-assets-v2')).keys()).length)).toBe(13);
});

test('shows only compatible measurement units and removes unit fields on type changes',async({page})=>{
  await page.goto('settings/#trackers');await page.getByRole('button',{name:'Create custom tracker'}).click();const dialog=page.getByRole('dialog');
  for(const kind of ['presence','rating','notes','unique-items']){await dialog.getByLabel('Tracking type').selectOption(kind);await expect(dialog.getByLabel('Display unit',{exact:true})).toHaveCount(0);await expect(dialog.getByLabel('Default unit',{exact:true})).toHaveCount(0);}
  await dialog.getByLabel('Tracking type').selectOption('quantity');await dialog.getByLabel('Default unit',{exact:true}).fill('km');const choices=dialog.getByLabel('Display unit',{exact:true});await expect(choices.locator('option[value="mi"]')).toHaveCount(1);await expect(choices.locator('option[value="ml"]')).toHaveCount(0);await expect(choices.locator('option[value="°F"]')).toHaveCount(0);
  await dialog.getByLabel('Default unit',{exact:true}).fill('laps');await expect(choices.locator('option')).toHaveText(['Default unit','laps']);await dialog.getByLabel('Tracking type').selectOption('presence');await dialog.getByLabel('Name',{exact:true}).fill('Synthetic presence');await dialog.getByRole('button',{name:'Save tracker'}).click();await expect(dialog).toHaveCount(0);
});
