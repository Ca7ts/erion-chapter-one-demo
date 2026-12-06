// Operates the village's painted vertical olive wheel. The long removable
// push handle is a held tool; no extra mill, base, table, or ground collider.
import {WorkCycle} from '../../npc-work-local-r1/assets/work-motion.mjs';

const SCALE=.56, TAU=Math.PI*2;
const vec=(x,y)=>({x,y}),distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const copy=p=>({x:p.x,y:p.y});
// A short reversible roller, not an invented centre spindle or fixed grinder.
// Circle radius is a local mechanical unit. The oblique projection is fitted
// to this painted cylinder; it is explicitly not a recovered 3D camera.
export const MILL_ROLLING={radius:55,halfTravel:12,front:{x:788,y:327},
 rollingProjection:{x:44/55,y:17/55},verticalProjection:50/55,
 bedElevationProjected:80,
 axleEnd:{x:735,y:350},axialOffset:{x:31,y:-23*31/53},
 limitation:'原磨盤內有界往返滾碾；圓輪機構與接地運算，透視為原畫的2.5D近似。未宣稱整圈迴轉或完整3D重建。'};
export const MILL_STATION={
 id:'mill',point:[790,535],cycleOptions:{mirror:-1},
 sceneBinding:{mode:'existing',nativeId:'oilhouse-olive-wheel',footY:470*SCALE,
  anchors:{'mill-pivot':{x:788*SCALE,y:327*SCALE},'mill-handle':{x:735*SCALE,y:350*SCALE}},
  mechanism:'existing-vertical-olive-wheel-reciprocating-rolling',
  limitation:MILL_ROLLING.limitation}
};

// Keep the original rear wall/structure. Only the clearly painted front aisle
// is restored; the basin, baskets, masonry and wall remain blocked.
// All coordinates in this export are native atlas pixels (3072 × 2048).
export const MILL_GEOMETRY={
 coordinateSpace:'native-3072',replaceBlock:'oilhouse',
 base:'M88 232 L402 188 956 308 968 450 898 540 865 547 860 482 748 482 748 580 562 604 176 566 70 468Z',
 addBlocks:[
  {id:'oilhouse-wheel-basin',path:'M676 391 Q782 343 911 383 L924 422 915 451 Q827 485 733 465 L683 444Z'},
  {id:'oilhouse-olive-baskets',path:'M588 466 Q625 446 658 462 L674 455 Q709 453 736 471 L735 504 Q698 524 662 511 L642 520 590 502Z'},
  {id:'oilhouse-front-pier',path:'M555 397 L590 380 630 396 637 437 615 458 569 453 550 432Z'}
 ],
 // This is an opening in the broad old building foreground. Redraw the actual
 // wheel/basin with its own front base, instead of covering a worker with paving.
 // Single union contour (wheel silhouette + aisle), not two overlapping holes:
 // even/odd clipping would otherwise restore the old static wheel at overlaps.
 depthOpening:'M676 393 L676 365 Q698 343 731 337 L731 278 Q760 246 815 249 Q858 248 876 299 L883 340 Q905 344 922 368 L925 422 916 450 Q892 460 866 465 L866 525.293333 740 559.733333 740 469.5 737 469 684 445Z',
 wheelDepth:{id:'oilhouse-olive-wheel',box:[672,246,929,481],
  path:'M676 393 L676 365 Q698 343 731 337 L731 278 Q760 246 815 249 Q858 248 876 299 L883 340 Q905 344 922 368 L925 422 916 450 Q829 484 737 469 L684 445Z',base:470},
 station:[790,535],footRadius:14.3
};

