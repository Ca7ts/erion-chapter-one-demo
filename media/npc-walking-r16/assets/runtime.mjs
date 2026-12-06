import {validateRig} from './renderer.mjs?v=9e74623a0a36e0e3';
import {SECTORS,sectorById,resolveView} from './core/view-sectors.mjs?v=9e74623a0a36e0e3';
import {FullViewCycle} from './core/walk-cycle.mjs?v=9e74623a0a36e0e3';
export {SECTORS};
export {ViewRenderer,deformPoint} from './renderer.mjs?v=9e74623a0a36e0e3';
export const ROLES=[{id:'guard',name:'巡邏守衛'},{id:'courier',name:'信使'},{id:'merchant',name:'行商'},{id:'stoneworker',name:'石匠'},{id:'herbalist',name:'草藥採集者'}];
const base=window.ErionAssetURL('./manifest.json',import.meta.url),cache=new Map();
async function json(path){const response=await fetch(window.ErionAssetURL(path,base));if(!response.ok)throw Error('NPC asset unavailable: '+response.status+' '+path);return response.json();}
async function image(path){const im=new window.ErionPublishedImage();im.src=window.ErionAssetURL(path,base).href;await im.decode();return im;}
const manifestPromise=json('./manifest.json');
export const getManifest=()=>manifestPromise;
export async function loadRig(role,sectorId){
 const manifest=await manifestPromise,person=manifest.roles.find(p=>p.id===role),resolved=resolveView(person,sectorId);
 if(!resolved.ready)throw Error('NPC direction unavailable: '+role+'/'+sectorId);
 const key=role+'/'+resolved.sector.view;
 if(!cache.has(key))cache.set(key,(async()=>{
  const entry=resolved.entry,[mesh,anchors,depth,art,ownershipImage,report]=await Promise.all([json(entry.mesh),json(entry.anchors),json(entry.depth),image(entry.image),image(entry.ownership),entry.bindingReport?json(entry.bindingReport):null]);
  const validation=validateRig(mesh,anchors,{exception:entry.validation?.bindingDiagnosticException,report});
  return {entry,mesh,anchors,depth,image:art,atlasImage:entry.atlasEnabled?art:null,ownershipImage,selfDepth:entry.selfDepth,owner0Mode:entry.owner0Mode,validation,blocked:false,diagnostic:false,r16Role:role,r16View:resolved.sector.view};
 })());
 return cache.get(key);
}
export function createCycle(rig,sectorId,options={}){const sector=sectorById(sectorId),mirror=sector.mirror*(rig.entry.sourceFacingX===-1?-1:1);return new FullViewCycle(rig,{...options,sector,mirror});}
