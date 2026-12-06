// Local work-motion review only. Uses the approved R16 automatic anchors and
// unchanged mesh weights. This does not turn painted open fingers into a grip.
import {vec,add,sub,mul,dot,length,unit,p,clamp,smooth,identity,rigidAt,transform,segmentMatrix,solveIK} from './core/math.mjs?v=a5e6bf48df7cbeb4';
import {FullViewCycle} from './core/walk-cycle.mjs?v=a5e6bf48df7cbeb4';
import {sectorById} from './core/view-sectors.mjs?v=a5e6bf48df7cbeb4';
import {MovementGait} from './movement-gait.mjs?v=a5e6bf48df7cbeb4';

const TAU=Math.PI*2, SIDES=['L','R'], rad=x=>x*Math.PI/180, deg=x=>x*180/Math.PI;
const rotate=(v,a)=>vec(v.x*Math.cos(a)-v.y*Math.sin(a),v.x*Math.sin(a)+v.y*Math.cos(a));
const len=v=>Math.hypot(v.x,v.y), angle=v=>Math.atan2(v.y,v.x);
const angleDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const stage=(until,label)=>({until,label});
export const WORK_PROFILES=[
 {id:'draw-water',label:'打水',role:'courier',sector:'SE',duration:5.8,tool:'well-rope',hands:['L'],tip:[0,.14],contactPhase:.62,requiresGripArtwork:true,stages:[stage(.08,'抬手抓高處繩端'),stage(.33,'第一次下拉'),stage(.59,'第二次下拉'),stage(.84,'第三次下拉'),stage(1,'固定繩端・水桶提起')],limitation:'三次短程向下拉自由繩端，桶反向上升；回手換握依井的止回機構固定繩長，手指換握仍待素材審查。'},
 {id:'carry-water',label:'提水',role:'courier',sector:'SE',duration:5.5,tool:'water-bucket',hands:['L'],tip:[0,.085],contactPhase:.52,requiresGripArtwork:true,stages:[stage(.25,'握穩提把'),stage(.52,'單手起提'),stage(.75,'持水停留'),stage(1,'緩慢放回')],limitation:'原地小幅起提與穩持；提桶行走尚未接入，閉合握把手指需審圖。'},
 {id:'water-flowers',label:'澆花',role:'herbalist',sector:'SE',duration:6,tool:'watering-can',hands:['L'],tip:[.11,.025],contactPhase:.6,requiresGripArtwork:true,stages:[stage(.23,'向花盆移近'),stage(.43,'傾斜水壺'),stage(.73,'持續澆水'),stage(1,'扶正收回')],limitation:'先驗低位小角度傾壺；原手掌未閉合，不宣稱握柄美術完成。'},
 {id:'forge',label:'打鐵',role:'blacksmith',sector:'SE',duration:3.8,tool:'hammer',hands:['L','R'],tip:[.095,-.055],contactPhase:.53,requiresGripArtwork:true,requiresDedicatedRig:true,assetStatus:'original-blacksmith-candidate-review',stages:[stage(.34,'低位提鎚'),stage(.53,'小幅落鎚'),stage(.55,'接觸定格'),stage(.66,'輕微回彈'),stage(1,'收招回位')],limitation:'原鐵匠雙手低位小敲試作，提鎚弧約11°；未完成舊要求的雙手過頭大幅揮鎚，放大動作需另行審查。'},
 {id:'mill',label:'磨坊',role:'stoneworker',sector:'SE',duration:5.2,tool:'mill-crossbar',hands:['L'],tip:[.065,.055],contactPhase:.5,requiresGripArtwork:true,stages:[stage(.25,'握柄推進'),stage(.5,'沿固定磨軸施力'),stage(.75,'小弧回轉'),stage(1,'銜接下一次推磨')],limitation:'依現有磨盤單旋柄做固定軸小弧推磨；不以靜止站位假裝整圈繞磨行走。'},
 {id:'sow',label:'播種',role:'herbalist',sector:'SE',duration:4.8,tool:'seed-hand',hands:['L'],tip:[.025,.015],contactPhase:.6,requiresGripArtwork:false,stages:[stage(.24,'持種準備'),stage(.6,'展臂撒種'),stage(.73,'撒下種子'),stage(1,'收手準備')],limitation:'本輪從已持種開始，做低位原地撒種；未接觸地面種子袋或碗，未做蹲身取種、分指、完整開掌或挖土。'},
 {id:'dry-herbs',label:'曬草藥',role:'herbalist',sector:'SE',duration:6.2,tool:'herb-bundle',hands:['L'],tip:[.045,.015],contactPhase:.62,requiresGripArtwork:true,stages:[stage(.26,'拿起一束草藥'),stage(.62,'向曬架送出'),stage(.78,'放置並整理'),stage(1,'收手回位')],limitation:'先驗單手取束並放上曬架；分指捆束、掛繩動作仍需局部手掌素材。'}
];
export const getWorkProfile=id=>{const result=WORK_PROFILES.find(x=>x.id===id);if(!result)throw Error('Unknown work profile: '+id);return result;};

