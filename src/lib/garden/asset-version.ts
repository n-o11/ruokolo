// Shared by the application and service worker. Increment when immutable garden artwork changes.
export const forestAssetsVersion='forest-assets-v2';
export const forestCacheName=(base:string)=>'ruokolo-garden:'+base.replace(/\/$/,'')+':'+forestAssetsVersion;
