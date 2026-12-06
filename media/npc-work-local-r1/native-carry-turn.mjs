// Work-only carry grip constraints. No DOM, loading or global actor mutation.
// Original bone lengths and the same physical hand survive source-view flips.
import {p,sub,add,mul,dot,length,unit,transform,segmentMatrix,rigidAt,solveIK} from './assets/core/math.mjs?v=a5e6bf48df7cbeb4';
import {sectorById,sectorForVector} from './assets/core/view-sectors.mjs?v=a5e6bf48df7cbeb4';
const degrees=180/Math.PI,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export const carryingSourceSide=(cycle,physicalSide='L')=>cycle.flip<0?(physicalSide==='L'?'R':'L'):physicalSide;
export function sampleCarryArm(c,physicalSide='L'){
 const a=c.a||c.rig.anchors,side=carryingSourceSide(c,physicalSide),arm={...a.arms[side],palm:c.rig.carryGrip?.contacts?.[side]||c.rig.workGrip?.contacts?.[side]||a.arms[side].palm},tm=c.pose.matrices.slice(a.bones.Torso.index*9,a.bones.Torso.index*9+9);
 const shoulder=transform(tm,p(arm.shoulder)),elbow=transform(tm,p(arm.elbow)),wrist=transform(tm,p(arm.wrist)),palm=transform(tm,p(arm.palm)),axis=unit(sub(palm,shoulder)),sidePole=sub(sub(elbow,shoulder),mul(axis,dot(sub(elbow,shoulder),axis)));
 const local=q=>({x:(q.x-c.origin.x)*c.scale*c.flip+(c.offset?.x||0),y:(q.y-c.origin.y)*c.scale+(c.offset?.y||0)});
 return{a,side,arm,tm,shoulder,elbow,wrist,palm,pole:unit(sidePole),l1:length(sub(p(arm.elbow),p(arm.shoulder))),l2:length(sub(p(arm.wrist),p(arm.elbow))),palmLength:length(sub(p(arm.palm),p(arm.elbow))),local,restGrip:local(palm)};
}

// Validate one hand position against the whole gait, not one photograph.
// A fixed pole per source view prevents an elbow changing branch mid-step.
export function planCarryWorkspace(cycles,{physicalSide='R',phases=[0,.125,.25,.375,.5,.625,.75,.875],bounds={minX:-12,maxX:12,minY:-79,maxY:-62},step=1,maxShoulderDegrees=34,maxElbowDegrees=145,extraChecks=[]}={}){
 const views=[...cycles].map(c=>{const q=new c.constructor(c.rig,{sector:c.sector,mirror:c.flip,height:c.height,speed:c.speed});return{cycle:q,id:c.sector.id};});
 let best=null;for(let y=bounds.minY;y<=bounds.maxY;y+=step)for(let x=bounds.minX;x<=bounds.maxX;x+=step){const target={x,y},rows=[];if(extraChecks.some(check=>!check(target)))continue;let failed=false;
  for(const view of views){const options=[];for(const poleSign of [1,-1]){let maxShoulder=0,maxElbow=0,maxResidual=0;for(const phase of phases){view.cycle.setPhase(phase);const q=solveCarryGrip(view.cycle,target,{physicalSide,poleSign,maxShoulderDegrees,maxElbowDegrees});maxShoulder=Math.max(maxShoulder,q.shoulderDegrees);maxElbow=Math.max(maxElbow,q.elbowDegrees);maxResidual=Math.max(maxResidual,q.residual);if(!q.reachable){maxResidual=Infinity;break;}}
   if(Number.isFinite(maxResidual))options.push({id:view.id,poleSign,maxShoulder,maxElbow,maxResidual});
  }if(!options.length){failed=true;break;}rows.push(options.sort((a,b)=>a.maxShoulder-b.maxShoulder)[0]);}
  if(failed)continue;const maxShoulder=Math.max(...rows.map(v=>v.maxShoulder)),score=maxShoulder+Math.abs(x)*.35+Math.abs(y+68)*.15;
  if(!best||score<best.score)best={target,physicalSide,views:rows,poles:Object.fromEntries(rows.map(r=>[r.id,r.poleSign])),maxShoulder,score};
 }return best;
}