function ramp(t,a,b){return smooth((t-a)/(b-a));}
function pulse(t,a,b,c,d){return ramp(t,a,b)*(1-ramp(t,c,d));}
function waterHaul(q){
 const count=3,start=.08,end=.84;
 if(q<start)return {hand:-ramp(q,0,start),lift:0,stroke:0,regrip:true,pulling:false};
 if(q>=end)return {hand:0,lift:count,stroke:count,regrip:false,pulling:false};
 const progress=(q-start)/(end-start)*count,index=Math.min(count-1,Math.floor(progress)),local=progress-index,pull=ramp(local,.05,.62),regrip=index<count-1?ramp(local,.72,1):0;
 return {hand:-(1-pull)-regrip,lift:index+pull,stroke:index+1,regrip:local>.72&&index<count-1,pulling:local>=.05&&local<=.62};
}
// Dimensionless task-space motion, not hand-authored joint positions. The
// original shoulders/elbows/wrists and all bone lengths come only from anchors.
function motion(id,q,duration,height=134,gain=1){
 let x=0,y=0,turn=0,lean=0,active=false,contact=false;
 if(id==='draw-water'){const h=waterHaul(q);x=-.003*(-h.hand);y=.032*h.hand;turn=-2*(-h.hand);lean=.6*(1+h.hand);active=h.pulling;}
 if(id==='carry-water'){const lift=pulse(q,.15,.5,.75,1);y=-.021*lift;x=.003*lift;turn=1.2*Math.sin(TAU*q)*lift;lean=-.7*lift;active=lift>.98;}
 if(id==='water-flowers'){const reach=pulse(q,0,.23,.76,1),pour=pulse(q,.23,.43,.7,.85);x=.020*reach;y=-.019*reach;turn=12*pour;lean=1.0*reach;active=pour>.8;}
 if(id==='forge'){
  const impact=.53,recoilEnd=.66;
  const lift=q<.34?ramp(q,0,.34):q<impact?1-ramp(q,.34,impact):0;
  const bounce=q>=impact&&q<recoilEnd?Math.sin(Math.PI*(q-impact)/(recoilEnd-impact))**2:0;
  y=-.034*lift-.004*bounce;turn=-11*lift-2*bounce;x=-.006*lift;lean=-.75*lift+.75*pulse(q,.42,impact,.67,1);
  // The shared pose clock inserts the 2/60s hold at impact below.
 }
 if(id==='mill'){
  // Measured on the existing prop: grip-to-axis [-16.685,-14.915]
  // world px at its reviewed 47x39.25 size, with .55 ground projection.
  const rx=-16.685,ry=-14.915,projection=.55,radius=Math.hypot(rx,ry/projection),theta0=Math.atan2(ry/projection,rx),d=rad(5)*Math.sin(TAU*q)*gain;
  x=radius*(Math.cos(theta0+d)-Math.cos(theta0))/height/gain;y=radius*projection*(Math.sin(theta0+d)-Math.sin(theta0))/height/gain;turn=0;lean=.7*Math.sin(TAU*q);active=true;
 }
 if(id==='sow'){const sweep=pulse(q,.22,.6,.73,1),take=pulse(q,0,.2,.2,.36);x=.029*sweep-.006*take;y=-.014*sweep-.008*take;turn=-4*sweep;lean=1.1*sweep;active=q>.53&&q<.73;}
 if(id==='dry-herbs'){const lift=pulse(q,.04,.26,.78,1),reach=pulse(q,.26,.62,.78,1);x=.017*reach;y=-.021*lift;turn=-2*reach;lean=1.0*reach;active=q>.62&&q<.78;}
 return {x,y,turn:rad(turn),lean:rad(lean),active,contact};
}

