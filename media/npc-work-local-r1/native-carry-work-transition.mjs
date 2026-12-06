// Work-side bridge to the walking grip. All joint locations/lengths are the
// existing automatic anchors; the bucket and rigid palm share the same pose.
import {sub,solveIK,segmentMatrix,rigidAt,transform} from './assets/core/math.mjs?v=a5e6bf48df7cbeb4';
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),rot=(v,a)=>({x:v.x*Math.cos(a)-v.y*Math.sin(a),y:v.x*Math.sin(a)+v.y*Math.cos(a)});
// A* may stop within its normal arrival tolerance. Move the existing arm by
// that measured sub-pixel remainder; never snap the grounded bucket or feet.
export function applyWorkCarryCorrection(c,target){
 const side='L',a=c.arms[side],M=c.pose.matrices,bones=c.a.bones,upper=M.subarray(bones.Arm_Upper_L.index*9,bones.Arm_Upper_L.index*9+9),shoulder=transform(upper,a.shoulder),src={x:c.origin.x+target.x/c.scale/c.flip,y:c.origin.y+target.y/c.scale};let angle=c.hands.L.angle*c.flip,end;
 for(let i=0;i<24;i++){end=solveIK(shoulder,sub(src,rot(a.palmOffset,angle)),a.l1,a.l2,a.pole);angle=Math.atan2(end.ankle.y-end.knee.y,end.ankle.x-end.knee.x)-Math.atan2(a.wrist.y-a.elbow.y,a.wrist.x-a.elbow.x);}
 if(end.error*c.scale>.002)throw Error('Grounded pickup is outside the original arm reach');
 const hm=rigidAt(a.wrist,end.ankle,angle);for(const[name,m]of[['Arm_Upper_L',segmentMatrix(a.shoulder,a.elbow,shoulder,end.knee)],['Arm_Lower_L',segmentMatrix(a.elbow,a.wrist,end.knee,end.ankle)],['Hand_L',hm]])M.set(m,bones[name].index*9);
 const palm=c.world(transform(hm,a.palm));c.hands.L={...c.hands.L,palm,wrist:c.world(end.ankle),angle:angle*c.flip};c.pose.joints.armL=[shoulder,end.knee,end.ankle];return{physicalSide:'R',sourceSide:side,palmError:Math.hypot(palm.x-target.x,palm.y-target.y),elbowDegrees:end.bend};
}
export function applyWorkCarryTarget(c,target,blend=1){
 if(!Number.isFinite(target?.x)||!Number.isFinite(target?.y))throw Error('A validated shared grip target is required');
 if(c.flip!==-1)throw Error('Work carry bridge keeps the physical R hand in the mirrored source L');
 const side='L',a=c.arms[side],p={x:c.origin.x+target.x/c.scale/c.flip,y:c.origin.y+target.y/c.scale};let angle=0,end;
 for(let i=0;i<20;i++){end=solveIK(a.shoulder,sub(p,rot(a.palmOffset,angle)),a.l1,a.l2,a.pole);angle=Math.atan2(end.ankle.y-end.knee.y,end.ankle.x-end.knee.x)-Math.atan2(a.wrist.y-a.elbow.y,a.wrist.x-a.elbow.x);}
 if(end.error*c.scale>.002)throw Error('Shared carry target exceeds original work arm reach: '+end.error*c.scale);
 const u0=Math.atan2(a.elbow.y-a.shoulder.y,a.elbow.x-a.shoulder.x),l0=Math.atan2(a.wrist.y-a.elbow.y,a.wrist.x-a.elbow.x),du=wrap(Math.atan2(end.knee.y-a.shoulder.y,end.knee.x-a.shoulder.x)-u0),dl=wrap(Math.atan2(end.ankle.y-end.knee.y,end.ankle.x-end.knee.x)-l0),q=Math.max(0,Math.min(1,blend)),u=u0+du*q,l=l0+dl*q,k={x:a.shoulder.x+a.l1*Math.cos(u),y:a.shoulder.y+a.l1*Math.sin(u)},w={x:k.x+a.l2*Math.cos(l),y:k.y+a.l2*Math.sin(l)},hm=rigidAt(a.wrist,w,angle*q);
 for(const[name,m]of[['Arm_Upper_L',segmentMatrix(a.shoulder,a.elbow,a.shoulder,k)],['Arm_Lower_L',segmentMatrix(a.elbow,a.wrist,k,w)],['Hand_L',hm]])c.pose.matrices.set(m,c.a.bones[name].index*9);
 const palm=c.world(transform(hm,a.palm));c.hands.L={...c.hands.L,palm,wrist:c.world(w),angle:angle*q*c.flip};c.pose.joints.armL=[a.shoulder,k,w];
 return {target,blend:q,physicalSide:'R',sourceSide:'L',shoulderDegrees:Math.abs(du*q)*180/Math.PI,elbowDegrees:end.bend,palmError:q===1?Math.hypot(palm.x-target.x,palm.y-target.y):0};
}