export function createNativeMillCycle(rig,{height=133.92857142857142,mirror=-1,...options}={}){
 loadMillArt();
 const cycle=new WorkCycle(rig,'mill',{height,mirror,...options});
 const baseSet=cycle.setTime.bind(cycle),point=options.point||MILL_STATION.point;
 baseSet(0);const rest=copy(cycle.hands.L.palm),coupler={x:MILL_ROLLING.axleEnd.x-point[0],y:MILL_ROLLING.axleEnd.y-point[1]};
 const rodLength=distance(rest,coupler),neutralShift=copy(cycle._targetShift);let halfTravel=MILL_ROLLING.halfTravel;
 cycle.setTime=function(time){
  // Push/pull moves the wheel axis, socket and hand as one rigid assembly.
  // The rolling contact law is signed s + R*phi = 0, including the return.
  this._targetShift=copy(neutralShift);baseSet(time);
  // Zero speed and acceleration at the loop boundary: a heavy roller does not
  // jump immediately to its maximum speed when the worker begins the job.
  const phaseAngle=TAU*this.phase-Math.sin(TAU*this.phase),travel=halfTravel*Math.sin(phaseAngle),angle=-travel/MILL_ROLLING.radius,
   displacement={x:MILL_ROLLING.rollingProjection.x*travel,y:MILL_ROLLING.rollingProjection.y*travel},
   desired={x:rest.x+displacement.x,y:rest.y+displacement.y},movingAxle={x:coupler.x+displacement.x,y:coupler.y+displacement.y};
  const shift={x:(desired.x-this.hands.L.palm.x)/this.scale/this.flip,y:(desired.y-this.hands.L.palm.y)/this.scale};
  this._targetShift={x:neutralShift.x+shift.x,y:neutralShift.y+shift.y};baseSet(time);
  this.nativeMill={coupler:copy(movingAxle),grip:copy(desired),restGrip:copy(rest),radius:MILL_ROLLING.radius,rodLength,angle,faceAngle:angle,travel,displacement,
   centre:{x:MILL_ROLLING.front.x+displacement.x,y:MILL_ROLLING.front.y+displacement.y},
   contact:{x:MILL_ROLLING.front.x+displacement.x,y:MILL_ROLLING.front.y+50+displacement.y},
   groundContact:{x:MILL_ROLLING.front.x+displacement.x,y:MILL_ROLLING.front.y+50+MILL_ROLLING.bedElevationProjected+displacement.y},
   rollingResidual:Math.abs(travel+MILL_ROLLING.radius*angle),
   groundGap:Math.abs((MILL_ROLLING.bedElevationProjected/MILL_ROLLING.verticalProjection+MILL_ROLLING.radius)-MILL_ROLLING.radius-MILL_ROLLING.bedElevationProjected/MILL_ROLLING.verticalProjection),
   handError:distance(this.hands.L.palm,desired),lengthError:Math.abs(distance(this.hands.L.palm,movingAxle)-rodLength)};
  Object.assign(this.tool,{id:'native-olive-push-handle',pivot:copy(movingAxle),position:copy(this.hands.L.palm),
   attached:true,objectState:Math.cos(phaseAngle)>=0?'pushing-rolling-stone':'pulling-rolling-stone-back',orbitAngle:angle});
  this.stage=Math.cos(phaseAngle)>=0?'推動輪軸・立輪向前滾碾':'握持回拉・立輪反向滾回';
  return this.pose;
 };
 // Reduce only the tool excursion when the existing source art cannot reach;
 // do not enlarge limbs, move the station, or shift the wheel to hide a miss.
 let valid=false;
 for(let attempt=0;attempt<8;attempt++){
  let bad=false;for(let i=0;i<=240;i++){cycle.setTime(cycle.duration*i/240);const m=cycle.metrics;
   if(cycle.nativeMill.handError>.002||m.maxShoulderDeltaDegrees>38||m.maxWristDeltaDegrees>55||m.maxElbowFlexionDegrees>145)bad=true;
  }if(!bad){valid=true;break;}halfTravel*=.85;
 }
 if(!valid)throw Error('Original olive-wheel push handle exceeds reviewed arm reach');
 cycle.setTime(0);return cycle;
}

export function decorateMillLayout(layout,station){
 if(station.actionId!=='mill'||!station.cycle.nativeMill)return layout;
 // The old horizontal runner and its grain outlet do not belong to this scene.
 layout.props=[];layout.effects=[];
 layout.anchors['mill-handle']=copy(station.cycle.nativeMill.grip);
 layout.anchors['mill-pivot']=copy(station.cycle.nativeMill.coupler);
 if(layout.nativeBinding){layout.nativeBinding.mechanism='native-vertical-olive-wheel';layout.nativeBinding.heldExtension=true;}
 return layout;
}