export function createWorkCycle(rig,profileId,options={}){return (typeof profileId==='string'?profileId:profileId.id)==='carry-water'&&options.transport!==false?new CarryTransportCycle(rig,options):new WorkCycle(rig,profileId,options);}
export class WorkCycle {
 constructor(rig,profileId,{height=134,origin=vec(0,0),mirror=1,target=null,amplitude=1,sector=null}={}){
  if(rig?.anchors?.manualJointCoordinates!==false)throw Error('Existing automatic skeleton anchors are required');
  if(rig.r16View&&!['side','front-diagonal'].includes(rig.r16View))throw Error('Work review requires a side or front-diagonal source rig');
  if(!Number.isFinite(height)||height<=0)throw Error('Positive height required');
  this.rig=rig;this.a=rig.anchors;this.profile=typeof profileId==='string'?getWorkProfile(profileId):profileId;
  if(this.profile.requiresDedicatedRig&&(rig.workRole||rig.r16Role)!=='blacksmith')throw Error('Forge requires the original blacksmith rig; another NPC may not replace the character');
  this.sector=sector||this.profile.sector;
  this.duration=this.profile.duration;this.height=height;this.scale=height/this.a.sourceAlphaBBox.height;
  this.origin=vec(this.a.pelvis[0],this.a.groundY);this.actor=vec(origin.x||0,origin.y||0);this.offset=vec(0,0);this.flip=mirror<0?-1:1;
  this.pose={origin:this.origin,flip:this.flip,matrices:new Float32Array(24*9),joints:{}};
  this.arms={};this.legs={};this.amplitude=clamp(amplitude,.05,1);this._targetShift=vec(0,0);
  for(const side of SIDES){const a=this.a.arms[side],l=this.a.legs[side];
   const shoulder=p(a.shoulder),elbow=p(a.elbow),wrist=p(a.wrist),palm=p(a.palm);
   const armAxis=unit(sub(wrist,shoulder)),pole=sub(sub(elbow,shoulder),mul(armAxis,dot(sub(elbow,shoulder),armAxis)));
   const grip=rig.workGrip?.contacts?.[side],contact=grip?p(Array.isArray(grip)?grip:[grip.x,grip.y]):palm;
   this.arms[side]={shoulder,elbow,wrist,palm:contact,originalPalm:palm,l1:len(sub(elbow,shoulder)),l2:len(sub(wrist,elbow)),pole:len(pole)>1e-6?unit(pole):vec(-1,0),palmOffset:sub(contact,wrist)};
   const hip=p(l.hip),knee=p(l.knee),ankle=p(l.ankle),axis=unit(sub(ankle,hip)),poleLeg=sub(sub(knee,hip),mul(axis,dot(sub(knee,hip),axis)));
   this.legs[side]={hip,knee,ankle,l1:len(sub(knee,hip)),l2:len(sub(ankle,knee)),pole:len(poleLeg)>1e-6?unit(poleLeg):vec(l.kneeBendSign||1,0)};
  }
  this.toolOrigin=this.profile.hands.length===2?mul(add(this.arms.L.palm,this.arms.R.palm),.5):this.arms[this.profile.hands[0]].palm;
  const gripDelta=sub(this.arms.L.palm,this.arms.R.palm);this._forgeLevel=this.profile.id==='forge'?-angle(vec(Math.abs(gripDelta.x),gripDelta.x>=0?gripDelta.y:-gripDelta.y)):0;
  this.gripLocal=Object.fromEntries(this.profile.hands.map(s=>[s,sub(this.arms[s].palm,this.toolOrigin)]));
  this.tipLocal=vec(this.profile.tip[0]*height/this.scale,this.profile.tip[1]*height/this.scale);
  if(target){const neutral=add(this.toolOrigin,rotate(this.tipLocal,this._forgeLevel)),src=vec(this.origin.x+(target.x-this.actor.x)/this.scale/this.flip,this.origin.y+(target.y-this.actor.y)/this.scale);this._targetShift=sub(src,neutral);}
  // Reduce only task excursion when the source's fixed-length arm cannot reach.
  // Never alter the original joints, scale a limb, or silently move the prop.
  let viable=false;
  for(let attempt=0;attempt<12;attempt++){
   let worst=0;
   for(let i=0;i<=240;i++){this.setTime(this.duration*i/240);worst=Math.max(worst,this.metrics.ikErrorWorld,this.metrics.maxShoulderDeltaDegrees>38?1:0,this.metrics.maxWristDeltaDegrees>55?1:0,this.metrics.maxElbowFlexionDegrees>145?1:0);}
   if(worst<.002){viable=true;break;}this.amplitude*=.82;
  }
  if(!viable)throw Error('Work target exceeds this unchanged source rig; reposition the workstation or supply reviewed pose art');
  this.setTime(0);
 }
 world(v){return vec(this.actor.x+this.offset.x+(v.x-this.origin.x)*this.scale*this.flip,this.actor.y+this.offset.y+(v.y-this.origin.y)*this.scale);}
 setPhase(phase){return this.setTime(phase*this.duration);}
 setTime(time){
  if(!Number.isFinite(time))throw Error('Finite time required');this.time=time;this.phase=((time/this.duration)%1+1)%1;
  let q=this.phase,held=false;
  if(this.profile.id==='forge'){
   const impact=.53,hold=2/60/this.duration;
   held=q>=impact&&q<impact+hold;
   if(held)q=impact;
   else if(q>=impact+hold)q=impact+(q-impact-hold)*(1-impact)/(1-impact-hold);
  }
  const M=this.pose.matrices;for(let n=0;n<24;n++)M.set(identity(),9*n);
  const set=(name,value)=>{const b=this.a.bones[name];if(b)M.set(value,9*b.index);};
  const gain=this.amplitude,m=motion(this.profile.id,q,this.duration,this.height,gain);
  if(this.profile.id==='forge'){m.contact=held;m.active=held;}
  const pelvis=p(this.a.pelvis),drop=this.height*.0007/this.scale*Math.sin(Math.PI*q)**2*gain;
  const pelvisM=rigidAt(pelvis,add(pelvis,vec(0,drop)),0),torsoM=rigidAt(pelvis,add(pelvis,vec(0,drop)),m.lean*gain);
  set('Root',pelvisM);set('Pelvis',pelvisM);for(const n of ['Torso','Clavicle_L','Clavicle_R','Neck','Head'])set(n,torsoM);
  const toolPosition=add(add(this.toolOrigin,this._targetShift),vec(m.x*this.height/this.scale*gain,m.y*this.height/this.scale*gain));
  const toolAngle=m.turn*gain+this._forgeLevel*pulse(q,.34,.53,.66,1),toolMatrix=rigidAt(this.toolOrigin,toolPosition,toolAngle),grips={};
  for(const s of this.profile.hands)grips[s]=transform(toolMatrix,this.arms[s].palm);
  const joints={},feet={},hands={},boneErrors={},gripErrors={},elbowFlexions={},shoulderDeltas={},wristDeltas={};let ikError=0;
  for(const side of SIDES){
   const l=this.legs[side],hip=transform(pelvisM,l.hip),leg=solveIK(hip,l.ankle,l.l1,l.l2,l.pole);
   joints['leg'+side]=[hip,leg.knee,leg.ankle];set('Leg_Upper_'+side,segmentMatrix(l.hip,l.knee,hip,leg.knee));set('Leg_Lower_'+side,segmentMatrix(l.knee,l.ankle,leg.knee,leg.ankle));set('Foot_'+side,identity());
   feet[side]={side,physicalSide:this.flip<0?(side==='L'?'R':'L'):side,heel:p(this.a.legs[side].sole.heel),toe:p(this.a.legs[side].sole.toe),ankle:l.ankle,matrix:identity(),pivot:'sole',state:'flat-support',worldHeel:this.world(p(this.a.legs[side].sole.heel)),worldToe:this.world(p(this.a.legs[side].sole.toe))};
   boneErrors['leg'+side]=Math.max(Math.abs(len(sub(leg.knee,hip))-l.l1),Math.abs(len(sub(leg.ankle,leg.knee))-l.l2))*this.scale;ikError=Math.max(ikError,leg.error*this.scale);
   const a=this.arms[side],shoulder=transform(torsoM,a.shoulder),active=!!grips[side],handAngle=active?toolAngle:m.lean*gain;
   const palm=active?grips[side]:transform(torsoM,a.palm),wristTarget=sub(palm,rotate(a.palmOffset,handAngle)),arm=solveIK(shoulder,wristTarget,a.l1,a.l2,rotate(a.pole,m.lean*gain));
   set('Arm_Upper_'+side,segmentMatrix(a.shoulder,a.elbow,shoulder,arm.knee));set('Arm_Lower_'+side,segmentMatrix(a.elbow,a.wrist,arm.knee,arm.ankle));const handM=rigidAt(a.wrist,arm.ankle,handAngle);set('Hand_'+side,handM);
   const actualPalm=transform(handM,a.palm);joints['arm'+side]=[shoulder,arm.knee,arm.ankle];hands[side]={palm:this.world(actualPalm),wrist:this.world(arm.ankle),sourcePalm:actualPalm,active,angle:handAngle*this.flip};
   gripErrors[side]=active?len(sub(actualPalm,grips[side]))*this.scale:0;
   boneErrors['arm'+side]=Math.max(Math.abs(len(sub(arm.knee,shoulder))-a.l1),Math.abs(len(sub(arm.ankle,arm.knee))-a.l2))*this.scale;
   ikError=Math.max(ikError,arm.error*this.scale);elbowFlexions[side]=arm.bend;
   shoulderDeltas[side]=Math.abs(deg(angleDelta(angle(sub(arm.knee,shoulder)),angle(sub(a.elbow,a.shoulder))+m.lean*gain)));
   wristDeltas[side]=Math.abs(deg(angleDelta(handAngle,angle(sub(arm.ankle,arm.knee))-angle(sub(a.wrist,a.elbow)))));
  }
  const tip=transform(toolMatrix,add(this.toolOrigin,this.tipLocal)),neutralTip=add(add(this.toolOrigin,this._targetShift),rotate(this.tipLocal,this._forgeLevel));
  this.tool={id:this.profile.tool,position:this.world(toolPosition),angle:toolAngle*this.flip,sourceAngle:toolAngle,grips:Object.fromEntries(Object.entries(grips).map(([s,v])=>[s,this.world(v)])),tip:this.world(tip),contactTarget:this.world(neutralTip),active:m.active,contact:m.contact,matrix:toolMatrix,attached:q>.04&&q<.96,objectState:q<=.04?'resting-at-workstation':q>=.96?'returned-to-workstation':'held',requiresGripArtwork:this.profile.requiresGripArtwork};
  if(this.profile.id==='mill'){
   const projection=.55,rx=-16.685,ry=-14.915;
   Object.assign(this.tool,{attached:true,objectState:'pushing-fixed-crank',pivot:this.world(add(add(this.toolOrigin,this._targetShift),vec(-rx/this.scale,-ry/this.scale))),orbitRadius:Math.hypot(rx,ry/projection),orbitProjection:projection,orbitStartAngle:Math.atan2(ry/projection,rx),orbitAngle:rad(5)*Math.sin(TAU*q)*gain});
  }
  if(this.profile.id==='forge'){this.tool.attached=true;this.tool.objectState=m.contact?'hammer-contact':'held';}
  if(this.profile.id==='draw-water'){
   const h=waterHaul(q),step=.032*this.height*gain;
   this.tool.haul={stroke:h.stroke,count:3,totalLift:h.lift*step,handTravel:h.hand*step,regrip:h.regrip,pulling:h.pulling,bucketDirection:'up',freeRopeDirection:'down',requiresRopeStop:true,bucketOpacity:1-ramp(q,.93,1)};
   this.tool.objectState=h.pulling?'pulling-rope-down':h.regrip?'regrip-with-rope-stop':q>=.84?'bucket-raised':'reaching-rope';
   this.stage=q>=.84?'水桶已提起・繩端固定':h.pulling?'第'+h.stroke+'次下拉・桶端上升':'抬手換握・止回保持桶高';
  }
  if(this.profile.id==='dry-herbs'&&q>=.62){
   const placed=motion(this.profile.id,.62,this.duration,this.height,gain),position=add(add(this.toolOrigin,this._targetShift),vec(placed.x*this.height/this.scale*gain,placed.y*this.height/this.scale*gain)),pm=rigidAt(this.toolOrigin,position,placed.turn*gain);
   Object.assign(this.tool,{position:this.world(position),angle:placed.turn*gain*this.flip,grips:Object.fromEntries(this.profile.hands.map(s=>[s,this.world(transform(pm,this.arms[s].palm))])),tip:this.world(transform(pm,add(this.toolOrigin,this.tipLocal))),contactTarget:this.world(transform(pm,add(this.toolOrigin,this.tipLocal))),attached:false,objectState:'placed-on-rack',opacity:1-ramp(q,.93,1)});
   for(const s of this.profile.hands){hands[s].active=false;gripErrors[s]=0;}
  }
  this.hands=hands;if(this.profile.id!=='draw-water')this.stage=this.profile.stages.find(s=>q<s.until)?.label||this.profile.stages[0].label;
  const footDrift=Math.max(...SIDES.flatMap(s=>['heel','toe'].map(k=>len(sub(feet[s][k],p(this.a.legs[s].sole[k])))*this.scale)));
  this.metrics={ikErrorWorld:ikError,boneErrorsWorld:boneErrors,gripErrorsWorld:gripErrors,maxGripErrorWorld:Math.max(...Object.values(gripErrors)),footDriftWorld:footDrift,elbowFlexionsDegrees:elbowFlexions,maxElbowFlexionDegrees:Math.max(...Object.values(elbowFlexions)),shoulderDeltaDegrees:shoulderDeltas,maxShoulderDeltaDegrees:Math.max(...Object.values(shoulderDeltas)),wristDeltaDegrees:wristDeltas,maxWristDeltaDegrees:Math.max(...Object.values(wristDeltas)),bodyDropWorld:drop*this.scale,toolContactErrorWorld:m.contact?len(sub(tip,neutralTip))*this.scale:0,amplitudeScale:gain};
  Object.assign(this.pose,{joints,feet,flip:this.flip,origin:this.origin,sector:this.sector==='SE'?(this.flip<0?'SW':'SE'):(this.flip<0?'W':'E'),moving:false,working:true,torsoAngle:m.lean*gain,pelvisAngle:0});
  return this.pose;
 }
 snapshot(){return {profile:this.profile.id,role:this.rig.r16Role,phase:this.phase,time:this.time,duration:this.duration,stage:this.stage,metrics:this.metrics,tool:this.tool,hands:this.hands,feet:this.pose.feet,actor:this.actor,offset:this.offset,visualAccepted:false,gameIntegrated:false,requiresGripArtwork:this.profile.requiresGripArtwork,gripArtworkStatus:this.rig.workCandidate?'新握姿候選・工具接位待審':this.profile.requiresGripArtwork?'局部握姿素材待補':'開掌動作試作',limitation:this.profile.limitation};}
}

