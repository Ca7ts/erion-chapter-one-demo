/* Live original-scene water round. Movement is owned by the existing R16
 * navigator/CCD and eight-direction gait, never by a presentation reset. */
import {WorkCycle} from './assets/work-motion.mjs?v=a5e6bf48df7cbeb4';
import {loadCourierSupportPalm,applyCourierSupportPose} from './native-courier-support.mjs?v=a5e6bf48df7cbeb4';
import {loadCarryGripView} from './native-courier-carry-grips.mjs?v=a5e6bf48df7cbeb4';
import {CarryWalkGrip,solveCarryGrip} from './native-carry-turn.mjs?v=a5e6bf48df7cbeb4';
import {NATIVE_WELL_SURVEY} from './native-well.mjs?v=a5e6bf48df7cbeb4';
import {applyWorkCarryTarget,applyWorkCarryCorrection} from './native-carry-work-transition.mjs?v=a5e6bf48df7cbeb4';
import {p,vec,add,sub,mul,dot,length,unit,transform,rigidAt,segmentMatrix,solveIK} from './assets/core/math.mjs?v=a5e6bf48df7cbeb4';
import {propPoint} from './assets/work-props.mjs?v=a5e6bf48df7cbeb4';
const S=.56,H=133.92857142857142,clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>{x=clamp(x);return x*x*(3-2*x);};
export const NATIVE_CARRY_BUCKET={width:30.8,height:44,anchor:[.5,.035],restGroundOffsetY:-20};
const SOURCE={x:517,y:1660},FILL={x:690,y:1698},DEST={x:850,y:1640},JAR={x:794*S,y:1600*S},BUCKET=NATIVE_CARRY_BUCKET;
const copy=p=>({x:p.x,y:p.y}),distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const pointWorld=(station,p)=>({x:station.origin.x+p.x*station.scale,y:station.origin.y+p.y*station.scale});
function stop(a){a.state='working';a._wait=1e8;a.vx=a.vy=0;a.waypoints=[];a.resolvedMotion={x:0,y:0,dx:0,dy:0,distance:0,dt:1/120};a.lastStep={dx:0,dy:0,distance:0,stopped:true,turned:false};}

// Translate the torso as a rigid block and solve the original two leg chains
// to unchanged ankle targets. This is a small grounded pickup, not limb scale.
function workPose(c,drop=0,wristAngle=0,lean=0){
 c.setTime(0);const amount=drop/c.scale,M=c.pose.matrices,base=new Float32Array(M),legNames=new Set(['Leg_Upper_L','Leg_Lower_L','Foot_L','Leg_Upper_R','Leg_Lower_R','Foot_R']);
 for(const[name,b]of Object.entries(c.a.bones))if(!legNames.has(name))M[b.index*9+7]+=amount;
 const pelvis=p(c.a.pelvis),body=rigidAt(pelvis,add(pelvis,vec(0,amount)),lean);
 if(lean)for(const name of ['Torso','Neck','Head','Clavicle_L','Clavicle_R','Arm_Upper_L','Arm_Lower_L','Hand_L','Arm_Upper_R','Arm_Lower_R','Hand_R']){const b=c.a.bones[name];if(b)M.set(body,b.index*9);}
 let maxError=0,maxBend=0;
 for(const side of ['L','R']){const l=c.legs[side],hip=add(l.hip,vec(0,amount)),sol=solveIK(hip,l.ankle,l.l1,l.l2,l.pole);maxError=Math.max(maxError,sol.error*c.scale);maxBend=Math.max(maxBend,sol.bend);
  for(const[name,mat]of [['Leg_Upper_'+side,segmentMatrix(l.hip,l.knee,hip,sol.knee)],['Leg_Lower_'+side,segmentMatrix(l.knee,l.ankle,sol.knee,sol.ankle)]]){const b=c.a.bones[name];if(b)M.set(mat,b.index*9);}c.pose.joints['leg'+side]=[hip,sol.knee,sol.ankle];
  const a=c.arms[side],wrist=transform(body,a.wrist),angle=lean+(side==='L'?wristAngle*c.flip:0),b=c.a.bones['Hand_'+side],mat=rigidAt(a.wrist,wrist,angle);if(b)M.set(mat,b.index*9);
  c.hands[side]={...c.hands[side],palm:c.world(transform(mat,a.palm)),wrist:c.world(wrist),angle:angle*c.flip};
 }
 c.tool={...c.tool,position:copy(c.hands.L.palm),angle:wristAngle,attached:true,objectState:'held',opacity:1};c.opacity=1;c.pickupMetrics={dropNative:drop,maxFootIKError:maxError,maxKneeFlexion:maxBend};return c;
}

