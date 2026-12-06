import {validateRig} from './renderer-work.mjs?v=a5e6bf48df7cbeb4';
export {ViewRenderer,deformPoint} from './renderer-work.mjs?v=a5e6bf48df7cbeb4';
const cache=new Map();
export async function loadWorkCandidate(role,name='grip-r1'){
 if(!/^[a-z0-9-]+$/.test(role)||!/^[a-z0-9-]+$/.test(name))throw Error('Invalid candidate identifier');
 const key=role+'/'+name;
 if(!cache.has(key))cache.set(key,(async()=>{
  const base=window.ErionAssetURL('./rigs/'+key+'/',import.meta.url);
  const json=async path=>{const r=await fetch(window.ErionAssetURL(path,base));if(!r.ok)throw Error('Candidate asset unavailable: '+path);return r.json();};
  const image=async path=>{const im=new window.ErionPublishedImage();im.src=window.ErionAssetURL(path,base).href;await im.decode();return im;};
  const entry=await json('candidate-entry.json');
  const [mesh,anchors,depth,art,ownershipImage,report,handDetection]=await Promise.all([json(entry.mesh),json(entry.anchors),json(entry.depth),image(entry.image),image(entry.ownership),json(entry.bindingReport),json('qa/hands-auto.json')]);
  const validation=validateRig(mesh,anchors,{report});
  return {entry,mesh,anchors,depth,image:art,atlasImage:entry.atlasEnabled?art:null,ownershipImage,selfDepth:entry.selfDepth,owner0Mode:entry.owner0Mode,validation,blocked:false,diagnostic:false,r16Role:role,r16View:'front-diagonal',workCandidate:name,handDetection,workAnatomyAccepted:false};
 })().catch(error=>{cache.delete(key);throw error;}));
 return cache.get(key);
}
