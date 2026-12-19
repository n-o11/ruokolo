import type {CompanionId} from './config';

export const sceneSize={width:1670,height:942};
// Original v3 WebPs, measured once at 15% alpha. Width/footpoint refer to the visible artwork.
export const forestPlacements={
 kleehase:{width:10.6,x:19,y:75,source:[1254,1254],visible:[181,43,824,1155]},
 blattfuchs:{width:16.3,x:36,y:83,source:[1254,1254],visible:[46,53,1123,1068]},
 farnreh:{width:11.8,x:55,y:75,source:[546,887],visible:[19,39,498,759]},
 mooskatze:{width:15.5,x:68,y:89,source:[1536,1024],visible:[207,84,1188,858]},
 pilzvogel:{width:9,x:86,y:65,source:[1254,1254],visible:[101,25,1001,1188]}
} as const;
const gardenPlacements:Record<string,typeof forestPlacements>={forest:forestPlacements};

export function companionPlacement(gardenId:string,id:CompanionId){
 const p=gardenPlacements[gardenId]?.[id];if(!p)throw Error('Missing companion placement');
 const [x,y,width,height]=p.visible;
 // Keep transparent image margins intact, but give each animal its own non-overlapping hit area.
 const hitFraction=.94;
 const scale=p.width/width;
 return {
  centerX:p.x,footY:p.y,visibleWidth:p.width,
  visibleHeight:scale*height*sceneSize.width/sceneSize.height,
  hitWidth:p.width*hitFraction,
  imageWidth:100*p.source[0]/width/hitFraction,
  imageLeft:-100*(x/width+(1-hitFraction)/2)/hitFraction,
  imageTop:-100*y/height,
  fullWidth:scale*p.source[0],
  fullLeft:p.x-p.width/2-scale*x,
  fullTop:p.y-scale*(y+height)*sceneSize.width/sceneSize.height
 };
}