function nativePoint(station,p){return{x:station.origin.x+p.x*station.scale,y:station.origin.y+p.y*station.scale};}
let millArt=null;
function loadMillArt(){
 if(millArt)return millArt;
 const clean=new window.ErionPublishedImage(),stone=new window.ErionPublishedImage();millArt={clean,stone,ready:false,frames:new Map()};
 clean.src=window.ErionAssetURL((window.ErionNPCMediaBase+"media/npc-work-local-r1/assets/native-mill-clean-plate.png"),import.meta.url).href;
 stone.src=window.ErionAssetURL((window.ErionNPCMediaBase+"media/npc-work-local-r1/assets/native-mill-restored-stone.png"),import.meta.url).href;
 Promise.all([clean.decode(),stone.decode()]).then(()=>millArt.ready=true).catch(error=>{millArt.error=String(error);});
 return millArt;
}
export function nativeMillArtStatus(){const a=loadMillArt();return{ready:a.ready,error:a.error||null,cachedFrames:a.frames.size};}
function texTriangle(g,img,src,dst,clip=true){
 const [a,b,c]=src,[p,q,r]=dst,den=(b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y);if(Math.abs(den)<1e-7)return;
 const u=[(c.y-a.y)/den,-(b.y-a.y)/den],v=[-(c.x-a.x)/den,(b.x-a.x)/den],
  A=(q.x-p.x)*u[0]+(r.x-p.x)*u[1],C=(q.x-p.x)*v[0]+(r.x-p.x)*v[1],
  B=(q.y-p.y)*u[0]+(r.y-p.y)*u[1],D=(q.y-p.y)*v[0]+(r.y-p.y)*v[1];
 g.save();if(clip){
  // Adjacent antialiased clips leave a translucent shared edge under normal
  // source-over compositing. Extend only internal edges; the cylinder's outer
  // silhouette is separately clipped and never enlarged.
  const sign=Math.sign((q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x))||1;
  const normals=dst.map((v,i)=>{const w=dst[(i+1)%3],len=Math.hypot(w.x-v.x,w.y-v.y)||1;return{x:sign*(w.y-v.y)/len,y:-sign*(w.x-v.x)/len};});
  const padded=dst.map((v,i)=>{const u=normals[(i+2)%3],w=normals[i],k=.65/Math.max(.01,1+u.x*w.x+u.y*w.y);return{x:v.x+(u.x+w.x)*k,y:v.y+(u.y+w.y)*k};});
  g.beginPath();padded.forEach((v,i)=>i?g.lineTo(v.x,v.y):g.moveTo(v.x,v.y));g.closePath();g.clip();
 }g.transform(A,B,C,D,p.x-A*a.x-C*a.y,p.y-B*a.x-D*a.y);g.drawImage(img,0,0);g.restore();
}
function cylinderPoint(theta,depth=0){const c=MILL_ROLLING.front,a=MILL_ROLLING.axialOffset;return{x:c.x+44*Math.cos(theta)+a.x*depth,y:c.y+17*Math.cos(theta)-50*Math.sin(theta)+a.y*depth};}
function clipCylinder(g,N){
 const points=[0,1].flatMap(depth=>Array.from({length:N},(_,i)=>cylinderPoint(i*TAU/N,depth))).sort((a,b)=>a.x-b.x||a.y-b.y),cross=(o,a,b)=>(a.x-o.x)*(b.y-o.y)-(a.y-o.y)*(b.x-o.x),lower=[],upper=[];
 for(const p of points){while(lower.length>=2&&cross(lower.at(-2),lower.at(-1),p)<=0)lower.pop();lower.push(p);}
 for(const p of [...points].reverse()){while(upper.length>=2&&cross(upper.at(-2),upper.at(-1),p)<=0)upper.pop();upper.push(p);}
 const hull=lower.slice(0,-1).concat(upper.slice(0,-1));g.beginPath();hull.forEach((p,i)=>i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y));g.closePath();g.clip();
}
function rollingStoneFrame(angle){
 const a=loadMillArt(),key=Math.round(angle*240);if(a.frames.has(key))return a.frames.get(key);
 const phi=key/240,c=document.createElement('canvas');c.width=160;c.height=160;const g=c.getContext('2d');g.translate(-720,-245);
 const N=64;g.save();clipCylinder(g,N);
 // Cylinder side and its complete rim move with the same angular coordinate.
 // The material is the restored original stone, not an independent face decal.
 for(let i=0;i<N;i++){
  const t0=i*TAU/N,t1=(i+1)*TAU/N,dst=[cylinderPoint(t0),cylinderPoint(t1),cylinderPoint(t1,1),cylinderPoint(t0,1)],
   src=[cylinderPoint(t0-phi),cylinderPoint(t1-phi),cylinderPoint(t1-phi,1),cylinderPoint(t0-phi,1)];
  texTriangle(g,a.stone,[src[0],src[1],src[2]],[dst[0],dst[1],dst[2]]);texTriangle(g,a.stone,[src[0],src[2],src[3]],[dst[0],dst[2],dst[3]]);
 }
 // An ellipse is the projection of the circular front. Rotating its full disk
 // shares phi with the side, while its axle bearing remains non-rotating.
 const centre=MILL_ROLLING.front;g.save();g.beginPath();
 for(let i=0;i<N;i++){const p=cylinderPoint(i*TAU/N);i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y);}g.closePath();g.clip();
 // A planar circular front has one affine UV transform. Draw it once instead
 // of 64 overlapping wedges, removing all internal alpha seams entirely.
 texTriangle(g,a.stone,[centre,cylinderPoint(-phi),cylinderPoint(Math.PI/2-phi)],[centre,cylinderPoint(0),cylinderPoint(Math.PI/2)],false);
 g.restore();g.restore();
 a.frames.set(key,c);if(a.frames.size>110)a.frames.delete(a.frames.keys().next().value);return c;
}
function drawNativeAxle(g,atlas,move){
 // The painted hub was 7 px below the fitted wheel centre. Only this bearing
 // connection is aligned; the original cap/shaft material and size are kept.
 const oldA=MILL_ROLLING.axleEnd,oldB={x:788,y:334},newB=MILL_ROLLING.front,
  oldT=Math.atan2(oldB.y-oldA.y,oldB.x-oldA.x),newT=Math.atan2(newB.y-oldA.y,newB.x-oldA.x),
  scale=distance(oldA,newB)/distance(oldA,oldB);
 g.save();g.translate(move.x+oldA.x,move.y+oldA.y);g.rotate(newT-oldT);g.scale(scale,scale);g.translate(-oldA.x,-oldA.y);
 g.beginPath();g.moveTo(715,346);g.lineTo(778,327);g.bezierCurveTo(778,321,800,319,802,333);g.bezierCurveTo(806,349,786,353,779,343);g.lineTo(719,359);g.closePath();g.clip();g.drawImage(atlas,0,0);g.restore();
}
function rollingWheel(g,atlas,state){
 const a=loadMillArt();if(!a.ready)return;
 const d=state.displacement,frame=rollingStoneFrame(state.angle);
 // Only the swept original wheel/axle area is inpainted. The basin, building,
 // character and other map pixels remain original; no fixed mechanism is added.
 g.save();g.beginPath();g.moveTo(708,339);g.lineTo(738,326);g.lineTo(735,279);g.quadraticCurveTo(776,249,825,255);g.quadraticCurveTo(875,275,878,350);g.lineTo(873,391);g.lineTo(735,391);g.closePath();g.clip();g.drawImage(a.clean,0,0);g.restore();
 g.save();g.translate(d.x,d.y);
 // Contact shadow follows the roller contact on the original olive bed.
 g.fillStyle='rgba(47,32,13,.25)';g.beginPath();g.ellipse(804,378,45,5,-.18,0,TAU);g.fill();
 g.drawImage(frame,720,245);g.restore();
 drawNativeAxle(g,atlas,d);
 // Original front olives and basin rim occlude the bottom of the moving stone.
 g.save();g.beginPath();g.moveTo(710,374);g.quadraticCurveTo(800,390,897,367);g.lineTo(929,430);g.lineTo(682,444);g.closePath();g.clip();g.drawImage(atlas,0,0);g.restore();
}

