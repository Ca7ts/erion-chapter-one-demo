import {sectorById, sectorForVector} from './assets/core/view-sectors.mjs?v=9e74623a0a36e0e3';
import {vec, add, sub, mul, dot, length, unit, p, smooth, rigidAt, transform, segmentMatrix, solveIK} from './assets/core/math.mjs?v=9e74623a0a36e0e3';

const SIDES=['L','R'], DEPTH=.42, VERTICAL=Math.sqrt(1-DEPTH*DEPTH), EPS=1e-9;
const finitePoint=a=>a&&Number.isFinite(a.x)&&Number.isFinite(a.y);
const copyPoint=a=>({x:a.x,y:a.y,z:a.z||0});
const rotate=(v,a)=>vec(v.x*Math.cos(a)-v.y*Math.sin(a),v.x*Math.sin(a)+v.y*Math.cos(a));
const mix=(a,b,t)=>add(mul(a,1-t),mul(b,t));

// Keep the live game's route/CCD/actor coordinates authoritative. This adapter
// consumes completed movement; waypoint intentions never advance the animation.
export class MovementGait {
  constructor({actor,role=actor?.role,cycles,initialSector='SE',onContact=()=>{},minimumSpeed=2.5,settleSeconds=.16}={}){
    if(!finitePoint(actor))throw Error('MovementGait requires a finite live actor');
    this.actor=actor;this.role=role;this.cycles=cycles instanceof Map?cycles:new Map(Object.entries(cycles||{}));
    for(const id of ['N','NE','E','SE','S','SW','W','NW'])if(!this.cycles.get(id))throw Error('Missing preloaded R16 cycle '+role+'/'+id);
    this.sector=sectorById(initialSector);this.cycle=this.cycles.get(this.sector.id);this.height=this.cycle.height;
    this.phase=0;this.totalDistance=0;this.clock=0;this.moving=false;this.stationaryTime=0;this.restBlend=1;this.settleSeconds=settleSeconds;
    this.minimumSpeed=minimumSpeed;this.onContact=onContact;this.lastPosition=copyPoint(actor);this.lastVelocity={x:0,y:0};
    this.frameFootOffset={x:0,y:0};this.lastContacts=[];
    this.metrics={updates:0,movingUpdates:0,stationaryUpdates:0,contacts:0,turns:0,teleports:0,ignoredCreepDistance:0,
      maxDistancePhaseError:0,maxHeadingErrorDegrees:0,maxSettleIKResidual:0,maxSettleBoneError:0,maxRestBodySettleWorld:0,settleBlocked:0,
      maxDiscreteViewSupportShift:0,maxFrozenPhaseDrift:0};
    this.renderPose();
  }
  get rig(){return this.cycle.rig;}
  get pose(){return this.cycle.pose;}
  get scale(){return this.cycle.scale;}
  get origin(){return this.cycle.origin;}
  get rendererGait(){return this.cycle;}
  get cycleDistance(){return this.cycle.cycleDistance;}
  get feet(){return this.pose.feet;}
  get motionDirection(){const d=Math.hypot(this.lastVelocity.x,this.lastVelocity.y);return d>EPS?{x:this.lastVelocity.x/d,y:this.lastVelocity.y/d}:{x:this.sector.x,y:this.sector.y};}
  prepare(){return{hold:false,speedScale:1};}
  resetPosition({resetPhase=false}={}){
    this.lastPosition=copyPoint(this.actor);this.lastVelocity={x:0,y:0};this.moving=false;this.stationaryTime=0;this.restBlend=1;
    if(resetPhase)this.phase=0;this.renderPose();return this;
  }
  update(dt){
    if(!Number.isFinite(dt)||dt<0)throw Error('MovementGait dt must be finite and nonnegative');
    if(!finitePoint(this.actor))throw Error('MovementGait actor became non-finite');
    this.metrics.updates++;this.clock+=dt;this.lastContacts=[];
    const dx=this.actor.x-this.lastPosition.x,dy=this.actor.y-this.lastPosition.y,distance=Math.hypot(dx,dy);
    this.lastPosition=copyPoint(this.actor);
    const teleportLimit=Math.max(64,this.height*1.5,(this.actor.baseSpeed||this.actor.speed||40)*dt*8);
    if(distance>teleportLimit){this.metrics.teleports++;this.resetPosition();return this;}
    const vx=dt>0?dx/dt:0,vy=dt>0?dy/dt:0,speed=Math.hypot(vx,vy),oldPhase=this.phase;
    this.moving=dt>0&&distance>EPS&&speed>=this.minimumSpeed;
    this.lastVelocity={x:vx,y:vy};
    if(this.moving){
      this.stationaryTime=0;
      this.metrics.movingUpdates++;
      const sector=sectorForVector(vx,vy,this.sector,{minimumSpeed:this.minimumSpeed,hysteresisDegrees:4});
      if(sector.id!==this.sector.id){
        const previous=this.pose.feet,chosen=Object.values(previous).filter(f=>f.state!=='swing').sort((a,b)=>a.phase-b.phase)[0];
        const before=chosen?this.localFoot(chosen):null;
        this.sector=sector;this.cycle=this.cycles.get(sector.id);this.cycle.setPhase(this.phase);
        if(chosen){const next=Object.values(this.cycle.pose.feet).find(f=>f.physicalSide===chosen.physicalSide);
          if(next){const after=this.localFoot(next);this.metrics.maxDiscreteViewSupportShift=Math.max(this.metrics.maxDiscreteViewSupportShift,Math.hypot(after.x-before.x,after.y-before.y));}}
        this.metrics.turns++;
      }
      const length=this.cycle.cycleDistance;
      if(!(length>0&&Number.isFinite(length)))throw Error('Invalid approved cycle distance');
      this.phase+=distance/length;this.totalDistance+=distance;
      this.metrics.maxDistancePhaseError=Math.max(this.metrics.maxDistancePhaseError,Math.abs((this.phase-oldPhase)*length-distance));
      const heading=Math.atan2(vy,vx)*180/Math.PI,error=Math.abs(((heading-sector.angle+540)%360)-180);
      this.metrics.maxHeadingErrorDegrees=Math.max(this.metrics.maxHeadingErrorDegrees,error);
      this.restBlend=Math.max(0,this.restBlend-dt/.12);
      const first=Math.floor(oldPhase*2+EPS)+1,last=Math.floor(this.phase*2+EPS);
      for(let n=first;n<=last;n++){const side=n%2?'R':'L';this.lastContacts.push({side,phase:n/2,reason:'actual-distance-contact'});}
    }else{
      this.stationaryTime+=dt;
      this.metrics.stationaryUpdates++;if(distance>EPS)this.metrics.ignoredCreepDistance+=distance;
      this.restBlend=Math.min(1,this.restBlend+dt/this.settleSeconds);
      this.metrics.maxFrozenPhaseDrift=Math.max(this.metrics.maxFrozenPhaseDrift,Math.abs(this.phase-oldPhase));
    }
    this.renderPose();
    for(const contact of this.lastContacts){const foot=Object.values(this.pose.feet).find(f=>f.physicalSide===contact.side);
      const position=foot?copyPoint(foot.position):copyPoint(this.actor);
      const event={...contact,actor:this.actor,actorId:this.actor.id,role:this.role,time:this.clock,sector:this.sector.id,position,x:position.x,y:position.y,speed};
      this.metrics.contacts++;this.onContact(event);}
    return this;
  }
  localFoot(foot){
    const q=foot.pivot==='toe'?foot.toe:foot.heel;
    return{x:(q.x-this.cycle.origin.x)*this.cycle.scale*this.cycle.flip,y:(q.y-this.cycle.origin.y)*this.cycle.scale};
  }
  renderPose(){
    const cycle=this.cycle;cycle.setPhase(this.phase);
    const blend=smooth(this.restBlend);
    if(blend>0)this.groundAtRest(blend);
    // The review cycle owns a virtual straight path. Replace only its root
    // placement with the real game root; no coordinate is written to the actor.
    cycle.actor={x:this.actor.x,y:this.actor.y};cycle.offset={x:0,y:0};cycle.pose.moving=this.moving;
    for(const foot of Object.values(cycle.pose.feet)){
      const world=q=>({x:this.actor.x+(q.x-cycle.origin.x)*cycle.scale*cycle.flip,
        y:this.actor.y+(q.y-cycle.origin.y)*cycle.scale});
      foot.worldHeel=world(foot.heel);foot.worldToe=world(foot.toe);foot.position=foot.pivot==='toe'?foot.worldToe:foot.worldHeel;
    }
  }
  groundAtRest(blend){
    const c=this.cycle,inner=c.inner,pose=c.pose,sideView=this.sector.view==='side';
    const down=sideView?vec(0,1):vec(0,VERTICAL,DEPTH),pending=[];
    let bodySettle=0;
    const set=(name,m)=>{const b=c.a.bones[name];if(b)pose.matrices.set(m,b.index*9);};
    for(const side of SIDES){
      const f=pose.feet[side],leg=c.a.legs[side],r=inner.legs[side],sourceHeel=p(leg.sole.heel),sourceToe=p(leg.sole.toe);
      const originalAngle=f.angle,flatAngle=sideView?r.flatAngle:0,flatVector=rotate(sub(sourceToe,sourceHeel),flatAngle);
      let targetHeel=copyPoint(f.heel);
      if(f.state==='swing'){
        if(sideView)targetHeel.y=c.origin.y;
        else{
          const t=(f.phase-.55)/.45,v=sub(sourceToe,sourceHeel),off=sub(v,rotate(v,16*Math.PI/180*inner.forward.x));
          // Undo the already-approved toe-release carry and lift, while
          // retaining this shoe's current position on the ground plane.
          targetHeel=add(targetHeel,vec(-off.x*(1-smooth(t)),f.lift/c.scale-off.y*(1-smooth(t))));
        }
      }else if(f.pivot==='toe')targetHeel=sub(f.toe,flatVector);
      const heel=mix(f.heel,targetHeel,blend),angle=originalAngle+(flatAngle-originalAngle)*blend;
      const matrix=rigidAt(sourceHeel,heel,angle),ankle=transform(matrix,p(leg.ankle)),delta=sub(ankle,f.ankle);
      const chain=pose.modelJoints?.['leg'+side]||pose.joints['leg'+side],hip=chain[0];
      const target=sideView?ankle:add(f.ankle3,vec(delta.x,delta.y,delta.y*DEPTH/VERTICAL));
      const v=sub(target,hip),along=dot(v,down),across=Math.max(0,dot(v,v)-along*along),reach=r.l1+r.l2-1e-4;
      if(across>=reach*reach){this.metrics.settleBlocked++;return;}
      bodySettle=Math.max(bodySettle,along-Math.sqrt(reach*reach-across));
      pending.push({side,f,leg,r,sourceToe,heel,angle,matrix,ankle,chain,hip,target});
    }
    // A raised swing ankle sometimes cannot be lowered with a perfectly fixed
    // pelvis. Settle the torso once by the analytically required few pixels;
    // do not lengthen either leg or continue the walk phase in place.
    bodySettle=Math.max(0,bodySettle);
    const bodyWorld=bodySettle*down.y*c.scale;
    if(bodyWorld>this.height*.035){this.metrics.settleBlocked++;return;}
    this.metrics.maxRestBodySettleWorld=Math.max(this.metrics.maxRestBodySettleWorld,bodyWorld);
    const body=mul(down,bodySettle);
    if(bodySettle>0){
      for(const name of ['Root','Pelvis','Torso','Neck','Head','Clavicle_L','Clavicle_R','Arm_Upper_L','Arm_Upper_R','Arm_Lower_L','Arm_Lower_R','Hand_L','Hand_R']){
        const b=c.a.bones[name];if(b){pose.matrices[b.index*9+6]+=body.x;pose.matrices[b.index*9+7]+=body.y;}}
      for(const side of SIDES)pose.joints['arm'+side]=pose.joints['arm'+side].map(q=>add(q,body));
    }
    for(const candidate of pending){
      const {side,f,leg,r,sourceToe,heel,angle,matrix,ankle,chain,target}=candidate,hip=add(candidate.hip,body);
      const pole=unit(sub(chain[1],candidate.hip)),ik=solveIK(hip,target,r.l1,r.l2,pole),residual=ik.error*c.scale;
      this.metrics.maxSettleIKResidual=Math.max(this.metrics.maxSettleIKResidual,residual);
      if(residual>.05){this.metrics.settleBlocked++;continue;}
      set('Leg_Upper_'+side,segmentMatrix(p(leg.hip),p(leg.knee),hip,ik.knee));
      set('Leg_Lower_'+side,segmentMatrix(p(leg.knee),p(leg.ankle),ik.knee,ik.ankle));set('Foot_'+side,matrix);
      pose.joints['leg'+side]=[hip,ik.knee,ik.ankle].map(q=>vec(q.x,q.y));
      if(pose.modelJoints)pose.modelJoints['leg'+side]=[hip,ik.knee,ik.ankle];
      this.metrics.maxSettleBoneError=Math.max(this.metrics.maxSettleBoneError,
        Math.abs(length(sub(ik.knee,hip))-r.l1)*c.scale,Math.abs(length(sub(ik.ankle,ik.knee))-r.l2)*c.scale);
      f.heel=heel;f.toe=transform(matrix,sourceToe);f.ankle=ankle;f.angle=angle;f.matrix=matrix;f.lift*=1-blend;
      if(!sideView)f.ankle3=target;
      if(blend>=1-EPS){f.state='rest-planted';f.pivot='sole';f.lift=0;}
    }
  }
  snapshot(){return{role:this.role,sector:this.sector.id,sourceView:this.sector.view,phase:this.phase,moving:this.moving,
    totalDistance:this.totalDistance,restBlend:this.restBlend,velocity:{...this.lastVelocity},frameFootOffset:{...this.frameFootOffset},
    metrics:{...this.metrics},cycleDistance:this.cycle.cycleDistance,feet:Object.fromEntries(Object.entries(this.pose.feet).map(([s,f])=>[s,
      {physicalSide:f.physicalSide,state:f.state,pivot:f.pivot,phase:f.phase,lift:f.lift,position:copyPoint(f.position)}]))};}
}

// Preserve the existing world's ground-plane travel speed. This is not a pose
// deformation and must be applied by its movementScale hook, before CCD.
export function strideProjection(direction){return 1/(Math.hypot(direction.x,direction.y/.42)||1);}
