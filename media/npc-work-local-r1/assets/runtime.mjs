export {WORK_PROFILES,loadWorkRig,createWorkCycle} from './work-runtime.mjs?v=a5e6bf48df7cbeb4';
export {loadWorkCandidate} from './candidate-runtime.mjs?v=a5e6bf48df7cbeb4';
export {ViewRenderer,deformPoint,validateRig} from './renderer-work.mjs?v=a5e6bf48df7cbeb4';
export {calibrateWorkScene,workSceneLayout,propPoint} from './work-props.mjs?v=a5e6bf48df7cbeb4';
export {drawWorkEffects,effectPoint} from './work-scene.mjs?v=a5e6bf48df7cbeb4';
export const PACKAGE_SCOPE=Object.freeze({version:'work-local-game-r1',localGameTrialAuthorized:true,published:false,visualAccepted:false});
export const propsManifestURL=window.ErionAssetURL('./props/props-manifest.json',import.meta.url).href;
let manifestPromise;const imageCache=new Map();
export function propAssetURL(src){if(typeof src!=='string')throw Error('Invalid prop path');const base=window.ErionAssetURL('./props/',import.meta.url),url=window.ErionAssetURL(src,base);if(url.origin!==base.origin||!url.pathname.startsWith(base.pathname))throw Error('Prop path escapes package');return url.href;}
export async function loadWorkPropsManifest(){if(!manifestPromise)manifestPromise=fetch(propsManifestURL).then(r=>{if(!r.ok)throw Error('Work props unavailable: '+r.status);return r.json();}).catch(error=>{manifestPromise=null;throw error;});return manifestPromise;}
export async function loadWorkPropImages(manifest){const data=manifest||await loadWorkPropsManifest(),result=new Map();await Promise.all([...new Set(data.items.map(v=>v.src))].map(async src=>{const url=propAssetURL(src);if(!imageCache.has(url))imageCache.set(url,(async()=>{const image=new window.ErionPublishedImage();image.src=url;await image.decode();return image;})().catch(error=>{imageCache.delete(url);throw error;}));result.set(src,await imageCache.get(url));}));return result;}
