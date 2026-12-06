// Original village herb-table / planted-bed work adaptation. Original character
// rig and fixed-length bones are retained; no table, planter or drying rack is added.
import {createWorkCycle} from './assets/runtime.mjs?v=a5e6bf48df7cbeb4';
import {propPoint} from './assets/work-props.mjs?v=a5e6bf48df7cbeb4';
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
export const HERB_STATIONS=[
 {id:'sow',point:[2320,638],sceneBinding:{mode:'existing',nativeId:'herb-beds',footY:337.12,anchors:{'seed-landing':{x:1336.72,y:319.2}},seedSoilPolygon:[[1333.36,315.28],[1339.52,315.84],[1341.2,320.88],[1333.36,322]],description:'在原花圃植物間的土縫補播，種子不落到街道；沒有新增種植盆。'}},
 {id:'dry-herbs',point:[2436,367],sceneBinding:{mode:'existing',nativeId:'herbs',footY:204.4,anchors:{'herb-placement':{x:1377.2432434237214,y:162.81682627005512},'herb-resting':{x:1377.2432434237214,y:162.81682627005512}},surfacePolygon:[[1368.64,152.88],[1388.8,156.24],[1394.4,166.32],[1379.84,171.36],[1369.2,165.76]],description:'將同一束草藥抬起、翻鬆並攤回原木桌布面，使用原走道與桌腳遮擋。'}}
];

// Small task-space reach/lift. Automatic shoulder/elbow/wrist anchors and
// two-bone IK continue to solve every pose, with original lengths unchanged.
export function createNativeHerbCycle(rig,action,options={}){
 const c=createWorkCycle(rig,action,options);
 if(action!=='dry-herbs')return c;
 const set=c.setTime.bind(c),baseShift={...c._targetShift},restPalm={...c.hands.L.palm,y:c.hands.L.palm.y+1};
 c.setTime=function(time){
  const q=((time/this.duration)%1+1)%1,held=q<.76;
  const lift=held?Math.sin(Math.PI*q/.76)**2:0;
  const withdraw=held?0:Math.sin(Math.PI*(q-.76)/.24)**2;
  const desired={x:restPalm.x+3.2*lift-2*withdraw,y:restPalm.y-5.5*lift+1.2*withdraw};
  this._targetShift={...baseShift};set(time);
  this._targetShift={x:baseShift.x+(desired.x-this.hands.L.palm.x)/this.scale/this.flip,y:baseShift.y+(desired.y-this.hands.L.palm.y)/this.scale};
  const pose=set(time);
  this.nativeHerb={restPalm,held,lift,withdraw,release:!held,stage:q<.08?'靠近原桌布面握住草藥':q<.30?'輕抬原桌布面上的草藥':q<.55?'翻鬆並攤開草藥':q<.76?'放回原桌布面':'鬆手整理・收手'};
  this.stage=this.nativeHerb.stage;
  // Generic trial freezes the tool at .62. Native work uses the actual palm
  // until its measured return to the tray, then keeps the herb on that tray.
  this.tool.position={...this.hands.L.palm};this.tool.angle=this.hands.L.angle;
  this.tool.grips={L:{...this.hands.L.palm}};this.tool.attached=held;
  this.tool.objectState=held?'held':'resting-on-original-tray';this.hands.L.active=held;
  return pose;
 };
 c.setTime(0);return c;
}

// Called AFTER native binding. Original fixtures remain scene-owned; only the
// held herb/seed visuals change. Resting material is continuous across replay.
export function decorateHerbLayout(s,cal,layout){
 if(s.actionId==='sow'){
  layout.props=layout.props.filter(p=>p.id!=='seed-pouch');
  for(const fx of layout.effects)if(fx.type==='seeds'){fx.target='seed-landing';fx.spread=2.2;fx.start=.53;fx.end=.73;fx.tail=.10;}
 }
 if(s.actionId!=='dry-herbs')return;
 const herb=layout.props.find(p=>p.id==='herb-bundle');if(!herb)return;
 const cycle=s.cycle,q=cycle.phase,rest=cycle.nativeHerb?.restPalm;
 herb.position={...cycle.hands.L.palm};herb.angle=cycle.hands.L.angle;herb.squashY=1;herb.opacity=1;
 herb.attachment='tool';
 if(rest&&q>=.76){herb.position={...rest};herb.angle*=1-smooth((q-.76)/.12);herb.attachment='fixed';herb.nativeResting=true;}
 const surface=propPoint({...herb,position:rest||herb.position,angle:0},[.48,.82]);
 layout.anchors['herb-placement']=surface;layout.anchors['herb-resting']=surface;
 layout.nativeBinding={...layout.nativeBinding,nativeHerbTable:true};
}



// Native sowing is a finite handful, not the generic never-ending dotted beam.
// Every grain starts at the true palm and finishes inside the original soil gap.
export function drawNativeHerbEffects(g,record){
 const {s,cal,layout}=record;if(s.actionId!=='sow')return false;
 if(s.active===false)return true;
 const c=s.cycle,target=s.sceneBinding?.anchors?.['seed-landing'];if(!target)return true;
 if(!cal.nativeSeedTrajectories){
  const saved=c.time,tracks=[];
  try{for(let i=0;i<8;i++){
   const birth=c.duration*.53+i*.075;c.setTime(birth);
   const palm=c.hands.L.palm,from={x:s.origin.x+palm.x*s.scale,y:s.origin.y+palm.y*s.scale};
   const a=(i*2.399963229728653),r=.30+.16*(i%4),to={x:target.x+Math.cos(a)*r,y:target.y+Math.sin(a)*r*.45};
   tracks.push({birth,from,to,flight:.37+.018*(i%3),arc:2.8+.25*(i%3),spin:i*.81});
  }}finally{c.setTime(saved);}
  cal.nativeSeedTrajectories=tracks;
 }
 const elapsed=c.phase*c.duration;g.save();
 for(const seed of cal.nativeSeedTrajectories){const age=elapsed-seed.birth;if(age<0||age>seed.flight+.36)continue;
  const t=Math.min(1,age/seed.flight),x=seed.from.x+(seed.to.x-seed.from.x)*t,y=seed.from.y+(seed.to.y-seed.from.y)*t-4*seed.arc*t*(1-t);
  g.globalAlpha=age>seed.flight?Math.max(0,1-(age-seed.flight)/.36):.95;
  g.fillStyle='#a48a51';g.beginPath();g.ellipse(x,y,.28,.11,seed.spin+Math.min(age,seed.flight)*5,0,Math.PI*2);g.fill();
 }
 g.restore();layout.nativeBinding={...layout.nativeBinding,seedCount:8,seedEndpoints:cal.nativeSeedTrajectories.map(p=>p.to)};
 return true;
}

