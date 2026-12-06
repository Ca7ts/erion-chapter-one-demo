import {vec,add,sub,mul,length,p,clamp,smooth,identity,rigidAt,transform,segmentMatrix,solveIK} from './math.mjs?v=9e74623a0a36e0e3';

// Analytic, repeatable side-view cycle. Uses existing automatic joints and the
// unchanged R12 material surfaces. A step is the distance between opposite heel
// contacts, not the full same-foot stride. No new joint locations are invented.
const TAU=Math.PI*2, SIDES=['L','R'], radians=d=>d*Math.PI/180;
const len2=v=>Math.hypot(v.x,v.y);
const rotate=(v,a)=>vec(v.x*Math.cos(a)-v.y*Math.sin(a),v.x*Math.sin(a)+v.y*Math.cos(a));
const hermite=(a,b,va,vb,t)=>a*(2*t*t*t-3*t*t+1)+b*(-2*t*t*t+3*t*t)+va*(t*t*t-2*t*t+t)+vb*(t*t*t-t*t);

export class SpriteWalkCycle {
  constructor(rig,{height=134,speed=height*.416}={}) {
    if(rig.anchors?.manualJointCoordinates!==false)throw Error('Automatic original skeleton required');
    this.rig=rig;this.a=rig.anchors;this.height=height;this.speed=speed;
    // The previous .45H step forced short projected legs into a large
    // crouch/rise. Use a natural shorter step, not longer/stretched legs.
    this.scale=height/this.a.sourceAlphaBBox.height;this.stepLength=.26*height;
    this.cycleDistance=2*this.stepLength;this.duration=this.cycleDistance/speed;
    this.stanceFraction=.55;this.actor={x:0,y:0};this.offset=vec(0,0);
    this.origin=vec(this.a.pelvis[0],this.a.groundY);this.flip=1;
    this.pose={origin:this.origin,flip:1,matrices:new Float32Array(24*9),joints:{}};
    this.legs={};this.arms={};
    for(const side of SIDES){
      const l=this.a.legs[side],a=this.a.arms[side],heel=p(l.sole.heel),toe=p(l.sole.toe);
      this.legs[side]={hip:p(l.hip),knee:p(l.knee),ankle:p(l.ankle),heel,toe,
        l1:len2(sub(p(l.knee),p(l.hip))),l2:len2(sub(p(l.ankle),p(l.knee))),
        flatAngle:-Math.atan2(toe.y-heel.y,toe.x-heel.x)};
      this.arms[side]={shoulder:p(a.shoulder),elbow:p(a.elbow),wrist:p(a.wrist),
        l1:len2(sub(p(a.elbow),p(a.shoulder))),l2:len2(sub(p(a.wrist),p(a.elbow)))};
    }
    // Center the foot track on this source's actual hip/ankle geometry. A heel
    // is behind an ankle: centering the heels alone biases both legs forward.
    // This is a root/track calibration, not a change to joints or step length.
    this.trackShift=0;const samples=512;
    const sampleFeet=Array.from({length:samples},(_,i)=>SIDES.map(s=>this.footAt(s,i/samples)));
    const required=(i,shift)=>{
      let drop=0;const angle=radians(.3)*Math.sin(TAU*i/samples),M=rigidAt(p(this.a.pelvis),p(this.a.pelvis),angle);
      for(let j=0;j<2;j++){const l=this.legs[SIDES[j]],ankle=sampleFeet[i][j].ankle,hip=transform(M,l.hip),dx=ankle.x+shift-hip.x,reach=(l.l1+l.l2)*.998;
        if(Math.abs(dx)>=reach)return Infinity;
        drop=Math.max(drop,ankle.y-hip.y-Math.sqrt(reach*reach-dx*dx));}
      return drop;
    };
    const worst=shift=>Math.max(...sampleFeet.map((_,i)=>required(i,shift)));
    let lo=-height*.15/this.scale,hi=height*.15/this.scale;
    for(let k=0;k<32;k++){const x=lo+(hi-lo)/3,y=hi-(hi-lo)/3;if(worst(x)<worst(y))hi=y;else lo=x;}
    this.trackShift=(lo+hi)*.5;const raw=sampleFeet.map((_,i)=>required(i,this.trackShift));
    if(raw.some(x=>!Number.isFinite(x)))throw Error('Requested step exceeds original leg reach');
    this.supportDrop=Math.max(...raw);
    // Small continuous double-step body motion, bounded to .5% of height.
    // Choose the lowest baseline that reaches every original foot target.
    // The shorter stride keeps this baseline upright instead of hiding the
    // old long-stride squat behind a flattened animation curve.
    const bob=raw.map((_,i)=>height*.0025/this.scale*(1+Math.cos(TAU*2*i/samples)));
    const baseline=Math.max(0,...raw.map((drop,i)=>drop-bob[i]))+.025/this.scale;
    this.supportTable=raw.map((_,i)=>baseline+bob[i]);
    this.supportBaselineWorld=baseline*this.scale;
    if(Math.max(...this.supportTable)*this.scale>height*.035)throw Error('Short step still requires an excessively low support posture');
    this.setPhase(0);
  }
  footAt(side,phase){
    const offset=side==='L'?0:.5,absolute=phase+offset,n=Math.floor(absolute),q=absolute-n,l=this.legs[side],st=this.stanceFraction;
    const stride=this.cycleDistance/this.scale,advance=this.stepLength*.5/this.scale;
    const landingX=this.origin.x+advance+(this.trackShift||0)+(n-offset-phase)*stride;
    let angle,heel,state,pivot;
    const footVector=sub(l.toe,l.heel),flatFoot=rotate(footVector,l.flatAngle);
    if(q<.12){angle=l.flatAngle-radians(14)*(1-smooth(q/.12));heel=vec(landingX,this.origin.y);state='heel-loading';pivot='heel';}
    else if(q<.40){angle=l.flatAngle;heel=vec(landingX,this.origin.y);state='flat-support';pivot='sole';}
    else if(q<st){angle=l.flatAngle+radians(18)*smooth((q-.40)/(st-.40));
      const toe=vec(landingX+flatFoot.x,this.origin.y);heel=sub(toe,rotate(footVector,angle));state='toe-push';pivot='toe';}
    else {
      const s=(q-st)/(1-st),toeOff=sub(vec(flatFoot.x,0),rotate(footVector,l.flatAngle+radians(18)));
      // Hermite endpoint velocities match planted foot motion. The toe-off
      // endpoint starts already raised; the heel returns with zero lift slope.
      const start=advance-st*stride+toeOff.x,end=advance;
      const x=hermite(start,end,-stride*(1-st),-stride*(1-st),s);
      const lift=this.height*.018/this.scale*Math.sin(Math.PI*s)**2;
      heel=vec(this.origin.x+x+(this.trackShift||0),this.origin.y+toeOff.y*(1-smooth(s))-lift);
      angle=l.flatAngle+radians(18)+(radians(-14)-radians(18))*smooth(s);
      state='swing';pivot=null;
    }
    const matrix=rigidAt(l.heel,heel,angle),toe=transform(matrix,l.toe),ankle=transform(matrix,l.ankle);
    const world=v=>vec((v.x-this.origin.x)*this.scale+phase*this.cycleDistance,(v.y-this.origin.y)*this.scale);
    return {side,phase:q,state,pivot,angle,heel,toe,ankle,matrix,worldHeel:world(heel),worldToe:world(toe),lift:Math.max(0,this.origin.y-Math.max(heel.y,toe.y))*this.scale};
  }
  setPhase(phase){
    if(!Number.isFinite(phase))throw Error('Finite cycle phase required');
    this.phase=phase;this.actor.x=phase*this.cycleDistance;
    const matrices=this.pose.matrices;for(let i=0;i<24;i++)matrices.set(identity(),i*9);
    const set=(name,m)=>{const b=this.a.bones[name];if(b)matrices.set(m,b.index*9);};
    const cycle=phase-Math.floor(phase),sample=cycle*this.supportTable.length,index=Math.floor(sample),t=sample-index;
    const support=this.supportTable[index]*(1-t)+this.supportTable[(index+1)%this.supportTable.length]*t;
    const body=vec(0,support),torsoAngle=radians(.5)*Math.sin(TAU*cycle),pelvisAngle=radians(.3)*Math.sin(TAU*cycle);
    const pelvis=rigidAt(p(this.a.pelvis),add(p(this.a.pelvis),body),pelvisAngle);
    const thorax=p(this.a.bones.Torso.head),torso=rigidAt(thorax,transform(pelvis,thorax),torsoAngle);
    set('Root',pelvis);set('Pelvis',pelvis);for(const b of ['Torso','Neck','Head','Clavicle_L','Clavicle_R'])set(b,torso);
    const joints={},feet={},elbowDegrees={},residuals={},boneErrors={};
    for(const side of SIDES){
      const l=this.legs[side],f=feet[side]=this.footAt(side,phase),hip=transform(pelvis,l.hip);
      const ik=solveIK(hip,f.ankle,l.l1,l.l2,vec(1,0,0));
      joints['leg'+side]=[hip,ik.knee,f.ankle];set('Leg_Upper_'+side,segmentMatrix(l.hip,l.knee,hip,ik.knee));set('Leg_Lower_'+side,segmentMatrix(l.knee,l.ankle,ik.knee,f.ankle));set('Foot_'+side,f.matrix);
      residuals[side]=ik.error*this.scale;boneErrors[side]=Math.max(Math.abs(len2(sub(ik.knee,hip))-l.l1),Math.abs(len2(sub(f.ankle,ik.knee))-l.l2))*this.scale;
      const a=this.arms[side],shoulder=transform(torso,a.shoulder),q=cycle+(side==='L'?0:.5);
      // Whole-arm pendulum from the shoulder: 45 degrees total travel. The
      // elbow is nearly extended (4 degrees of relaxed flexion), not held in
      // the previous 90-degree bent pose. Both original bone lengths stay fixed.
      const upperAngle=Math.PI/2+radians(22.5)*Math.cos(TAU*q)+torsoAngle;
      const lowerAngle=upperAngle-radians(4);
      const elbow=add(shoulder,vec(Math.cos(upperAngle)*a.l1,Math.sin(upperAngle)*a.l1));
      const wrist=add(elbow,vec(Math.cos(lowerAngle)*a.l2,Math.sin(lowerAngle)*a.l2));
      set('Arm_Upper_'+side,segmentMatrix(a.shoulder,a.elbow,shoulder,elbow));set('Arm_Lower_'+side,segmentMatrix(a.elbow,a.wrist,elbow,wrist));
      set('Hand_'+side,rigidAt(a.wrist,wrist,lowerAngle-Math.atan2(a.wrist.y-a.elbow.y,a.wrist.x-a.elbow.x)));
      joints['arm'+side]=[shoulder,elbow,wrist];elbowDegrees[side]=176;
    }
    Object.assign(this.pose,{joints,feet,pelvisAngle,torsoAngle,flip:1,sector:'E',moving:true,origin:this.origin});
    this.metrics={elbowDegrees,boneErrors,ikResiduals:residuals,bodyDropWorld:support*this.scale,bobWorld:(support-Math.min(...this.supportTable))*this.scale,trackShiftWorld:this.trackShift*this.scale,supportBaselineWorld:this.supportBaselineWorld,armSwingTotalDegrees:45};
    return this.pose;
  }
  snapshot(){return {phase:this.phase,duration:this.duration,stepLength:this.stepLength,stepHeightRatio:this.stepLength/this.height,cycleDistance:this.cycleDistance,stanceFraction:this.stanceFraction,metrics:this.metrics,feet:this.pose.feet,visualAccepted:false,gameIntegrated:false};}
}