function pushHandle(g,station){
 const c=station.cycle.nativeMill;if(!c)return;const a=nativePoint(station,c.coupler),b=nativePoint(station,c.grip),s=station.scale;
 g.save();g.lineCap='round';
 g.strokeStyle='#35261b';g.lineWidth=5.5*s;g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();
 const grad=g.createLinearGradient(a.x-2*s,a.y,b.x+2*s,b.y);grad.addColorStop(0,'#a07b43');grad.addColorStop(.45,'#79572d');grad.addColorStop(1,'#b19157');
 g.strokeStyle=grad;g.lineWidth=3.3*s;g.stroke();
 g.strokeStyle='rgba(235,209,149,.34)';g.lineWidth=.65*s;g.beginPath();g.moveTo(a.x-1*s,a.y);g.lineTo(b.x-1*s,b.y);g.stroke();
 // Bronze socket embraces the existing end of the axle. A small transverse grip
 // remains under the original closed hand; hand art itself is not redrawn.
 const t=Math.atan2(b.y-a.y,b.x-a.x);g.translate(a.x,a.y);g.rotate(t);g.fillStyle='#4d3b21';g.fillRect(-3*s,-4*s,7*s,8*s);g.strokeStyle='#b18a46';g.lineWidth=.8*s;g.strokeRect(-3*s,-4*s,7*s,8*s);
 g.restore();
}

export function collectNativeMill(station,g,atlas=globalThis.LargeVillageMap?.image){
 if(station.actionId!=='mill'||!station.cycle.nativeMill||!atlas)return[];
 const face={id:station.id+':native-wheel-face',kind:'work-mechanism',y:470*SCALE,draw(){g.save();g.scale(SCALE,SCALE);rollingWheel(g,atlas,station.active?station.cycle.nativeMill:{angle:0,displacement:{x:0,y:0}});g.restore();}};
 // The held handle is drawn behind the worker's mesh so the original fingers
 // cover the grip. Its lower endpoint is the solved hand, never a guessed wrist.
 return [face,{id:station.id+':native-push-handle',kind:'work-tool',y:station.origin.y-.001,draw(){pushHandle(g,station);}}];
}
