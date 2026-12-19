import {base} from '$app/paths';
import {companions} from './config';
import {forestAssetsVersion,forestCacheName} from './asset-version';
export const gardenCache=forestCacheName(base);
export const gardenAssets=[...Array.from({length:8},(_,i)=>'backgrounds/garden-0'+(i+1)+'.webp'),...companions.map(c=>'animals/'+c.id+'.webp')].map(path=>base+'/garden/'+path);
export async function prepareGardenAssets(first:string){const cache=await caches.open(gardenCache);for(const path of [first,...gardenAssets.filter(p=>p!==first)]){if(await cache.match(path))continue;const response=await fetch(path+'?garden-assets='+forestAssetsVersion,{cache:'no-cache'});if(!response.ok)throw Error('Garden images are not available offline yet.');await cache.put(path,response);}}
