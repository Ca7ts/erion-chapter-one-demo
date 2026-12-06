// Temporary work material only. The caller must restore the walking view when
// the bucket is released. All original automatic skeletons remain unchanged.
const cache=new WeakMap();
export async function loadCarryGripView(originalRig,{holdingSide=null}={}){
 const view=originalRig?.r16View;
 if(originalRig?.r16Role!=='courier'||!['front','front-diagonal','side','back','back-diagonal'].includes(view))throw Error('Carry grip requires the matching original courier view');
 if(holdingSide!==null&&!['L','R'].includes(holdingSide))throw Error('Unknown source holding hand');
 if(!cache.has(originalRig))cache.set(originalRig,new Map());
 const entries=cache.get(originalRig),key=holdingSide||'both',suffix=holdingSide?'-'+holdingSide:'';
 if(!entries.has(key))entries.set(key,(async()=>{
  const base=window.ErionAssetURL('./assets/courier-carry-grips-r4/'+view+'/',import.meta.url),json=async name=>{const r=await fetch(window.ErionAssetURL(name,base));if(!r.ok)throw Error('Missing courier grip '+view+'/'+name);return r.json();},image=async name=>{const im=new window.ErionPublishedImage();im.src=window.ErionAssetURL(name,base);await im.decode();return im;};
  const [mesh,atlasImage,ownershipImage,carryGrip]=await Promise.all([json('mesh'+suffix+'.json'),image('atlas'+suffix+'.png'),image('ownership.png'),json('binding.json')]);
  carryGrip.holdingSide=holdingSide;
  if(JSON.stringify(mesh.bones)!==JSON.stringify(originalRig.mesh.bones)||!carryGrip.checks.originalBonesUnchanged||!carryGrip.checks.originalVerticesUnchanged||!carryGrip.checks.newPalmVerticesExcludeTorso)throw Error('Carry palm may not alter the original anatomical rig');
  return {...originalRig,mesh,image:atlasImage,atlasImage,ownershipImage,entry:{...originalRig.entry,localMaterialCandidate:'courier-carry-grips-r4'},carryGrip,carryOriginalRig:originalRig};
 })().catch(e=>{entries.delete(key);throw e;}));
 return entries.get(key);
}