const matrixProduct=(a,b)=>{const c=new Float64Array(9);for(let col=0;col<3;col++)for(let row=0;row<3;row++)for(let k=0;k<3;k++)c[col*3+row]+=a[k*3+row]*b[col*3+k];return c;};
const inverseRigid=m=>{const tx=-(m[0]*m[6]+m[1]*m[7]),ty=-(m[3]*m[6]+m[4]*m[7]);return [m[0],m[3],0,m[1],m[4],0,tx,ty,1];};
const integralSmooth=u=>u**6-3*u**5+2.5*u**4;

// One-way transport review. The source provides only a forward diagonal grip
// view. At the destination the actor plants the feet and lowers the bucket;
// replay explicitly fades out and resets, never plays a backwards return walk.
export class CarryTransportCycle {
 constructor(rig,{height=134,origin=vec(0,0),mirror=1,travelDistance=height*.64,travelSpeed=height*.22,...options}={}){
  this.work=new WorkCycle(rig,'carry-water',{height,origin,mirror,...options});this.rig=rig;this.a=rig.anchors;this.profile=this.work.profile;
  this.height=height;this.scale=this.work.scale;this.origin=this.work.origin;this.flip=this.work.flip;this.start=vec(origin.x||0,origin.y||0);this.offset=vec(0,0);
  this.sector=sectorById(this.flip<0?'SW':'SE');this.gait=new FullViewCycle(rig,{sector:this.sector,mirror:this.flip,height,speed:travelSpeed});
  this.travelDistance=travelDistance;this.travelSpeed=travelSpeed;this.ramp=.32;this.cruise=Math.max(0,travelDistance/travelSpeed-this.ramp);this.walkDuration=this.cruise+2*this.ramp;
  this.pickupDuration=1.6;this.walkStart=this.pickupDuration;this.walkEnd=this.walkStart+this.walkDuration;this.settleEnd=this.walkEnd+.4;this.lowerEnd=this.settleEnd+1.3;this.pauseEnd=this.lowerEnd+.35;this.fadeEnd=this.pauseEnd+.45;this.resetEnd=this.fadeEnd+.2;this.duration=this.resetEnd+.4;
  this._restAdapter={cycle:this.gait,sector:this.sector,height,metrics:{maxRestBodySettleWorld:0,maxSettleIKResidual:0,maxSettleBoneError:0,settleBlocked:0}};
  this.setTime(0);
 }
 distanceAt(t){
  if(t<=0)return 0;if(t>=this.walkDuration)return this.travelDistance;
  const r=this.ramp,v=this.travelSpeed;
  if(t<r)return v*r*integralSmooth(t/r);
  if(t<r+this.cruise)return v*(r*.5+t-r);
  const u=(t-r-this.cruise)/r;return v*(r*.5+this.cruise+r*(u-integralSmooth(u)));
 }
 speedAt(t){if(t<=0||t>=this.walkDuration)return 0;if(t<this.ramp)return this.travelSpeed*smooth(t/this.ramp);if(t<this.ramp+this.cruise)return this.travelSpeed;return this.travelSpeed*(1-smooth((t-this.ramp-this.cruise)/this.ramp));}
 setPhase(phase){return this.setTime(phase*this.duration);}
 setTime(time){
  if(!Number.isFinite(time))throw Error('Finite time required');this.time=time;const t=((time%this.duration)+this.duration)%this.duration;this.phase=t/this.duration;
  this.resetting=t>=this.pauseEnd;const reset=t>=this.fadeEnd;
  const walkTime=t-this.walkStart,distance=reset?0:this.distanceAt(walkTime),speed=reset?0:this.speedAt(walkTime),phase=distance/this.gait.cycleDistance;
  this.opacity=t<this.pauseEnd?1:t<this.fadeEnd?1-smooth((t-this.pauseEnd)/.45):t<this.resetEnd?0:smooth((t-this.resetEnd)/.4);
  const carryPhase=reset?0:t<this.walkStart?.15+.35*smooth(t/this.walkStart):t<this.settleEnd?.55:t<this.lowerEnd?.75+.25*smooth((t-this.settleEnd)/(this.lowerEnd-this.settleEnd)):0;
  this.work.setPhase(carryPhase);this.gait.setPhase(phase);
  let rest=walkTime<=0||reset?1:walkTime>=this.walkDuration?smooth((walkTime-this.walkDuration)/.16):1-smooth(Math.min(1,walkTime/.12));
  if(rest>0)MovementGait.prototype.groundAtRest.call(this._restAdapter,rest);
  this.actor=add(this.start,vec(this.sector.x*distance,this.sector.y*distance));
  const a=this.a,matrices=new Float32Array(this.work.pose.matrices),slice=(pose,name)=>pose.matrices.slice(a.bones[name].index*9,a.bones[name].index*9+9),set=(name,m)=>matrices.set(m,a.bones[name].index*9);
  const bodyDifference=matrixProduct(slice(this.gait.pose,'Torso'),inverseRigid(slice(this.work.pose,'Torso')));
  const joints=structuredClone(this.work.pose.joints);
  for(const name of ['Root','Pelvis','Torso','Neck','Head','Clavicle_L','Clavicle_R','Leg_Upper_L','Leg_Lower_L','Foot_L','Leg_Upper_R','Leg_Lower_R','Foot_R'])set(name,slice(this.gait.pose,name));
  for(const side of SIDES){
   joints['leg'+side]=structuredClone(this.gait.pose.joints['leg'+side]);
   const carrying=this.profile.hands.includes(side);
   for(const prefix of ['Arm_Upper_','Arm_Lower_','Hand_'])set(prefix+side,carrying?matrixProduct(bodyDifference,slice(this.work.pose,prefix+side)):slice(this.gait.pose,prefix+side));
   joints['arm'+side]=carrying?joints['arm'+side].map(v=>transform(bodyDifference,v)):structuredClone(this.gait.pose.joints['arm'+side]);
  }
  const localWorld=v=>vec(this.actor.x+(v.x-this.origin.x)*this.scale*this.flip,this.actor.y+(v.y-this.origin.y)*this.scale);
  const worldToSource=v=>vec(this.origin.x+(v.x-this.work.actor.x)/this.scale/this.flip,this.origin.y+(v.y-this.work.actor.y)/this.scale);
  const carriedWorld=v=>localWorld(transform(bodyDifference,worldToSource(v)));
  this.tool={...this.work.tool,position:carriedWorld(this.work.tool.position),tip:carriedWorld(this.work.tool.tip),contactTarget:carriedWorld(this.work.tool.contactTarget),grips:Object.fromEntries(Object.entries(this.work.tool.grips).map(([s,v])=>[s,carriedWorld(v)])),angle:this.work.tool.angle+Math.atan2(bodyDifference[1],bodyDifference[0])*this.flip,attached:t>=.2&&t<this.lowerEnd&&!reset,objectState:reset?'reset-hidden':t>=this.lowerEnd?'placed-at-destination':t>=this.walkStart&&t<this.walkEnd?'carried-walking':t>=this.settleEnd?'lowering':t>=.2?'held':'at-source',opacity:this.opacity};
  this.hands={};for(const side of SIDES){const arm=this.work.arms[side],mat=matrices.slice(a.bones['Hand_'+side].index*9,a.bones['Hand_'+side].index*9+9);this.hands[side]={palm:localWorld(transform(mat,arm.palm)),wrist:localWorld(transform(mat,arm.wrist)),active:this.profile.hands.includes(side)};}
  const feet=structuredClone(this.gait.pose.feet);for(const f of Object.values(feet)){f.worldHeel=localWorld(f.heel);f.worldToe=localWorld(f.toe);f.position=f.pivot==='toe'?f.worldToe:f.worldHeel;}
  this.pose={...this.gait.pose,matrices,joints,feet,moving:speed>1e-6,working:true,origin:this.origin,flip:this.flip};
  this.stage=reset?'淡出重置至起點（非倒退行走）':t<this.walkStart?'握住提把・起提':t<this.walkEnd?'提桶去程・雙腳交替':t<this.settleEnd?'抵達・雙腳落穩':t<this.lowerEnd?'緩慢放下水桶':t<this.pauseEnd?'水桶已放置':'淡出重播';
  const gripError=Math.max(...this.profile.hands.map(s=>len(sub(this.hands[s].palm,this.tool.grips[s]))));
  const elbowFlexions={},shoulderDelta={},boneErrors={...this.work.metrics.boneErrorsWorld,legL:this.gait.metrics.boneErrors.L,legR:this.gait.metrics.boneErrors.R};
  for(const side of SIDES){
   const [shoulder,elbow,wrist]=joints['arm'+side],upper=sub(elbow,shoulder),lower=sub(wrist,elbow),carrying=this.profile.hands.includes(side);
   elbowFlexions[side]=deg(Math.acos(clamp(dot(unit(upper),unit(lower)),-1,1)));
   const bodyAngle=Math.atan2(slice(this.gait.pose,'Torso')[1],slice(this.gait.pose,'Torso')[0]),originalUpper=sub(p(a.arms[side].elbow),p(a.arms[side].shoulder));
   shoulderDelta[side]=Math.abs(deg(angleDelta(angle(upper),angle(originalUpper)+bodyAngle)));
   const source=carrying?this.work.arms[side]:this.gait.inner.arms[side];
   boneErrors['arm'+side]=Math.max(Math.abs(length(upper)-source.l1),Math.abs(length(lower)-source.l2))*this.scale;
  }
  this.metrics={...this.work.metrics,maxGripErrorWorld:gripError,boneErrorsWorld:boneErrors,elbowFlexionsDegrees:elbowFlexions,maxElbowFlexionDegrees:Math.max(...Object.values(elbowFlexions)),shoulderDeltaDegrees:shoulderDelta,maxShoulderDeltaDegrees:Math.max(...Object.values(shoulderDelta)),transportDistance:distance,transportSpeed:speed,walkPhase:phase,phaseDistanceError:Math.abs(phase*this.gait.cycleDistance-distance),bodyDropWorld:this.gait.metrics.bodyDropWorld,footDriftWorld:null,footMetric:'Moving feet: support slip must be measured between sequential contact samples, not as a fixed stance anchor',restSettle:{...this._restAdapter.metrics},amplitudeScale:this.work.amplitude};
  this.transport={distance,speed,phase,cycleDistance:this.gait.cycleDistance,direction:this.sector.id,resetting:this.resetting,opacity:this.opacity,oneWay:true,returnWalkAvailable:false};
  return this.pose;
 }
 snapshot(){return {...this.work.snapshot(),profile:'carry-water',time:this.time,phase:this.phase,duration:this.duration,stage:this.stage,metrics:this.metrics,tool:this.tool,hands:this.hands,feet:this.pose.feet,actor:this.actor,offset:this.offset,transport:this.transport,opacity:this.opacity,resetting:this.resetting,limitation:'單向提起、走至放置處、放下；循環明示淡出重置。未生成背面握桶視角，不播放倒退回程。',visualAccepted:false,gameIntegrated:false};}
}
