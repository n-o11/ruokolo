import {test,expect,type Page} from '@playwright/test';
import {forestFixture} from '../helpers/garden-fixture';
import {forestPlacements} from '../../src/lib/garden/placement';
import {companions} from '../../src/lib/garden/config';
import {mkdirSync} from 'node:fs';

const out='test-results/v010/night-v2';
async function load(page:Page,early=false){
 await page.clock.setFixedTime(new Date('2026-12-19T12:00:00+01:00'));await page.goto('settings/');await expect(page.getByRole('heading',{name:'Settings',exact:true})).toBeVisible();const fixture=forestFixture();fixture.data.settings[0].language='en';
 if(early){const dates=[...new Set(fixture.data.dailyObservations.map(r=>r.date))].sort().slice(0,7);fixture.data.dailyObservations=fixture.data.dailyObservations.filter(r=>dates.includes(r.date));fixture.data.settings[0].garden!.highDays=7;fixture.data.settings[0].garden!.owned=['pilzvogel'];}
 await page.evaluate(async data=>{const r=indexedDB.open('eatpattern');const db=await new Promise<IDBDatabase>(resolve=>r.onsuccess=()=>resolve(r.result));await new Promise<void>((resolve,reject)=>{const tx=db.transaction(Object.keys(data),'readwrite');for(const [name,rows]of Object.entries(data)){tx.objectStore(name).clear();for(const row of rows)tx.objectStore(name).put(row);}tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);});db.close();},fixture.data);
 await page.goto('garden/');await expect(page.locator('.garden-animal')).toHaveCount(early?1:5);await page.locator('.garden-animal img').last().evaluate((e:HTMLImageElement)=>e.decode());
}
async function sceneReady(page:Page){await page.evaluate(async()=>{for(const image of document.querySelectorAll<HTMLImageElement>('.garden-animal img'))await image.decode();const bg=new Image();bg.src=getComputedStyle(document.querySelector('.garden-scene')!).backgroundImage.slice(5,-2);await bg.decode();});}
async function shot(page:Page,name:string,camera=false){if(process.env.CAPTURE_GARDEN_NIGHT&&test.info().project.name==='chromium'){mkdirSync(out,{recursive:true});await sceneReady(page);await page.locator(camera?'.garden-camera':'.garden-scene').screenshot({path:out+'/'+name+'.png'});}}
test.use({locale:'en',timezoneId:'Europe/Berlin'});
test('matches actual visible alpha bounds and footpoints by day and night without overlapping hit areas',async({page})=>{
 await page.setViewportSize({width:1440,height:1100});await load(page);await sceneReady(page);
 const geometry=await page.locator('.garden-animal img').evaluateAll(images=>{
  const scene=document.querySelector('.garden-scene')!.getBoundingClientRect();return images.map(node=>{const image=node as HTMLImageElement,c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;const ctx=c.getContext('2d')!;ctx.drawImage(image,0,0);const a=ctx.getImageData(0,0,c.width,c.height).data;let x0=c.width,y0=c.height,x1=0,y1=0;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(a[(y*c.width+x)*4+3]>=39){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}const r=image.getBoundingClientRect(),hit=image.parentElement!.getBoundingClientRect();return {id:image.src.split('/').at(-1)!.replace('.webp',''),width:100*r.width*(x1-x0+1)/c.width/scene.width,x:100*(r.x-scene.x+r.width*(x0+(x1-x0+1)/2)/c.width)/scene.width,y:100*(r.y-scene.y+r.height*(y1+1)/c.height)/scene.height,natural:[c.width,c.height],hit:{x:hit.x,y:hit.y,width:hit.width,height:hit.height},rect:{x:r.x,y:r.y,width:r.width,height:r.height},filter:getComputedStyle(image).filter};});
 });
 for(const actual of geometry){const expected=forestPlacements[actual.id as keyof typeof forestPlacements];expect(actual.width).toBeCloseTo(expected.width,2);expect(actual.x).toBeCloseTo(expected.x,2);expect(actual.y).toBeCloseTo(expected.y,2);expect(actual.natural).toEqual(expected.source);expect(actual.filter).toBe('none');}
 for(let i=0;i<geometry.length;i++)for(let j=i+1;j<geometry.length;j++){const a=geometry[i].hit,b=geometry[j].hit;expect(Math.min(a.x+a.width,b.x+b.width)<=Math.max(a.x,b.x)||Math.min(a.y+a.height,b.y+b.height)<=Math.max(a.y,b.y)).toBe(true);}
 await shot(page,'after-day');await page.clock.setFixedTime(new Date('2026-12-19T20:00:00+01:00'));await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.locator('.garden-scene')).toHaveCSS('background-image',/garden-08.webp/);await shot(page,'after-night');
 const night=await page.locator('.garden-animal img').evaluateAll(images=>images.map(e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height};}));expect(night).toEqual(geometry.map(g=>g.rect));
 for(const animal of companions){
  const target=page.locator('.garden-animal[aria-label="'+animal.name.en+'"]');
  await target.click();const dialog=page.getByRole('dialog',{name:animal.name.en,exact:true});await expect(dialog).toBeVisible();
  await dialog.getByRole('button',{name:'Hide in garden'}).click();await expect(target).toHaveCount(0);
  await dialog.getByRole('button',{name:'Show in garden'}).click();await expect(target).toHaveCount(1);
  await expect(dialog.getByRole('button',{name:'Hide in garden'})).toBeVisible();
  await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).toHaveCount(0);
 }
 await expect(page.locator('.garden-animal')).toHaveCount(5);
});
test.describe('high density mobile',()=>{
 test.use({viewport:{width:390,height:900},deviceScaleFactor:2,hasTouch:true});
 test('keeps early and grown companions sharp and reachable across the whole panorama',async({page})=>{
  await load(page,true);await expect(page.locator('.garden-scene')).toHaveCSS('background-image',/garden-02.webp/);await page.getByRole('slider').fill('100');await shot(page,'early-first-companion',true);
  await load(page);await page.clock.setFixedTime(new Date('2026-12-19T20:00:00+01:00'));await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.locator('.garden-scene')).toHaveCSS('background-image',/garden-08.webp/);
  const quality=await page.locator('.garden-animal img').evaluateAll(images=>images.map(node=>{const image=node as HTMLImageElement;return{source:image.currentSrc,natural:image.naturalWidth,rendered:image.getBoundingClientRect().width,ratio:devicePixelRatio};}));for(const q of quality){expect(q.source).toMatch(/\/garden\/animals\/[^/]+\.webp$/);expect(q.natural).toBeGreaterThanOrEqual(q.rendered*q.ratio);}
  for(const [position,name,index]of [[0,'mobile-left',0],[50,'mobile-middle',2],[100,'mobile-right',4]] as const){await page.getByRole('slider').fill(String(position));await shot(page,name,true);const target=page.locator('.garden-animal[aria-label="'+companions[index].name.en+'"]').first();await target.click();await expect(page.getByRole('dialog')).toBeVisible();await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).toHaveCount(0);await expect.poll(async()=>Number(await page.getByRole('slider').inputValue())).toBeCloseTo(position,0);}
  await page.getByRole('slider').focus();await page.keyboard.press('Home');await expect(page.getByRole('slider')).toHaveValue('0');await page.keyboard.press('End');await expect(page.getByRole('slider')).toHaveValue('100');await page.setViewportSize({width:900,height:430});await expect(page.getByRole('slider')).toHaveCount(0);await page.setViewportSize({width:390,height:900});await expect(page.getByRole('slider')).toHaveCount(1);
 });
});