export const yawCarryTarget=(angle,workspace)=>({x:-workspace.radius*Math.sin(angle),y:workspace.y});
export function planYawCarryWorkspace(cycles,{physicalSide='R',phases=[0,.25,.5,.75],maxShoulderDegrees=34,extraChecks=[]}={}){
 const views=[...cycles].map(c=>({cycle:new c.constructor(c.rig,{sector:c.sector,mirror:c.flip,height:c.height,speed:c.speed}),id:c.sector.id,angle:c.sector.angle*Math.PI/180}));let best=null;
 for(let radius=14;radius<=22;radius++)for(let y=-74;y<=-65;y++){const workspace={radius,y},target=yawCarryTarget(135*Math.PI/180,workspace);if(extraChecks.some(check=>!check(target)))continue;let failed=false;const rows=[];
  for(const v of views){const options=[];for(const poleSign of [1,-1]){let ok=true,shoulder=0,elbow=0;for(const phase of phases){v.cycle.setPhase(phase);for(const delta of [-26.5,-13.25,0,13.25,26.5]){const q=solveCarryGrip(v.cycle,yawCarryTarget(v.angle+delta*Math.PI/180,workspace),{physicalSide,poleSign,maxShoulderDegrees});shoulder=Math.max(shoulder,q.shoulderDegrees);elbow=Math.max(elbow,q.elbowDegrees);if(!q.reachable){ok=false;break;}}if(!ok)break;}if(ok)options.push({id:v.id,poleSign,shoulder,elbow});}
   if(!options.length){failed=true;break;}rows.push(options.sort((a,b)=>a.shoulder-b.shoulder)[0]);
  }if(failed)continue;const maxShoulder=Math.max(...rows.map(r=>r.shoulder)),score=maxShoulder+Math.abs(radius-18)*.2+Math.abs(y+69)*.4;
  if(!best||score<best.score)best={...workspace,target,physicalSide,views:rows,poles:Object.fromEntries(rows.map(r=>[r.id,r.poleSign])),maxShoulder,score};
 }return best;
}
export function solveCarryGrip(c,target,{physicalSide='L',apply=false,maxShoulderDegrees=38,maxElbowDegrees=145,poleSign=1}={}){
 const r=sampleCarryArm(c,physicalSide),src={x:c.origin.x+(target.x-(c.offset?.x||0))/c.scale/c.flip,y:c.origin.y+(target.y-(c.offset?.y||0))/c.scale};
 // Treat the elbow-to-palm vector as a rigid extension of the forearm.
 // Solving this two-link chain pins the handle exactly without iteration,
 // hand scaling, or lengthening an unreachable arm.
 const sol=solveIK(r.shoulder,src,r.l1,r.palmLength,mul(r.pole,poleSign)),fm=segmentMatrix(p(r.arm.elbow),p(r.arm.palm),sol.knee,sol.ankle),wrist=transform(fm,p(r.arm.wrist));
 const up0=Math.atan2(r.elbow.y-r.shoulder.y,r.elbow.x-r.shoulder.x),up=Math.atan2(sol.knee.y-r.shoulder.y,sol.knee.x-r.shoulder.x),u=unit(sub(sol.knee,r.shoulder)),v=unit(sub(wrist,sol.knee)),elbowDegrees=Math.acos(Math.max(-1,Math.min(1,dot(u,v))))*degrees;
 const shoulderDegrees=Math.abs(wrap(up-up0))*degrees,residual=sol.error*c.scale,lengthError=Math.max(Math.abs(length(sub(sol.knee,r.shoulder))-r.l1),Math.abs(length(sub(wrist,sol.knee))-r.l2))*c.scale;
 const result={side:r.side,physicalSide,target:{...target},palm:r.local(sol.ankle),shoulderDegrees,elbowDegrees,residual,lengthError,reachable:residual<.001&&shoulderDegrees<=maxShoulderDegrees&&elbowDegrees<=maxElbowDegrees,source:{shoulder:r.shoulder,elbow:sol.knee,wrist,palm:sol.ankle}};
 if(apply){if(!result.reachable)throw Error('Carry target is outside the original arm workspace');
  for(const[name,m]of[['Arm_Upper_'+r.side,segmentMatrix(p(r.arm.shoulder),p(r.arm.elbow),r.shoulder,sol.knee)],['Arm_Lower_'+r.side,fm],['Hand_'+r.side,fm]])c.pose.matrices.set(m,r.a.bones[name].index*9);
  c.pose.joints['arm'+r.side]=[r.shoulder,sol.knee,wrist];
  const matrix=name=>c.pose.matrices.subarray(r.a.bones[name].index*9,r.a.bones[name].index*9+9),upper=matrix('Arm_Upper_'+r.side),lower=matrix('Arm_Lower_'+r.side),hand=matrix('Hand_'+r.side);
  result.renderedPalm=r.local(transform(hand,p(r.arm.palm)));result.renderedGripError=Math.hypot(result.renderedPalm.x-target.x,result.renderedPalm.y-target.y);
  result.renderedLengthError=Math.max(Math.abs(length(sub(transform(upper,p(r.arm.elbow)),transform(upper,p(r.arm.shoulder))))-r.l1),Math.abs(length(sub(transform(lower,p(r.arm.wrist)),transform(lower,p(r.arm.elbow))))-r.l2))*c.scale;
  result.renderedJointGap=length(sub(transform(upper,p(r.arm.elbow)),transform(lower,p(r.arm.elbow))))*c.scale;
 }
 return result;
}
export function findSharedCarryGrip(cycles,{physicalSide='L',bounds={minX:-30,maxX:30,minY:-103,maxY:-60},step=1,maxShoulderDegrees=30,maxElbowDegrees=145,preferred={x:0,y:-76},minTravel=false,poles=[1]}={}){
 const rest=cycles.map(c=>sampleCarryArm(c,physicalSide).restGrip);
 let best=null;for(let y=bounds.minY;y<=bounds.maxY;y+=step)for(let x=bounds.minX;x<=bounds.maxX;x+=step){const target={x,y},solutions=cycles.map(c=>poles.map(poleSign=>({...solveCarryGrip(c,target,{physicalSide,maxShoulderDegrees,maxElbowDegrees,poleSign}),poleSign})).sort((a,b)=>Number(b.reachable)-Number(a.reachable)||a.shoulderDegrees-b.shoulderDegrees)[0]);if(solutions.some(s=>!s.reachable))continue;
  const maxShoulder=Math.max(...solutions.map(s=>s.shoulderDegrees)),score=minTravel?rest.reduce((s,p)=>s+Math.hypot(x-p.x,y-p.y),0)+maxShoulder*.12:maxShoulder+Math.hypot(x-preferred.x,y-preferred.y)*.35;
  if(!best||score<best.score)best={target,solutions,maxShoulder,score};
 }return best;
}

