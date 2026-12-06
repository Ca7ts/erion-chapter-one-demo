// Work-only material view: do not register this as a walking view or replace
// the shared courier rig. It keeps the original automatic bone hierarchy.
import {sub,solveIK,segmentMatrix,rigidAt,transform} from './assets/core/math.mjs?v=a5e6bf48df7cbeb4';
const cache=new WeakMap();
export async function loadCourierSupportPalm(originalRig){
 if(originalRig?.r16Role!=='courier'||originalRig?.workCandidate!=='grip-r1')throw Error('Support palm requires the original courier work rig');
 if(!cache.has(originalRig))cache.set(originalRig,(async()=>{
  const base=window.ErionAssetURL('./assets/courier-support-palm-r4/',import.meta.url),json=async name=>{const r=await fetch(window.ErionAssetURL(name,base));if(!r.ok)throw Error('Missing support-palm material: '+name);return r.json();},image=async name=>{const i=new window.ErionPublishedImage();i.src=window.ErionAssetURL(name,base);await i.decode();return i;};
  const [mesh,atlasImage,ownershipImage,supportPalm]=await Promise.all([json('work-mesh.json'),image('work-atlas.png'),image('work-ownership.png'),json('palm-binding.json')]);
  if(JSON.stringify(mesh.bones)!==JSON.stringify(originalRig.mesh.bones)||!supportPalm.checks.bonesUnchanged||!supportPalm.checks.noNewTorsoWeights)throw Error('Support palm may not change the original skeleton');
  return {...originalRig,mesh,image:atlasImage,atlasImage,ownershipImage,entry:{...originalRig.entry,localMaterialCandidate:'courier-support-palm-r4'},workGrip:{...originalRig.workGrip,contacts:{...originalRig.workGrip?.contacts,R:supportPalm.contact}},supportPalm,workAnatomyAccepted:false};
 })().catch(error=>{cache.delete(originalRig);throw error;}));
 return cache.get(originalRig);
}

// Approach the task pose along the fixed-length joint arcs derived from its
// two IK endpoints. A straight hand lerp flared this artwork's near sleeve.
// The endpoint upper-arm rotation is the maximum throughout this transition.
export function applyCourierSupportPose(c,{reach=1,handle={x:-20,y:-96},support={x:2,y:-80},reset=true}={}){
 if(c.flip!==-1||!c.rig.supportPalm)throw Error('Supporting pose needs the mirrored courier palm material');
 if(reset)c.setTime(0);reach=Math.max(0,Math.min(1,reach));
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),rot=(v,a)=>({x:v.x*Math.cos(a)-v.y*Math.sin(a),y:v.x*Math.sin(a)+v.y*Math.cos(a)}),metrics={reach,palmError:0,maxShoulderDegrees:0,maxElbowDegrees:0,maxWristDifferenceDegrees:0,maxLengthError:0,arms:{}};
 for(const side of ['L','R']){
  const arm=c.arms[side],local=side==='L'?handle:support,target={x:c.origin.x+local.x/c.scale/c.flip,y:c.origin.y+local.y/c.scale};let endAngle=side==='R'?c.rig.supportPalm.flatHandAngleRadians:0,end;
  for(let k=0;k<16;k++){end=solveIK(arm.shoulder,sub(target,rot(arm.palmOffset,endAngle)),arm.l1,arm.l2,arm.pole);if(side==='L')endAngle=Math.atan2(end.ankle.y-end.knee.y,end.ankle.x-end.knee.x)-Math.atan2(arm.wrist.y-arm.elbow.y,arm.wrist.x-arm.elbow.x);}
  if(end.error*c.scale>.001)throw Error('Original courier arm cannot reach the support target');
  const u0=Math.atan2(arm.elbow.y-arm.shoulder.y,arm.elbow.x-arm.shoulder.x),l0=Math.atan2(arm.wrist.y-arm.elbow.y,arm.wrist.x-arm.elbow.x),u1=Math.atan2(end.knee.y-arm.shoulder.y,end.knee.x-arm.shoulder.x),l1=Math.atan2(end.ankle.y-end.knee.y,end.ankle.x-end.knee.x),u=u0+wrap(u1-u0)*reach,l=l0+wrap(l1-l0)*reach;
  const arcElbow={x:arm.shoulder.x+arm.l1*Math.cos(u),y:arm.shoulder.y+arm.l1*Math.sin(u)},arcWrist={x:arcElbow.x+arm.l2*Math.cos(l),y:arcElbow.y+arm.l2*Math.sin(l)},sol=solveIK(arm.shoulder,arcWrist,arm.l1,arm.l2,arm.pole),handAngle=endAngle*reach,hm=rigidAt(arm.wrist,sol.ankle,handAngle);
  for(const[name,m]of[['Arm_Upper_'+side,segmentMatrix(arm.shoulder,arm.elbow,arm.shoulder,sol.knee)],['Arm_Lower_'+side,segmentMatrix(arm.elbow,arm.wrist,sol.knee,sol.ankle)],['Hand_'+side,hm]])c.pose.matrices.set(m,c.a.bones[name].index*9);
  const palm=c.world(transform(hm,arm.palm)),wrist=c.world(sol.ankle),error=reach===1?Math.hypot(palm.x-local.x,palm.y-local.y):0,m={shoulderDegrees:Math.abs(wrap(u-u0))*180/Math.PI,elbowDegrees:sol.bend,wristDifferenceDegrees:Math.abs(wrap(handAngle-(l-l0)))*180/Math.PI,lengthError:Math.max(Math.abs(Math.hypot(sol.knee.x-arm.shoulder.x,sol.knee.y-arm.shoulder.y)-arm.l1),Math.abs(Math.hypot(sol.ankle.x-sol.knee.x,sol.ankle.y-sol.knee.y)-arm.l2))*c.scale,palmError:error};
  c.pose.joints['arm'+side]=[arm.shoulder,sol.knee,sol.ankle];c.hands[side]={...c.hands[side],palm,wrist,angle:handAngle*c.flip};metrics.arms[side]=m;metrics.palmError=Math.max(metrics.palmError,error);for(const[k,v]of[['maxShoulderDegrees','shoulderDegrees'],['maxElbowDegrees','elbowDegrees'],['maxWristDifferenceDegrees','wristDifferenceDegrees'],['maxLengthError','lengthError']])metrics[k]=Math.max(metrics[k],m[v]);
 }
 c.supportMetrics=metrics;return metrics;
}
