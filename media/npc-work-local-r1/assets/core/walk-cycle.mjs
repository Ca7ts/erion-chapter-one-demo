import {vec,add,sub,mul,dot,cross,length,unit,p,clamp,smooth,identity,rigidAt,transform,segmentMatrix,rotate3,solveIK} from './math.mjs?v=a5e6bf48df7cbeb4';
import {SpriteWalkCycle} from './side-walk-cycle.mjs?v=a5e6bf48df7cbeb4';
const S=.42,C=Math.sqrt(1-S*S),DOWN=vec(0,C,S),GROUND=vec(0,S,-C),SIDES=['L','R'],TAU=Math.PI*2,rad=d=>d*Math.PI/180;
const mix=(a,b,t)=>add(mul(a,1-t),mul(b,t));
const hermite=(a,b,va,vb,t)=>a*(2*t**3-3*t*t+1)+b*(-2*t**3+3*t*t)+va*(t**3-2*t*t+t)+vb*(t**3-t*t);
const calibrated=new WeakMap();
function cloneCycle(source){
 const copy=Object.assign(Object.create(Object.getPrototypeOf(source)),source);
 copy.actor=vec(0,0);copy.offset=vec(0,0);copy.pose={origin:source.origin,flip:source.flip,matrices:new Float32Array(24*9),joints:{}};
 copy.setPhase(0);return copy;
}
function restLeg(leg,hint){
 const hip=p(leg.hip),knee=p(leg.knee),ankle=p(leg.ankle),points=hint?.worldPoints;
 knee.z=(knee.y-hip.y)*S/C;ankle.z=(ankle.y-hip.y)*S/C;
 if(points){let z=0;for(const [a,b,A,B] of [['hip','knee',hip,knee],['knee','ankle',knee,ankle]]){
  const wa=points[a],wb=points[b],pixels=Math.hypot(B.x-A.x,B.y-A.y),projected=Math.hypot(wb[0]-wa[0],wb[1]-wa[1]);
  const dz=projected>1e-5?(wb[2]-wa[2])*pixels/projected:0,max=pixels*Math.sqrt(1.08**2-1);z+=clamp(dz,-max,max);B.z+=z;
 }}
 const axis=unit(sub(ankle,hip)),perp=sub(sub(knee,hip),mul(axis,dot(sub(knee,hip),axis)));
 return {hip,knee,ankle,l1:length(sub(knee,hip)),l2:length(sub(ankle,knee)),pole:unit(perp)};
}
// Per-view, projected 2.5D motion. Original detected joints and art are retained;
// inferred depth supports foreshortening, not a claim of recovered 3D anatomy.
class ProjectedCycle {
 constructor(rig,{sector,mirror,height=134,speed=height*.416,strideRatio=.20}){
  this.rig=rig;this.a=rig.anchors;this.height=height;this.speed=speed;this.flip=mirror;this.sector=sector;
  this.scale=height/this.a.sourceAlphaBBox.height;this.origin=vec(this.a.pelvis[0],this.a.groundY);this.actor=vec(0,0);this.offset=vec(0,0);
  this.forward=unit(add(vec(sector.x/mirror,0),mul(GROUND,sector.y/S)));
  this.strideRatio=strideRatio;this.projection=Math.hypot(this.forward.x,this.forward.y);this.stepLength=height*strideRatio*this.projection;this.cycleDistance=2*this.stepLength;
  this.duration=height*.52/speed;this.stanceFraction=.55;this.legs={};this.arms={};
  this.pose={origin:this.origin,flip:mirror,matrices:new Float32Array(24*9),joints:{}};
  for(const side of SIDES){const l=this.a.legs[side],a=this.a.arms[side];this.legs[side]=restLeg(l,rig.depth?.legs?.[side]);
   const upper=sub(p(a.elbow),p(a.shoulder)),lower=sub(p(a.wrist),p(a.elbow));upper.z=upper.y*S/C;lower.z=lower.y*S/C;
   this.arms[side]={shoulder:p(a.shoulder),upper,lower,l1:length(upper),l2:length(lower)};
  }
  const mid=mul(add(p(this.a.legs.L.sole.center),p(this.a.legs.R.sole.center)),.5),screenForward=vec(this.forward.x,this.forward.y);
  this.neutral={};for(const side of SIDES)this.neutral[side]=-dot(sub(p(this.a.legs[side].sole.center),mid),screenForward)/(this.projection**2);
  // A single reachable support baseline per cycle prevents crouch/stand pulses.
  // Calibrate the track along the existing ground plane, never lengthen bones.
  this.trackShift=0;const N=256,feet=Array.from({length:N},(_,i)=>SIDES.map(s=>this.footAt(s,i/N)));
  const required=(i,shift)=>{
   let drop=0;const angle=rad(.3)*Math.sin(TAU*i/N),M=rigidAt(p(this.a.pelvis),p(this.a.pelvis),angle);
   for(let j=0;j<2;j++){const r=this.legs[SIDES[j]],hip=transform(M,r.hip);hip.z=r.hip.z;
    const target=add(feet[i][j].ankle3,mul(this.forward,shift)),d=sub(target,hip),along=dot(d,DOWN),across=Math.max(0,dot(d,d)-along*along),reach=(r.l1+r.l2)*.9999;
    if(across>=reach*reach)return Infinity;drop=Math.max(drop,along-Math.sqrt(reach*reach-across));
   }return drop;
  };
  const worst=s=>Math.max(...feet.map((_,i)=>required(i,s)));let lo=-height*.12/this.scale,hi=height*.12/this.scale;
  for(let i=0;i<26;i++){const x=lo+(hi-lo)/3,y=hi-(hi-lo)/3;if(worst(x)<worst(y))hi=y;else lo=x;}
  this.trackShift=(lo+hi)*.5;
  const raw=feet.map((_,i)=>required(i,this.trackShift)),bob=i=>height*.0025/this.scale/C*(1+Math.cos(TAU*2*i/N));
  if(raw.some(v=>!Number.isFinite(v)))throw Error('Original legs cannot reach the requested step');
  this.supportBaseline=Math.max(0,...raw.map((x,i)=>x-bob(i)))+.025/this.scale/C;
  this.supportTable=raw.map((_,i)=>this.supportBaseline+bob(i));this.setPhase(0);
 }
 footAt(side,phase){
  const offset=side==='L'?0:.5,absolute=phase+offset,n=Math.floor(absolute),q=absolute-n,st=this.stanceFraction;
  const l=this.a.legs[side],r=this.legs[side],stride=this.height*this.strideRatio*2/this.scale,advance=this.height*this.strideRatio*.5/this.scale;
  let travel=advance+(n-offset-phase)*stride,lift=0,pitch=0,state,pivot,swingCarry=vec(0,0);
  if(q<.12){state='heel-loading';pivot='heel';pitch=-rad(12)*(1-smooth(q/.12));}
  else if(q<.40){state='flat-support';pivot='sole';}
  else if(q<st){state='toe-push';pivot='toe';pitch=rad(16)*smooth((q-.40)/(st-.40));}
  else{const t=(q-st)/(1-st);travel=hermite(advance-st*stride,advance,-stride*(1-st),-stride*(1-st),t);
   lift=this.height*.018/this.scale/C*Math.sin(Math.PI*t)**2;pitch=rad(16)+rad(-28)*smooth(t);state='swing';pivot=null;
   // Release from the actual toe-pivoted heel, not the unrotated heel. This
   // closes the internal toe-off boundary, including diagonal/rear shoes.
   const v=sub(p(l.sole.toe),p(l.sole.heel)),a=rad(16)*this.forward.x;
   const off=sub(v,vec(v.x*Math.cos(a)-v.y*Math.sin(a),v.x*Math.sin(a)+v.y*Math.cos(a)));
   swingCarry=mul(vec(off.x,off.y,off.y*S/C),1-smooth(t));}
  const delta=add(add(mul(this.forward,travel+this.neutral[side]+this.trackShift),mul(DOWN,-lift)),swingCarry);
  // Rigid projected shoe roll. Frontal foreshortened views have less visible
  // rotation; the same heel-loading/flat/toe-push contact timing is retained.
  const angle=pitch*this.forward.x,sourcePivot=p(pivot==='toe'?l.sole.toe:l.sole.heel),targetPivot=add(sourcePivot,delta),matrix=rigidAt(sourcePivot,targetPivot,angle);
  const ankle=transform(matrix,p(l.ankle)),roll=sub(ankle,add(p(l.ankle),delta)),ankle3=add(r.ankle,add(delta,vec(roll.x,roll.y,roll.y*S/C)));
  const heel=transform(matrix,p(l.sole.heel)),toe=transform(matrix,p(l.sole.toe));
  return {side,phase:q,state,pivot,angle,heel,toe,ankle,ankle3,matrix,lift:lift*C*this.scale};
 }
 setPhase(phase){
  this.phase=phase;this.actor=vec(this.sector.x*phase*this.cycleDistance,this.sector.y*phase*this.cycleDistance);
  const c=phase-Math.floor(phase),i=c*this.supportTable.length,k=Math.floor(i),t=i-k,drop=this.supportTable[k]*(1-t)+this.supportTable[(k+1)%this.supportTable.length]*t,body=mul(DOWN,drop);
  const matrices=this.pose.matrices;for(let n=0;n<24;n++)matrices.set(identity(),n*9);const set=(name,M)=>{if(this.a.bones[name])matrices.set(M,this.a.bones[name].index*9);};
  const pelvisAngle=rad(.3)*Math.sin(TAU*c),torsoAngle=rad(.5)*Math.sin(TAU*c),pelvis=rigidAt(p(this.a.pelvis),add(p(this.a.pelvis),body),pelvisAngle),root=p(this.a.bones.Torso.head),torso=rigidAt(root,transform(pelvis,root),torsoAngle);
  for(const b of ['Root','Pelvis'])set(b,pelvis);for(const b of ['Torso','Neck','Head','Clavicle_L','Clavicle_R'])set(b,torso);
  const joints={},modelJoints={},feet={},residuals={},boneErrors={},elbowDegrees={};
  for(const side of SIDES){const leg=this.a.legs[side],r=this.legs[side],f=feet[side]=this.footAt(side,phase),hip=transform(pelvis,r.hip);hip.z=r.hip.z+body.z;
   const ik=solveIK(hip,f.ankle3,r.l1,r.l2,unit(mix(r.pole,this.forward,.72)));modelJoints['leg'+side]=[hip,ik.knee,ik.ankle];joints['leg'+side]=[hip,ik.knee,ik.ankle].map(v=>vec(v.x,v.y));
   set('Leg_Upper_'+side,segmentMatrix(p(leg.hip),p(leg.knee),hip,ik.knee));set('Leg_Lower_'+side,segmentMatrix(p(leg.knee),p(leg.ankle),ik.knee,ik.ankle));set('Foot_'+side,f.matrix);
   residuals[side]=ik.error*this.scale;boneErrors[side]=Math.max(Math.abs(length(sub(ik.knee,hip))-r.l1),Math.abs(length(sub(ik.ankle,ik.knee))-r.l2))*this.scale;
   const a=this.a.arms[side],source=this.arms[side],shoulder=transform(torso,p(a.shoulder));shoulder.z=body.z;
   // Whole arm follows a 45-degree pendulum in this view's forward plane.
   // Preserve the detected relaxed elbow, rather than force a 90-degree bend.
   const axis=unit(cross(DOWN,this.forward)),angle=-rad(22.5)*Math.cos(TAU*(c+(side==='L'?0:.5))),upper=rotate3(rotate3(source.upper,vec(0,0,1),torsoAngle),axis,angle),lower=rotate3(rotate3(source.lower,vec(0,0,1),torsoAngle),axis,angle);
   const elbow=add(shoulder,upper),wrist=add(elbow,lower),wa=Math.atan2(lower.y,lower.x)-Math.atan2(source.lower.y,source.lower.x);
   set('Arm_Upper_'+side,segmentMatrix(p(a.shoulder),p(a.elbow),shoulder,elbow));set('Arm_Lower_'+side,segmentMatrix(p(a.elbow),p(a.wrist),elbow,wrist));set('Hand_'+side,rigidAt(p(a.wrist),wrist,wa));joints['arm'+side]=[shoulder,elbow,wrist];
   elbowDegrees[side]=180-Math.acos(clamp(dot(unit(upper),unit(lower)),-1,1))*180/Math.PI;
  }
  Object.assign(this.pose,{joints,modelJoints,feet,pelvisAngle,torsoAngle,flip:this.flip,sector:this.sector.id,moving:true,origin:this.origin});
  this.metrics={elbowDegrees,boneErrors,ikResiduals:residuals,bodyDropWorld:drop*C*this.scale,bobWorld:(drop-this.supportBaseline)*C*this.scale,supportBaselineWorld:this.supportBaseline*C*this.scale,trackShiftWorld:this.trackShift*this.scale,armSwingTotalDegrees:45};return this.pose;
 }
}
export class FullViewCycle {
 constructor(rig,{sector,mirror=1,height=134,speed=height*.416}={}){
  this.rig=rig;this.sector=sector;this.flip=mirror;this.height=height;this.speed=speed;
  const key=[sector.id,mirror,height,speed].join(':'),cache=calibrated.get(rig)||new Map();calibrated.set(rig,cache);
  this.inner=cache.has(key)?cloneCycle(cache.get(key)):(sector.view==='side'?new SpriteWalkCycle(rig,{height,speed}):new ProjectedCycle(rig,{sector,mirror,height,speed}));
  if(!cache.has(key)&&sector.view!=='side'){
   // If this source view's projected stance needs a crouch to reach, shorten
   // the stride slightly. Never lower the body farther or stretch the legs.
   while(Math.max(...this.inner.supportTable)*C*this.inner.scale>height*.035&&this.inner.strideRatio>.12)
    this.inner=new ProjectedCycle(rig,{sector,mirror,height,speed,strideRatio:this.inner.strideRatio-.01});
   if(Math.max(...this.inner.supportTable)*C*this.inner.scale>height*.035)throw Error('Source view needs further posture review');
  }
  if(!cache.has(key))cache.set(key,this.inner);
  this.a=rig.anchors;this.scale=this.inner.scale;this.origin=this.inner.origin;this.duration=this.inner.duration;this.cycleDistance=this.inner.cycleDistance;this.stepLength=this.inner.stepLength;this.stanceFraction=.55;this.offset=vec(0,0);this.actor=vec(0,0);this.setPhase(0);
 }
 setPhase(phase){
  if(!Number.isFinite(phase))throw Error('Finite phase required');this.phase=phase;this.inner.setPhase(phase+(this.flip<0?.5:0));this.pose=this.inner.pose;this.pose.flip=this.flip;this.pose.sector=this.sector.id;
  this.actor=vec(this.sector.x*phase*this.cycleDistance,this.sector.y*phase*this.cycleDistance);this.metrics=this.inner.metrics;
  for(const side of SIDES){const f=this.pose.feet[side];f.physicalSide=this.flip<0?(side==='L'?'R':'L'):side;
   const world=q=>vec(this.actor.x+this.offset.x+(q.x-this.origin.x)*this.scale*this.flip,this.actor.y+this.offset.y+(q.y-this.origin.y)*this.scale);
   f.worldHeel=world(f.heel);f.worldToe=world(f.toe);f.position=f.pivot==='toe'?f.worldToe:f.worldHeel;
  }return this.pose;
 }
 alignSupport(previous){
  const old=Object.values(previous.pose.feet).filter(f=>f.phase<.55).sort((a,b)=>a.phase-b.phase)[0]||previous.pose.feet.L,side=old.physicalSide;
  const foot=Object.values(this.pose.feet).find(f=>f.physicalSide===side),before={...old.position},now=foot.position;
  this.offset=add(this.offset,sub(before,now));this.setPhase(this.phase);
  const after=Object.values(this.pose.feet).find(f=>f.physicalSide===side).position;
  this.transition={from:previous.sector.id,to:this.sector.id,physicalSupport:side,phase:this.phase,supportDrift:Math.hypot(after.x-before.x,after.y-before.y),discreteSourceView:true};return this.transition;
 }
 snapshot(){return {phase:this.phase,sector:this.sector.id,view:this.sector.view,flip:this.flip,duration:this.duration,stepLength:this.stepLength,stepHeightRatio:this.stepLength/this.height,cycleDistance:this.cycleDistance,stanceFraction:.55,metrics:this.metrics,feet:this.pose.feet,actor:this.actor,offset:this.offset,transition:this.transition||null,visualAccepted:false,gameIntegrated:false};}
}
