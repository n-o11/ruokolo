import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {forestPlacements,companionPlacement,sceneSize} from '../../src/lib/garden/placement';
import {companions} from '../../src/lib/garden/config';
import {forestAssetsVersion,forestCacheName} from '../../src/lib/garden/asset-version';

const reference={
 kleehase:[16.13155339805825,11.371601941747572,47.67872013687053],
 blattfuchs:[18.201424755120215,27.182324131789848,54.15443638419232],
 farnreh:[12.937349397590362,48.64979919678715,41.47867904739979],
 mooskatze:[20.04040404040404,57.54924242424242,67.21127946127946],
 pilzvogel:[11.274725274725276,80.5919080919081,45.66541738516261]
};
for(const {id}of companions)it('matches the approved visible footprint and full image rectangle for '+id,()=>{
 const p=companionPlacement('forest',id),original=forestPlacements[id];
 expect(p.fullWidth).toBeCloseTo(reference[id][0],10);expect(p.fullLeft).toBeCloseTo(reference[id][1],10);expect(p.fullTop).toBeCloseTo(reference[id][2],10);
 const visibleWidth=p.hitWidth*p.imageWidth/100*original.visible[2]/original.source[0];expect(visibleWidth).toBeCloseTo(original.width,10);
 const sourceScale=p.fullWidth/original.source[0];expect(p.fullLeft+sourceScale*(original.visible[0]+original.visible[2]/2)).toBeCloseTo(original.x,10);
 expect(p.fullTop+sourceScale*(original.visible[1]+original.visible[3])*sceneSize.width/sceneSize.height).toBeCloseTo(original.y,10);
});
it('keeps the five hit rectangles separate without clipping or resizing the original illustration',()=>{
 const areas=companions.map(c=>companionPlacement('forest',c.id));
 for(let i=0;i<areas.length;i++)for(let j=i+1;j<areas.length;j++){
  const a=areas[i],b=areas[j];const x=Math.min(a.centerX+a.hitWidth/2,b.centerX+b.hitWidth/2)-Math.max(a.centerX-a.hitWidth/2,b.centerX-b.hitWidth/2);const y=Math.min(a.footY,b.footY)-Math.max(a.footY-a.visibleHeight,b.footY-b.visibleHeight);
  expect(x<=0||y<=0).toBe(true);
 }
});
it('shares the revised scoped garden cache identity without changing the app version',()=>{
 expect(forestAssetsVersion).toBe('forest-assets-v2');expect(forestCacheName('/ruokolo/')).toBe('ruokolo-garden:/ruokolo:forest-assets-v2');expect(forestCacheName('')).toBe('ruokolo-garden::forest-assets-v2');
});
it('uses exactly the supplied new night asset in the actual static source',()=>{
 expect(createHash('sha256').update(readFileSync('static/garden/backgrounds/garden-08.webp')).digest('hex')).toBe('5195804905d890fc9b940160e92311e84c79c50285cbc2efa638df4fbca1ad4d');
});