export class NativeCarry {
 constructor({base,skin,station,well,supportRig=null}={}){
  this.base=base;this.skin=skin;this.station=station;this.well=well;this.mode='idle';this.time=0;this.active=false;this.completed=false;this.water=0;
  if(!base||!skin||!station||!well)throw Error('Native carry needs scene, original character, skin and native well');
  this.originalRig=station.rig;const setSupport=rig=>{this.supportRig=rig;this.supportCycle=new WorkCycle(rig,'carry-water',{height:H,mirror:-1});return this;};this.ready=supportRig?Promise.resolve(setSupport(supportRig)):loadCourierSupportPalm(station.rig).then(setSupport);
  this.forward=new WorkCycle(station.rig,'carry-water',{height:H,mirror:1});this.backward=new WorkCycle(station.rig,'carry-water',{height:H,mirror:-1});
  this.ready=this.ready.then(async()=>{
   const gait=base.gaits.find(g=>g.role==='courier');if(!gait)throw Error('The original courier gait is required');
   const rigs=new Map(await Promise.all([...gait.cycles].map(async([id,c])=>[id,await loadCarryGripView(c.rig,{holdingSide:c.flip<0?'L':'R'})])));
   const work=new WorkCycle(this.originalRig,'carry-water',{height:H,mirror:-1});work.setTime(0);
   this.walkGrip=new CarryWalkGrip(gait,rigs,{physicalSide:'R',extraChecks:[target=>solveCarryGrip(work,target,{physicalSide:'R',poleSign:1,maxShoulderDegrees:30}).reachable]});this.walkGrip.attachMotion(base.world);return this;
  });
  this.pickupLeanRadians=10*Math.PI/180;const pelvis=p(this.backward.a.pelvis),lowPalm=this.backward.world(transform(rigidAt(pelvis,pelvis,this.pickupLeanRadians),this.backward.arms.L.palm));this.pickupRestPalm=lowPalm;
  this.pickupDropNative=BUCKET.restGroundOffsetY-BUCKET.height*(.98-BUCKET.anchor[1])-lowPalm.y;
  this.bucketArt=skin.manifest.items.find(x=>x.id==='bucket');if(!this.bucketArt)throw Error('Existing portable bucket asset missing');
  this.groundHandle={x:(SOURCE.x+lowPalm.x)*S,y:(SOURCE.y+BUCKET.restGroundOffsetY-BUCKET.height*(.98-BUCKET.anchor[1]))*S};this.physicalCarrySide='R';
  this.bucketPose={handle:copy(this.groundHandle),angle:0,footY:(SOURCE.y+BUCKET.restGroundOffsetY)*S};this.held=false;
  this.metrics={trips:0,pathFailures:0,blockedFrames:0,maxPickupIKError:0,maxPickupKneeFlexion:0,maxGroundBottomError:0,maxMouthTargetError:0,positionResets:0,waterFlowSamples:0,rimClearanceNative:Infinity};
  this.attachedWorlds=new WeakSet();
  station.hideProps=true;station.actorVisible=false;station.active=false;
 }
 start({job,drawStation,carryStation=this.station}={}){
  if(this.active)return false;if(!job?.actor)throw Error('Native carry needs the existing courier');
  this.job=job;this.actor=job.actor;this.drawStation=drawStation;this.station=carryStation;this.station.hideProps=true;this.completed=false;this.active=true;this.held=false;this.water=0;
  drawStation.actorVisible=false;drawStation.active=false;this.well.holdRaised();this.beginWork('tie-rope');return true;
 }
 acceptsWorldFoot(x,y,paddingNative=0){
  const manager=this.base.world?.debug.workFootprintNavigation;if(manager?.handles(this.actor))return manager.acceptsWorldFoot(this.actor,x,y,paddingNative);
  const inside=this.context?.ground?.inside;if(!inside||!inside(x,y))return false;
  const r=(this.actor?.radius||14.3)+paddingNative;
  for(let i=0;i<64;i++){const a=i*Math.PI/32;if(!inside(x+Math.cos(a)*r*S,y+Math.sin(a)*r*.46*S))return false;}
  return true;
 }
 attachFootprintMotion(){
  const world=this.base.world;if(!world||world.debug.workFootprintNavigation||this.attachedWorlds.has(world))return;
  const collision=world.debug.collision,navigator=world.debug.navigator,slide=collision.slide.bind(collision),findPath=navigator.findPath.bind(navigator);
  const motion=globalThis.StrictFootprintMotion.create({walk:(x,y)=>this.acceptsWorldFoot(x,y),cross:(a,b)=>this.context.surface.cross(...a,...b),meta:this.context.surface.meta,step:.25,castSolid:(a,b)=>{
   let first=this.context.surface.strictCast?.(a,b)||null;
   for(const n of this.stepObstacles||[]){const hit=globalThis.PreviewContacts.sweep(a,b,n,this.actor.radius*S);if(hit&&(!first||hit.t<first.t))first=hit;}return first;
  }});
  collision.slide=(p,v,r,others=[])=>{
   if(!this.active||p!==this.actor)return slide(p,v,r,others);
   this.stepObstacles=[...globalThis.PreviewContacts.actors('village').filter(n=>!n.id.startsWith('walk-r7-')),...others.map(n=>({...n,x:n.x*S,y:n.y*S,radius:n.radius*S})),...(this.context.player?[{id:'player',x:this.context.player.x,y:this.context.player.y,radius:globalThis.PreviewContacts.heroRadius}]:[])];
   const result=motion.move([p.x*S,p.y*S],[v.x*S,v.y*S]),q={x:result.position[0]/S,y:result.position[1]/S};
   return{...q,dx:q.x-p.x,dy:q.y-p.y,contacts:(result.contacts||[]).map(c=>({id:c.id.replace(/^npc:/,''),normal:{x:c.normal[0],y:c.normal[1]}}))};
  };
  navigator.findPath=(a,b,r)=>this.active&&a===this.actor?{...this.safeRoute(b),reason:'carry-footprint-astar'}:findPath(a,b,r);
  this.attachedWorlds.add(world);
 }
 safeRoute(target){
  const manager=this.base.world?.debug.workFootprintNavigation;if(manager?.handles(this.actor)){const route=manager.findPath(this.actor,target);this.lastSafePath=route.points.map(copy);return route;}
  // Same shared A* implementation, confined to the original well's front
  // street. Erode by the real flattened foot plus 2 native px; the original
  // navigation only tested centres and cut the well's front rim on turns.
  if(this.safeGround!==this.context?.ground){
   this.safeGround=this.context?.ground;const origin={x:420,y:1580},padding=2;
   const world=p=>({x:p[0]+origin.x,y:p[1]+origin.y});
   const free=(x,y)=>this.acceptsWorldFoot((x+origin.x)*S,(y+origin.y)*S,padding);
   const clear=(a,b)=>{const from=world(a),to=world(b);if(!this.base.world.debug.navigator.clear(from,to))return false;const n=Math.max(1,Math.ceil(distance(from,to)/2));for(let i=0;i<=n;i++){const t=i/n;if(!free(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t))return false;}return true;};
   this.safeNavigation=globalThis.createMapNavigation({walk:free,clear,size:[530,270],cell:8,nearest:false});this.safeOrigin=origin;
  }
  const o=this.safeOrigin,points=this.safeNavigation.route([this.actor.x-o.x,this.actor.y-o.y],[target.x-o.x,target.y-o.y]).map(p=>({x:p[0]+o.x,y:p[1]+o.y}));
  this.lastSafePath=points.map(copy);return{points};
 }
 route(target,mode){
  const a=this.actor,r=this.safeRoute(target);this.target={...target};this.mode=mode;this.time=0;this.retry=0;this.station.actorVisible=false;this.station.active=false;
  if(!r.points.length){this.metrics.pathFailures++;stop(a);this.retry=.8;return false;}
  a.goal={id:'native-carry-'+mode,...target};a.interests=[a.goal];a.waypoints=r.points;a.state='walking';a._wait=0;a._blocked=0;a._replanIn=2;return true;
 }
 hidesWalker(id){return this.active&&this.station.actorVisible&&id===this.actor?.id;}
 prepareWorkDeparture(target,mode){
  if(!this.walkGrip?.workspace?.target)throw Error('Validated walking grip workspace is not ready');
  this.workBridge={kind:'departure',target:{...target},nextMode:mode};this.beginWork('work-to-walk');
 }
 prepareWorkArrival(mode){
  if(!this.walkGrip?.workspace?.target)throw Error('Validated walking grip workspace is not ready');
  stop(this.actor);this.workBridge={kind:'arrival',nextMode:mode};this.mode='walk-to-work';this.time=0;this.station.actorVisible=false;this.station.active=false;this.walkGrip.beginToWork({sector:'SW'});
 }
 beginWork(mode){
  stop(this.actor);this.mode=mode;this.time=0;this.contactMetrics=null;this.station.actorVisible=true;this.station.active=true;this.station.origin={x:this.actor.x*S,y:this.actor.y*S};
  this.station.rig=this.originalRig;this.station.cycle=['pickup','pour','set-down','work-to-walk','walk-to-work-release'].includes(mode)?this.backward:['prepare-fill','fill','release-fill'].includes(mode)?this.supportCycle:this.forward;
  if(!this.station.cycle)throw Error('Supporting hand artwork is still loading');
  this.skin.layout(this.station);
  if(mode==='tie-rope'||mode==='untie-rope')this.ropePose(0);else if(mode==='prepare-fill')this.supportPose(0);else if(mode==='fill'||mode==='release-fill')this.supportPose(1);else workPose(this.station.cycle,0,0);
  if(mode==='walk-to-work-release')applyWorkCarryTarget(this.station.cycle,this.walkGrip.workspace.target,1);
  if(mode==='pickup'){
   const palm=this.pickupRestPalm;this.pickupCorrection={x:this.groundHandle.x/S-this.actor.x-palm.x,y:this.groundHandle.y/S-this.actor.y-palm.y-this.pickupDropNative};
   if(Math.hypot(this.pickupCorrection.x,this.pickupCorrection.y)>4)throw Error('The original grounded bucket is outside the small pickup approach correction');
   this.pickupExtraDrop=1.5*Math.hypot(this.pickupCorrection.x,this.pickupCorrection.y);
  }
 }
 ropePose(reach,wrapProgress=0){
  const c=this.station.cycle;workPose(c,0,0);const a=c.arms.L,k=NATIVE_WELL_SURVEY.knot,loop=Math.PI*4*clamp(wrapProgress),target={x:k.x+1.6*Math.sin(loop)-this.actor.x,y:k.y+1.2*(1-Math.cos(loop))-this.actor.y},src={x:c.origin.x+target.x/c.scale/c.flip,y:c.origin.y+target.y/c.scale};
  let angle=0,end;for(let i=0;i<16;i++){const off={x:a.palmOffset.x*Math.cos(angle)-a.palmOffset.y*Math.sin(angle),y:a.palmOffset.x*Math.sin(angle)+a.palmOffset.y*Math.cos(angle)};end=solveIK(a.shoulder,sub(src,off),a.l1,a.l2,a.pole);angle=Math.atan2(end.ankle.y-end.knee.y,end.ankle.x-end.knee.x)-Math.atan2(a.wrist.y-a.elbow.y,a.wrist.x-a.elbow.x);}
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),u0=Math.atan2(a.elbow.y-a.shoulder.y,a.elbow.x-a.shoulder.x),v0=Math.atan2(a.wrist.y-a.elbow.y,a.wrist.x-a.elbow.x),u=u0+wrap(Math.atan2(end.knee.y-a.shoulder.y,end.knee.x-a.shoulder.x)-u0)*reach,v=v0+wrap(Math.atan2(end.ankle.y-end.knee.y,end.ankle.x-end.knee.x)-v0)*reach,knee={x:a.shoulder.x+a.l1*Math.cos(u),y:a.shoulder.y+a.l1*Math.sin(u)},wrist={x:knee.x+a.l2*Math.cos(v),y:knee.y+a.l2*Math.sin(v)},hm=rigidAt(a.wrist,wrist,angle*reach);
  for(const[name,m]of[['Arm_Upper_L',segmentMatrix(a.shoulder,a.elbow,a.shoulder,knee)],['Arm_Lower_L',segmentMatrix(a.elbow,a.wrist,knee,wrist)],['Hand_L',hm]])c.pose.matrices.set(m,c.a.bones[name].index*9);
  c.pose.joints.armL=[a.shoulder,knee,wrist];c.hands.L={...c.hands.L,palm:c.world(transform(hm,a.palm)),wrist:c.world(wrist),angle:angle*reach*c.flip};this.well.setRopeHand(pointWorld(this.station,c.hands.L.palm));
  this.contactMetrics={kind:'rope-post-wrap',reach,shoulderDegrees:Math.abs(wrap(u-u0))*180/Math.PI,endErrorNative:end.error*c.scale,palmToRopeTargetNative:distance(c.hands.L.palm,target),palmToPostNative:distance(c.hands.L.palm,{x:k.x-this.actor.x,y:k.y-this.actor.y})};
 }
 supportPose(reach,contact={x:692*S,y:1616*S}){
  const c=this.supportCycle,local={x:contact.x/S-this.actor.x,y:contact.y/S-this.actor.y};applyCourierSupportPose(c,{reach,handle:{x:670-this.actor.x,y:1600-this.actor.y},support:local});
  // Both materials use identical bone matrices. The palm opens immediately
  // below the opaque barrel, never a cross-faded pair of ghost hands.
  this.station.rig=reach>=.94?this.supportRig:this.originalRig;this.station.cycle=c;this.contactMetrics={kind:'rope-supported-bottom-palm',...c.supportMetrics};
 }
 updateBefore(dt,context){
  this.context=context;this.attachFootprintMotion();if(!this.active||!context.motion||document.hidden)return;dt=Math.max(0,Math.min(.1,dt));this.walkGrip?.before(dt);
  if(this.mode==='walk-to-work'){
   stop(this.actor);this.station.actorVisible=false;this.station.active=false;if(this.walkGrip.workReady)this.beginWork('walk-to-work-release');return;
  }
  const walking=['to-pickup','approach-fill','outbound','return','to-rope'].includes(this.mode);
  if(walking){
   if(distance(this.actor,this.target)<1.25){
    if(this.mode==='to-pickup')this.beginWork('pickup');else if(this.mode==='approach-fill')this.prepareWorkArrival('prepare-fill');else if(this.mode==='outbound')this.prepareWorkArrival('pour');else if(this.mode==='return')this.prepareWorkArrival('set-down');else this.beginWork('untie-rope');
   }else if(this.actor.state!=='walking'){this.retry-=dt;if(this.retry<=0)this.route(this.target,this.mode);}else if((this.actor.resolvedMotion?.distance||0)<1e-5)this.metrics.blockedFrames++;
   return;
  }
  this.station.actorVisible=true;this.station.active=true;stop(this.actor);this.time+=dt;let drop=0,angle=0;const c=this.station.cycle,naturalGroundGap=this.pickupDropNative;
  if(this.mode==='work-to-walk'||this.mode==='walk-to-work-release'){
   workPose(c,0,0);const arriving=this.mode==='walk-to-work-release',q=ease(this.time/.7),blend=arriving?1-q:q;this.contactMetrics={kind:'same-hand-work-walk-bridge',...applyWorkCarryTarget(c,this.walkGrip.workspace.target,blend)};
   if(this.time>=.72){if(arriving){this.beginWork(this.workBridge.nextMode);}else{const target=this.workBridge.target,next=this.workBridge.nextMode;this.route(target,next);const toward=this.actor.waypoints.find(p=>distance(this.actor,p)>1.25)||target;this.walkGrip.beginFromWork({sector:'SW',toward});}return;}
  }else if(this.mode==='tie-rope'){
   const reach=ease(this.time/.9)*(1-ease((this.time-1.9)/.9)),wrap=ease((this.time-.9)/.9);this.ropePose(reach,wrap);this.well.setRopeLock(wrap);
   if(this.time>=2.9){this.well.setRopeLock(1);this.well.setRopeHand(null);this.route(SOURCE,'to-pickup');return;}
  }else if(this.mode==='untie-rope'){
   const reach=ease(this.time/.9)*(1-ease((this.time-1.9)/.9));this.ropePose(reach,1-ease((this.time-.9)/.9));
   if(this.time>=.9)this.well.setRopeLock(1-ease((this.time-.9)/.9));
   if(this.time>=2.9){this.well.setRopeLock(0);this.well.setRopeHand(null);stop(this.actor);this.active=false;this.completed=true;this.mode='complete';this.station.actorVisible=false;this.station.active=false;this.well.resetHaul();this.metrics.trips++;return;}
  }else if(this.mode==='pickup'){
   const down=ease(this.time/.65),up=ease((this.time-.85)/.7),weight=down*(1-up);drop=(naturalGroundGap+this.pickupExtraDrop)*weight;workPose(c,drop,0,this.pickupLeanRadians*weight);
   const palm=c.hands.L.palm,target={x:palm.x+this.pickupCorrection.x*weight,y:palm.y+(this.pickupCorrection.y-this.pickupExtraDrop)*weight};this.contactMetrics={kind:'grounded-bucket-pickup',...applyWorkCarryCorrection(c,target),approachCorrectionNative:{...this.pickupCorrection},groundContactErrorNative:distance(pointWorld(this.station,c.hands.L.palm),this.groundHandle)/S};
   if(this.time>=.65&&!this.held){this.held=true;this.water=0;}
   if(this.time>=1.65){this.prepareWorkDeparture(FILL,'approach-fill');return;}
  }else if(this.mode==='prepare-fill'){
   this.supportPose(ease(this.time/1.5));
   if(this.time>=1.5){this.beginWork('fill');return;}
  }else if(this.mode==='fill'){
   const t=this.time,tilt=ease(t/.8)*(1-ease((t-3.7)/.8)),contact=this.well.setPour(-.32*tilt,{x:692*S,y:1616*S});this.supportPose(1,contact);this.water=clamp((t-.8)/2.9);
   if(t>=4.6){this.well.setPour(0,{x:692*S,y:1616*S});this.beginWork('release-fill');return;}
  }else if(this.mode==='release-fill'){
   this.supportPose(1-ease(this.time/1.5));if(this.time>=1.5){this.well.setPour(0);this.station.rig=this.originalRig;this.prepareWorkDeparture(DEST,'outbound');return;}
  }else if(this.mode==='pour'){
   const t=this.time,tilt=ease(t/.9)*(1-ease((t-3.3)/.8));angle=-.32*tilt;this.water=1-clamp((t-.9)/2.4);workPose(c,0,angle);
   if(t>=4.3){this.prepareWorkDeparture(SOURCE,'return');return;}
  }else if(this.mode==='set-down'){
   const down=ease(this.time/.75),up=ease((this.time-.95)/.75);drop=naturalGroundGap*down*(1-up);workPose(c,drop,0,this.pickupLeanRadians*down*(1-up));
   if(this.time>=.75&&this.held){this.held=false;this.water=0;this.groundHandle=pointWorld(this.station,c.hands.L.palm);this.bucketPose={handle:copy(this.groundHandle),angle:0,footY:(this.actor.y+BUCKET.restGroundOffsetY)*S};}
   if(this.time>=1.8){this.route({x:this.drawStation.origin.x/S,y:this.drawStation.origin.y/S},'to-rope');return;}
  }
  if(c.pickupMetrics){this.metrics.maxPickupIKError=Math.max(this.metrics.maxPickupIKError,c.pickupMetrics.maxFootIKError);this.metrics.maxPickupKneeFlexion=Math.max(this.metrics.maxPickupKneeFlexion,c.pickupMetrics.maxKneeFlexion);}
  if(this.held)this.bucketPose={handle:pointWorld(this.station,this.station.cycle.hands.L.palm),angle,footY:this.actor.y*S,behind:'L'!==(this.station.rig.selfDepth?.nearArm||'R')};
 }
 updateAfter(_dt,context){
  if(!this.active||!this.held||this.station.actorVisible){this.walkGrip?.deactivate();return;}
  if(!this.walkGrip)throw Error('Carry grip assets must finish loading before work starts');
  const grip=this.walkGrip.apply();
  this.bucketPose={handle:{x:grip.world.x*S,y:grip.world.y*S},angle:0,footY:this.actor.y*S,walking:true,sector:grip.sector,sourceSide:grip.side,physicalSide:grip.physicalSide,propBehind:grip.propBehind};
 }
 prop(){return{...this.bucketArt,width:BUCKET.width*S,height:BUCKET.height*S,anchor:BUCKET.anchor,position:copy(this.bucketPose.handle),angle:this.bucketPose.angle||0,opacity:1,waterLevel:this.water>.05};}
 mouth(){return propPoint(this.prop(),[.5,.36]);}
 spout(){return propPoint(this.prop(),[.14,.35]);}
 drawBucket(g,clipUV=null){const prop=this.prop();if(clipUV)prop.clipUV=clipUV;this.skin.drawProp(g,prop,{origin:{x:0,y:0},scale:1,cycle:{time:this.time}});}
 flow(g,from,to,strength=1){
  if(strength<=0)return;const dx=to.x-from.x,dy=to.y-from.y;if(dy<=0)return;
  g.save();g.globalAlpha=.65*strength;g.strokeStyle='#9fc4bc';g.lineWidth=1.05;g.lineCap='round';g.beginPath();g.moveTo(from.x,from.y);g.quadraticCurveTo(from.x+dx*.5,from.y,to.x,to.y);g.stroke();g.strokeStyle='rgba(235,246,231,.78)';g.lineWidth=.38;g.stroke();g.restore();this.metrics.waterFlowSamples++;
 }
 collect(g){
  const cast=[];
  if(!this.active||!this.held){cast.push({id:'native-portable-water-bucket',kind:'work-prop',y:this.bucketPose.footY,draw:()=>{const p=propPoint(this.prop(),[.5,.98]);g.save();g.fillStyle='rgba(20,24,21,.24)';g.beginPath();g.ellipse(p.x,p.y,BUCKET.width*S*.43,BUCKET.width*S*.43*.46,0,0,Math.PI*2);g.fill();g.restore();this.drawBucket(g);}});}
  else if(this.station.actorVisible){
   cast.push({id:'native-held-water-bucket-bail',kind:'work-prop',y:this.actor.y*S-.003,draw:()=>this.drawBucket(g)});
   if(!this.bucketPose.behind)cast.push({id:'native-held-water-bucket-body',kind:'work-prop',y:this.actor.y*S+.002,draw:()=>this.drawBucket(g,[0,.16,1,.84])});
  }
  if(this.active&&this.mode==='fill'&&this.time>.8&&this.time<3.7){const from=this.well.mouthPoint(this.well.sample(this.drawStation)),to=this.mouth(),strength=ease((this.time-.8)/.25)*(1-ease((this.time-3.45)/.25));
   this.metrics.rimClearanceNative=Math.min(this.metrics.rimClearanceNative,1622-Math.max(from.y,to.y)/S);
   cast.push({id:'native-well-fill-stream',kind:'work-vfx',y:this.well.floorY+.005,draw:()=>this.flow(g,from,to,strength)});
  }
  if(this.active&&this.mode==='pour'&&this.time>.9&&this.time<3.3){const from=this.spout(),strength=ease((this.time-.9)/.25)*(1-ease((this.time-3.05)/.25));cast.push({id:'native-jar-fill-stream',kind:'work-vfx',y:this.actor.y*S+.004,draw:()=>this.flow(g,from,JAR,strength)});}
  return cast;
 }
 wrapWalkingDraw(cast){
  if(!this.active||!this.held||this.station.actorVisible)return;const entry=cast.find(v=>v.id===this.actor.id);if(!entry)return;const draw=entry.draw,behind=this.bucketPose.propBehind;
  // Same original bucket: the upper bail is behind the gripping fingers.
  // Only the hanging body/lower bail is redrawn in front of a near arm's legs.
  entry.draw=()=>{this.drawBucket(this.drawContext);draw();if(!behind)this.drawBucket(this.drawContext,[0,.16,1,.84]);};
 }
 append(cast,g){this.drawContext=g;this.wrapWalkingDraw(cast);cast.push(...this.collect(g));}
 snapshot(){return{walkGrip:this.walkGrip?{active:this.walkGrip.active,workspace:{target:this.walkGrip.workspace.target,physicalSide:this.walkGrip.physicalSide},metrics:{...this.walkGrip.metrics},physicalSide:this.walkGrip.physicalSide,sourceSide:this.walkGrip.holdingSourceSide,propBehind:this.walkGrip.propBehind,workReady:this.walkGrip.workReady,turn:this.walkGrip.turn?{reason:this.walkGrip.turn.reason,target:this.walkGrip.turn.target,elapsed:this.walkGrip.turn.elapsed,complete:this.walkGrip.turn.complete}:null}:null,active:this.active,completed:this.completed,mode:this.mode,time:this.time,held:this.held,water:this.water,contact:this.contactMetrics||null,ropeLocked:this.well.ropeLocked,actor:this.actor?{x:this.actor.x,y:this.actor.y}:null,target:this.target||null,bucket:this.bucketPose,mouth:this.mouth(),spout:this.spout(),jar:JAR,source:SOURCE,fill:FILL,destination:DEST,routeFootprint:{radiusNative:this.actor?.radius||14.3,scaleY:.46,paddingNative:2},safeWaypoints:this.lastSafePath||[],metrics:{...this.metrics},fixedFacilitiesAdded:0};}
}
export const NATIVE_CARRY_SURVEY={source:SOURCE,fill:FILL,destination:DEST,jarMouth:JAR,bucketSizeNative:BUCKET,scale:S};
export const NATIVE_CARRY_STATION={id:'carry-water',point:[SOURCE.x,SOURCE.y],cycleOptions:{transport:false},sceneBinding:{mode:'existing',nativeId:'old-well-and-existing-storage-jars',footY:SOURCE.y*S,hiddenPropIds:['bucket'],anchors:{'source-rest':{x:(SOURCE.x-20.45032252405519)*S,y:(SOURCE.y+BUCKET.restGroundOffsetY)*S},'jar-mouth':JAR}},hideProps:true};