export class CarryWalkGrip {
 constructor(gait,rigs,{physicalSide='R',extraChecks=[]}={}){
  this.gait=gait;this.physicalSide=physicalSide;this.originalCycles=gait.cycles;
  this.cycles=new Map([...gait.cycles].map(([id,c])=>[id,new c.constructor(rigs.get(id)||rigs.get(c.rig)||c.rig,{sector:c.sector,mirror:c.flip,height:c.height,speed:c.speed})]));
  this.workspace=planCarryWorkspace(this.cycles.values(),{physicalSide,extraChecks});
  if(!this.workspace)throw Error('No original-length carry workspace exists for these grip materials');
  this.workReady=false;this.active=false;this.turn=null;this.metrics={frames:0,maxGripError:0,maxLengthError:0,maxRenderedJointGap:0,maxShoulderDegrees:0,maxElbowDegrees:0,maxBucketLocalJump:0};
 }
 activate(){if(this.active)return;this.active=true;const g=this.gait;g.cycles=this.cycles;g.cycle=this.cycles.get(g.sector.id);g.renderPose();}
 deactivate(){if(!this.active)return;const g=this.gait;this.active=false;g.cycles=this.originalCycles;g.cycle=this.originalCycles.get(g.sector.id);g.renderPose();this.previousTarget=null;}
 attachMotion(world){const physics=world?.debug?.gamePhysics;if(!physics||this.motionWorld===world)return;const prior=physics.movementScale;physics.movementScale=(actor,direction,dt)=>{const scale=prior?.(actor,direction,dt)??1;if(!this.active||actor!==this.gait.actor)return scale;if(this.turn&&!this.turn.complete)return 0;const desired=sectorForVector(direction.x*54,direction.y*54,this.gait.sector),delta=Math.abs(wrap((desired.angle-this.gait.sector.angle)*Math.PI/180));if(delta>Math.PI/4+.001){this.startTurn(desired.id,'walking');return 0;}return scale;};this.motionWorld=world;}
 setSector(id){const g=this.gait;g.sector=sectorById(id);g.cycle=g.cycles.get(id);g.renderPose();}
 beginFromWork({sector='SW',toward=null}={}){this.activate();this.turn=null;this.workReady=false;this.setSector(sector);this.gait.resetPosition();if(toward){const d=sectorForVector(toward.x-this.gait.actor.x,toward.y-this.gait.actor.y,this.gait.sector,{minimumSpeed:.0001});if(d.id!==sector)this.startTurn(d.id,'departure');}return this;}
 startTurn(sector,reason){this.activate();const ids=['E','SE','S','SW','W','NW','N','NE'],start=ids.indexOf(this.gait.sector.id),end=ids.indexOf(sector),clockwise=(end-start+8)%8,direction=clockwise<=4?1:-1,count=Math.min(clockwise,8-clockwise);this.turn={elapsed:0,path:Array.from({length:count+1},(_,i)=>ids[(start+direction*i+8)%8]),target:sector,reason,complete:false};this.workReady=false;return this;}
 beginToWork({sector='SW'}={}){return this.startTurn(sector,'arrival');}
 before(dt){if(!this.turn||this.turn.complete)return;this.gait.actor._blocked=0;this.gait.actor._replanIn=Math.max(.2,this.gait.actor._replanIn||0);this.turn.elapsed+=Math.max(0,Math.min(.1,dt));const index=Math.min(this.turn.path.length-1,Math.floor(Math.max(0,this.turn.elapsed-.18)/.12));this.setSector(this.turn.path[index]);if(this.turn.elapsed>=this.turn.path.length*.12+.30){this.setSector(this.turn.target);this.turn.complete=true;if(this.turn.reason==='arrival')this.workReady=true;else this.turn=null;}}
 apply(){this.activate();const g=this.gait;if(this.turn)this.setSector(this.turn.path[Math.min(this.turn.path.length-1,Math.floor(Math.max(0,this.turn.elapsed-.18)/.12))]);const c=g.cycle,id=g.sector.id;
  const result=solveCarryGrip(c,this.workspace.target,{physicalSide:this.physicalSide,poleSign:this.workspace.poles[id],apply:true,maxShoulderDegrees:38});
  this.holdingSourceSide=result.side;this.propBehind=result.side!==(c.rig.selfDepth?.nearArm||'R');this.metrics.frames++;for(const[k,v]of[['maxGripError',result.renderedGripError],['maxLengthError',result.renderedLengthError],['maxRenderedJointGap',result.renderedJointGap],['maxShoulderDegrees',result.shoulderDegrees],['maxElbowDegrees',result.elbowDegrees]])this.metrics[k]=Math.max(this.metrics[k],v);
  if(this.previousTarget)this.metrics.maxBucketLocalJump=Math.max(this.metrics.maxBucketLocalJump,Math.hypot(result.palm.x-this.previousTarget.x,result.palm.y-this.previousTarget.y));this.previousTarget={...result.palm};this.last=result;
  return{...result,world:{x:g.actor.x+result.palm.x,y:g.actor.y+result.palm.y},propBehind:this.propBehind,sector:id};
 }
}
