/* Original southwest well animation. The source bucket is sampled rigidly
 * from the original map; the only new paint is the hidden background plate.
 * All public positions are game-world coordinates, not screen coordinates. */
const NATIVE_SCALE=.56, CROP=[550,1320,300,400], HANDLE=[700,1486], INSTALL_HANDLE=[676,1486], PULLEY=[676,1382];
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const point=(x,y)=>({x,y}),mul=(p,s)=>point(p.x*s,p.y*s);
const path=s=>new Path2D(s);
// Surveyed on the unchanged 300x400 original crop. No anatomy coordinates.
const BODY='M135 181 Q137 175 151 174 Q169 174 176 181 L174 211 Q173 223 166 228 Q153 234 142 226 L138 220Z';
const HANDLE_PATH='M139 179 L149 166 Q151 164 154 167 L162 178';
const OLD_ROPE='M155 131 L155 167';
const OLD_DIAGONAL='M153 120 L165 120 L183 183 L165 188Z';
const CLEAN='M151 131 L158 131 159 164 Q162 169 164 172 L174 176 179 182 177 215 Q175 229 165 233 Q151 238 139 229 L135 220 132 181 Q132 175 140 171 L149 164Z';
const WALL_REPAIR='M30 213 Q32 175 99 167 Q158 155 215 179 Q248 192 250 230 L247 322 Q214 351 147 350 Q69 349 32 321Z';
const LOW_WALL='M45 274 Q44 251 99 244 Q155 235 211 254 Q240 264 244 282 L240 313 Q214 338 151 339 Q76 338 48 315Z';
const RIM_CLIP='M550 1300 H850 V1595 L784 1595 Q746 1614 714 1620 Q670 1628 621 1616 L550 1603Z';
const KNOT={x:606,y:1576},CONTACT_LOCAL={x:16,y:60};
function worldPath(text,scale=NATIVE_SCALE){const p=new Path2D();p.addPath(path(text),new DOMMatrix().scale(scale));return p;}
async function imageAt(src){const im=new window.ErionPublishedImage();im.src=src;await im.decode();return im;}
function makeCanvas(w,h){return Object.assign(document.createElement('canvas'),{width:w,height:h});}
function stroke(g,p,w){g.lineJoin='round';g.lineCap='round';g.lineWidth=w;g.stroke(p);}

export class NativeWell {
 constructor(original,clean,{scale=NATIVE_SCALE,oldClean=null}={}){
  this.scale=scale;this.clean=clean;this.oldClean=oldClean||clean;this.owner='well';this.externalPose=null;this.floorY=1678*scale;this.haulPass=0;this.operation=null;this.haulAmount=.032*133.92857142857142*3;
  this.startDropNative=0;this.stopDropNative=70;this.initialPayoutNative=126;this.haulsRequired=6;this.waterlineNative=1608;this.ropeLocked=false;this.tieProgress=0;this.haulTable=null;
  this.original=makeCanvas(CROP[2],CROP[3]);this.original.getContext('2d').drawImage(original,...CROP,0,0,CROP[2],CROP[3]);
  this.bucket=makeCanvas(CROP[2],CROP[3]);const g=this.bucket.getContext('2d');
  g.fill(path(BODY));stroke(g,path(HANDLE_PATH),4.5);g.globalCompositeOperation='source-in';g.drawImage(this.original,0,0);g.globalCompositeOperation='source-over';
  this.repairedDepth=new WeakSet();this.metrics={groundDraws:0,bucketDraws:0,depthRepairs:0};this.totalRopeNative=760;
 }
 sourceHandle(){return point(HANDLE[0]*this.scale,HANDLE[1]*this.scale);}
 completeHaul(){this.haulPass++;return this.haulPass;}
 holdRaised(){this.operation={dropNative:this.initialPayoutNative-this.haulPass*this.haulAmount,angle:0};return this.operation;}
 calibrateHaul(station){
  if(this.haulTable||!station?.cycle)return;const original=station.cycle,cycle=Object.assign(Object.create(Object.getPrototypeOf(original)),original,{pose:{...original.pose,matrices:new Float32Array(original.pose.matrices),joints:{},feet:{}}}),table=[],step=1/600;let previous=0,total=0;
  for(let i=0;i<=600;i++){cycle.setPhase(Math.min(.999999,i*step));const hand=cycle.hands.L.palm,free=Math.hypot(station.origin.x/this.scale+hand.x-KNOT.x,station.origin.y/this.scale+hand.y-KNOT.y);if(i&&cycle.tool.haul?.pulling)total+=Math.max(0,free-previous);table.push(total);previous=free;}
  this.haulTable=table;this.haulAmount=total;this.haulsRequired=Math.max(1,Math.ceil((this.waterlineNative+12-(HANDLE[1]+16+this.stopDropNative))/total));this.initialPayoutNative=this.stopDropNative+this.haulsRequired*total;
 }
 setPour(angle=0,contactWorld=null){
  this.operation??=this.holdRaised();this.operation.angle=angle;
  if(!contactWorld){delete this.operation.handleNative;return null;}
  // Rope supports the load. A real palm beneath the lower-left barrel edge
  // applies torque; solve its vertical position using the fixed rope length.
  const pulley={x:PULLEY[0],y:PULLEY[1]},restHandle={x:INSTALL_HANDLE[0],y:INSTALL_HANDLE[1]+this.stopDropNative},rope=Math.hypot(restHandle.x-pulley.x,restHandle.y-pulley.y),c=Math.cos(angle),s=Math.sin(angle),r={x:CONTACT_LOCAL.x*c-CONTACT_LOCAL.y*s,y:CONTACT_LOCAL.x*s+CONTACT_LOCAL.y*c},handX=contactWorld.x/this.scale,handleX=handX-r.x,handleY=pulley.y+Math.sqrt(Math.max(0,rope*rope-(handleX-pulley.x)**2));
  this.operation.handleNative={x:handleX,y:handleY};this.operation.contactWorld={x:handX*this.scale,y:(handleY+r.y)*this.scale};this.operation.ropeLengthNative=rope;this.operation.ropeResidualNative=Math.abs(Math.hypot(handleX-pulley.x,handleY-pulley.y)-rope);return this.operation.contactWorld;
 }
 setRopeLock(progress=1){this.tieProgress=Math.max(0,Math.min(1,progress));this.ropeLocked=this.tieProgress>=.999;}
 setRopeHand(worldPoint){this.ropeHandWorld=worldPoint?{...worldPoint}:null;}
 resetHaul(){this.startDropNative=this.sample().dropNative;this.haulPass=0;this.operation=null;}
 mouthPoint(pose=this.sample()){const dx=-13*this.scale,dy=16*this.scale,c=Math.cos(pose.angle||0),s=Math.sin(pose.angle||0);return point(pose.handle.x+dx*c-dy*s,pose.handle.y+dx*s+dy*c);}
 setOwner(owner,pose=null){if(!['well','carrier','external'].includes(owner))throw Error('Invalid native bucket owner');this.owner=owner;this.externalPose=pose;}
 sample(station){
  if(this.owner!=='well'&&this.externalPose)return {...this.externalPose,owner:this.owner};
  const cycle=station?.cycle,q=cycle?.phase||0,h=cycle?.tool?.haul,amount=(.032*(cycle?.height||133.92857142857142)*(cycle?.amplitude??1))*3;
  // Real hand travel accumulates in haul.totalLift; the bucket moves in the
  // opposite direction. A controlled payout at cycle start reaches the water.
  this.calibrateHaul(station);if(!this.haulTable)this.haulAmount=amount;
  const ix=Math.min(600,q*600),lo=Math.floor(ix),f=ix-lo,lift=this.haulTable?(this.haulTable[lo]*(1-f)+this.haulTable[Math.min(600,lo+1)]*f):(h?.totalLift||0),payout=this.haulPass===0?this.startDropNative+(this.initialPayoutNative-this.startDropNative)*smooth(q/.08):this.initialPayoutNative,drop=this.operation?this.operation.dropNative:payout-this.haulPass*this.haulAmount-lift,base=this.sourceHandle();
  const handle=this.operation?.handleNative?mul(this.operation.handleNative,this.scale):point(INSTALL_HANDLE[0]*this.scale,base.y+drop*this.scale),inside=HANDLE[1]+16+drop>=this.waterlineNative;
  return {owner:'well',handle,angle:this.operation?.angle||0,footY:this.floorY,dropNative:drop,liftNative:lift,payoutNative:payout,haulPass:this.haulPass,haulsRequired:this.haulsRequired,waterlineNative:this.waterlineNative,mouthDepthNative:Math.max(0,HANDLE[1]+16+drop-this.waterlineNative),
   stage:q<.08?'controlled-lowering':q>=.84?'rope-stop-hold':h?.pulling?'hauling-up':'regrip-hold',
   submerged:inside,bucketCount:1,opacity:1,rigidScale:1,clipToWell:true,ropeLocked:this.ropeLocked,tieProgress:this.tieProgress,contactWorld:this.operation?.contactWorld||null,ropeLengthNative:this.operation?.ropeLengthNative||null,ropeResidualNative:this.operation?.ropeResidualNative??null};
 }
 drawGround(g){
  // Applied before actors: the removed bucket's background may never erase a
  // character in front. No entire map texture or well silhouette is replaced.
  if(this.patchSource!==this.clean){
   this.patchSource=this.clean;this.groundPatch=makeCanvas(300,400);const pg=this.groundPatch.getContext('2d');pg.drawImage(this.clean,0,0,this.clean.width,this.clean.height,0,0,300,400);pg.globalCompositeOperation='destination-in';const mask=makeCanvas(300,400),mg=mask.getContext('2d');mg.filter='blur(2px)';mg.fill(path(WALL_REPAIR));pg.drawImage(mask,0,0);
   this.originalPostPlate=makeCanvas(300,400);const po=this.originalPostPlate.getContext('2d');po.drawImage(this.original,0,0);po.globalCompositeOperation='destination-in';const pm=makeCanvas(300,400),m=pm.getContext('2d');m.filter='blur(.5px)';m.fill(path('M201 77 L215 79 L221 298 L213 309 L201 302Z'));const fade=m.createLinearGradient(0,160,0,198);fade.addColorStop(0,'#000');fade.addColorStop(1,'transparent');m.fillStyle=fade;m.fill(path('M62 0 H82 V192 H62Z'));po.drawImage(pm,0,0);
   this.airPlate=makeCanvas(300,400);const ag=this.airPlate.getContext('2d');ag.drawImage(this.oldClean,0,0,this.oldClean.width,this.oldClean.height,0,0,300,400);ag.globalCompositeOperation='destination-in';const am=makeCanvas(300,400),ac=am.getContext('2d');ac.fill(path(CLEAN));ac.filter='blur(1.1px)';ac.fill(path(OLD_DIAGONAL));ag.drawImage(am,0,0);
  }
  g.save();g.translate(CROP[0]*this.scale,CROP[1]*this.scale);g.scale(this.scale,this.scale);
  // The original upper post/air plate must not be repainted by the new low
  // wall. Its perspective/wood grain is preserved across the registered seam.
  g.drawImage(this.airPlate,0,0);g.drawImage(this.groundPatch,0,0);
  g.drawImage(this.originalPostPlate,0,0);
  g.restore();this.metrics.groundDraws++;
 }
 repairDepth(canvas,worldBox){
  if(!canvas||this.repairedDepth.has(canvas))return false;
  const g=canvas.getContext('2d'),nativeX=worldBox[0]/this.scale,nativeY=worldBox[1]/this.scale;
  g.save();g.setTransform(1,0,0,1,CROP[0]-nativeX,CROP[1]-nativeY);g.globalCompositeOperation='destination-out';g.fill(path(WALL_REPAIR));g.fill(path(CLEAN));g.fill(path(OLD_DIAGONAL));g.restore();
  // Rebuild only the new low stone silhouette. Street revealed above the old
  // rim is background again, not an opaque foreground rectangle.
  g.save();g.setTransform(1,0,0,1,CROP[0]-nativeX,CROP[1]-nativeY);g.clip(path(LOW_WALL));g.drawImage(this.clean,0,0,this.clean.width,this.clean.height,0,0,CROP[2],CROP[3]);g.restore();
  // Existing upright positions retain their narrow foreground silhouettes.
  g.save();g.setTransform(1,0,0,1,CROP[0]-nativeX,CROP[1]-nativeY);const posts=path('M55 160 L80 160 L82 261 L60 263Z M198 160 L219 160 L221 302 L210 318 L198 305Z');g.clip(posts);g.drawImage(this.clean,0,0,this.clean.width,this.clean.height,0,0,CROP[2],CROP[3]);g.restore();
  if(this.originalPostPlate){g.save();g.setTransform(1,0,0,1,CROP[0]-nativeX,CROP[1]-nativeY);g.drawImage(this.originalPostPlate,0,0);g.restore();}
  // The suspension rope/handle occupy air above the back rim. Remove only
  // those old opaque islands; retain masonry/water occlusion below the rim.
  g.save();g.setTransform(1,0,0,1,CROP[0]-nativeX,CROP[1]-nativeY);g.beginPath();g.rect(0,0,300,174);g.clip();g.globalCompositeOperation='destination-out';
  stroke(g,path(OLD_ROPE),6);stroke(g,path(HANDLE_PATH),6);g.restore();
  this.repairedDepth.add(canvas);this.metrics.depthRepairs++;return true;
 }
 drawBucket(g,pose=this.sample()){
  if(!pose?.handle)return;const base=this.sourceHandle(),dx=pose.handle.x-base.x,dy=pose.handle.y-base.y;
  g.save();if(pose.clipToWell)g.clip(worldPath(RIM_CLIP,this.scale));g.translate(pose.handle.x,pose.handle.y);g.rotate(pose.angle||0);g.translate(-base.x,-base.y);
  g.drawImage(this.bucket,CROP[0]*this.scale,CROP[1]*this.scale,CROP[2]*this.scale,CROP[3]*this.scale);g.restore();this.metrics.bucketDraws++;
 }
 ropeGeometry(station,pose=this.sample(station)){
  const sc=this.scale,knot=KNOT,guide={x:PULLEY[0],y:PULLEY[1]},h=station.cycle.hands.L.palm,palm=this.ropeHandWorld?{x:this.ropeHandWorld.x/sc,y:this.ropeHandWorld.y/sc}:{x:station.origin.x/sc+h.x,y:station.origin.y/sc+h.y},grip=this.ropeLocked?knot:palm,ground={x:568,y:1660},segments=[];
  const span=(a,b,n=1,curve=null)=>{let prev=a,total=0;for(let i=1;i<=n;i++){const t=i/n,q=curve?{x:(1-t)**2*a.x+2*(1-t)*t*curve.x+t*t*b.x,y:(1-t)**2*a.y+2*(1-t)*t*curve.y+t*t*b.y}:{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};segments.push([prev,q]);total+=Math.hypot(q.x-prev.x,q.y-prev.y);prev=q;}return total;};
  let used=span({x:pose.handle.x/sc,y:pose.handle.y/sc},guide)+span(guide,knot);
  const wrapTurns=1+this.tieProgress*2;let previous={x:knot.x,y:knot.y};const n=Math.ceil(wrapTurns*96);
  for(let i=1;i<=n;i++){const a=Math.PI+Math.PI*2*wrapTurns*i/n,q={x:knot.x+8+8*Math.cos(a),y:knot.y+2.1*Math.sin(a)+this.tieProgress*5*i/n};used+=span(previous,q);previous=q;}
  const tailGrip=this.ropeLocked?previous:grip;used+=span(previous,tailGrip);used+=span(tailGrip,ground,64,{x:tailGrip.x+3,y:ground.y-25});
  // The remaining material length is drawn as a continuously shortening coil,
  // not an integer count of rings that appears again on a new work cycle.
  const remaining=Math.max(0,this.totalRopeNative-used);let coil=0,prev=ground;
  for(let i=1;i<=2400&&coil<remaining;i++){const a=i*Math.PI/48,r=7+.008*i,q={x:ground.x+r*Math.sin(a),y:ground.y+2*Math.cos(a)-2+.001*i},d=Math.hypot(q.x-prev.x,q.y-prev.y),f=Math.min(1,(remaining-coil)/d),end={x:prev.x+(q.x-prev.x)*f,y:prev.y+(q.y-prev.y)*f};segments.push([prev,end]);coil+=d*f;prev=q;}
  this.ropeMetrics={totalNative:this.totalRopeNative,tautAndTailNative:used,coilNative:coil,residualNative:Math.abs(this.totalRopeNative-used-coil),wrappedTurns:wrapTurns,handNative:palm,locked:this.ropeLocked};return segments;
 }
 drawRope(g,station,pose,handActive=true){
  const segments=this.ropeGeometry(station,pose);g.save();g.lineCap='round';g.lineJoin='round';g.beginPath();for(const[a,b]of segments){g.moveTo(a.x*this.scale,a.y*this.scale);g.lineTo(b.x*this.scale,b.y*this.scale);}g.strokeStyle='#64401e';g.lineWidth=1.55*this.scale;g.stroke();g.strokeStyle='rgba(209,164,92,.62)';g.lineWidth=.55*this.scale;g.stroke();g.restore();
 }
 collect(g,station){
  if(this.owner!=='well')return [];const pose=this.sample(station),active=station?.active!==false;
  // The original front rim is retained and bucket pixels are clipped at its
  // inner contour. It therefore cannot draw through the front stone wall.
  // The interior bucket is a child of the well, after its back wall/water.
  // RIM_CLIP still removes every pixel below the surveyed front stone lip.
  // The operator and other actors retain their normal footprint ordering;
  // this is not a screen overlay. Keep the rope at its existing depth.
  return [{id:'native-old-well-rope',kind:'work-prop',y:this.floorY-.025,draw:()=>this.drawRope(g,station,pose,active)},
   {id:'native-old-well-bucket',kind:'work-prop',y:this.floorY+.025,draw:()=>{
   this.drawBucket(g,pose);
   if(active&&pose.submerged){const x=pose.handle.x,y=this.waterlineNative*this.scale;g.save();g.strokeStyle='rgba(168,208,194,.5)';g.lineWidth=.55;g.beginPath();g.ellipse(x,y,10*this.scale,2*this.scale,0,0,Math.PI*2);g.stroke();g.restore();}
  }}];
 }
 snapshot(station){return {...this.metrics,...this.sample(station),ropeMaterial:this.ropeMetrics||null,source:'original-map-lower-bucket',background:'imagegen-hidden-interior-only',originalUpperBucketUnchanged:true};}
}
export async function loadNativeWell({mapImage,cleanURL,scale=NATIVE_SCALE}={}){
 if(!mapImage)throw Error('Native well requires original LargeVillageMap.image');
 if(!cleanURL)throw Error('Native well requires reviewed interior restoration asset');
 const oldURL=window.ErionAssetURL('./assets/native-well/clean-well-r3.png',import.meta.url);
 const [clean,oldClean]=await Promise.all([imageAt(cleanURL),imageAt(oldURL)]);return new NativeWell(mapImage,clean,{scale,oldClean});
}
export const NATIVE_WELL_SURVEY={crop:CROP,handle:HANDLE,installedHandle:INSTALL_HANDLE,pulley:PULLEY,guideType:'original-wood-crossbeam',knot:KNOT,scale:NATIVE_SCALE,bucketBody:BODY,bucketHandle:HANDLE_PATH,paintRemoval:CLEAN,frontRimClip:RIM_CLIP,lowWall:LOW_WALL};
export const NATIVE_WELL_STATION={point:[568,1660],knot:KNOT};

