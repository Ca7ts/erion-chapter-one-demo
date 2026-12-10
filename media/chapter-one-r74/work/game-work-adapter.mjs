// Local scene integration of the seven reviewed work trials. No persistence.
import {WORK_PROFILES,loadWorkRig,createWorkCycle} from '../../npc-work-local-r1/assets/runtime.mjs';
import {ContinuousWorkSkin as GameWorkSkin} from './continuous-work-skin.mjs';
import {loadNativeWell} from '../../npc-work-local-r1/native-well.mjs';
import {NativeCarry} from '../../npc-work-local-r1/native-carry.mjs';
import {loadCourierSupportPalm} from '../../npc-work-local-r1/native-courier-support.mjs';
import {NativeWorkNavigation} from './native-work-navigation.mjs';
import {createNativeMillCycle,collectNativeMill} from './native-mill.mjs';
import {createNativeHerbCycle} from '../../npc-work-local-r1/native-herbs.mjs';
import {VillageHomes} from './village-homes.mjs';
import {VillageDaySchedule,isRestTime,clockHour} from './village-day-schedule.mjs';
import {WorkRounds} from './work-rounds.mjs';
const H=133.92857142857142,ROOT=window.ErionAssetURL("media/npc-work-local-r1/",window.ErionNPCMediaBase);
let base,skin,stations=[],jobs=[],env,ready=false,loading,error=null,initialized=false,clock=0;
let homes,daily,rounds,smithTime=0;
let polygons=[],edges=[],groundBinding,originalGround,initializedWorld,initializingWorld,sceneConfiguration,nativeWell,nativeCarry,workNavigation,courierSupportRig;
const metrics={workLoops:0,walkReturns:0,blockedCarryFrames:0,updates:0,propContacts:0};
const plan=[
 {id:'draw-water',point:[1550,1135.714],role:'courier'},
 {id:'carry-water',point:[1735.714,978.571],role:'courier'},
 {id:'water-flowers',point:[2221.429,678.571],role:'herbalist'},
 {id:'sow',point:[2092.857,650],role:'herbalist'},
 {id:'dry-herbs',point:[2421.429,664.286],role:'herbalist'},
 {id:'mill',point:[2164.286,1821.429],role:'stoneworker'},
 {id:'forge',point:[2613.705357,1455.125],role:'blacksmith'}
];
const inPolygon=(p,points)=>{let c=false;for(let i=0,j=points.length-1;i<points.length;j=i++){
 const a=points[i],b=points[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])c=!c;}return c;};
function free(x,y,r=8){if(error)return true;const foot=[r,r*.46],p=[x,y];return !polygons.some(v=>inPolygon(p,v.points))&&!edges.some(e=>StrictFootprintMotion.occupied(e,p,foot));}
function cast(a,b,r=8){if(error||!ready||env?.area!=='village')return null;return StrictFootprintMotion.castEdges(edges,a,b,[r,r*.46]);}
function rebuildGeometry(){
 polygons=stations.flatMap(s=>skin.geometry(s).colliders||[]);
 edges=polygons.flatMap(p=>p.points.map((a,i)=>({id:'work:'+p.id,a,b:p.points[(i+1)%p.points.length],radius:0})));
}
// Bound concurrent role loads; retain source ordering and the approved art.
async function loadInBatches(items,limit,loadItem){
 const results=new Array(items.length);let next=0;
 async function worker(){for(;;){const i=next++;if(i>=items.length)return;results[i]=await loadItem(items[i],i);}}
 await Promise.all(Array.from({length:Math.min(limit,items.length)},()=>worker()));return results;
}
async function load(){if(loading)return loading;loading=(async()=>{
 skin=new GameWorkSkin({count:7,density:2});await skin.loadProps();
 const uniqueProfiles=WORK_PROFILES.filter((p,i,list)=>list.findIndex(other=>other.role===p.role)===i);
 const loaded=await loadInBatches(uniqueProfiles,2,p=>loadWorkRig(p));
 const rigs=new Map(uniqueProfiles.map((p,i)=>[p.role,loaded[i]]));
 courierSupportRig=await loadCourierSupportPalm(rigs.get('courier'));
 const config=await fetch(window.ErionAssetURL('stations.json',ROOT)).then(r=>{if(!r.ok)throw Error('Work station metadata '+r.status);return r.json();});
 sceneConfiguration=config;
 for(const p of plan){const sourcePlacement=config.stations.find(s=>s.id===p.id);if(!sourcePlacement)throw Error('Missing scene placement '+p.id);if(sourcePlacement.enabled===false)continue;
  const placement=structuredClone(sourcePlacement);
  // The original return grip left the ewer hanging over the paved aisle.
  // Translate the whole planted stance, never a limb, to put its unchanged
  // upright base at native (2329.883,555.540), on the existing stone cap.
  // Both herb jobs share this full-foot standing point and original soil target.
  if(['water-flowers','sow'].includes(p.id))placement.point=[2297,614];
  const rig=rigs.get(p.role),options={height:H,...placement.cycleOptions,point:placement.point};
  const cycle=p.id==='mill'?createNativeMillCycle(rig,options):['sow','dry-herbs'].includes(p.id)?createNativeHerbCycle(rig,p.id,options):createWorkCycle(rig,p.id,options);
  cycle.setTime(cycle.duration-1e-5);
  stations.push({...p,...placement,id:'work-'+p.id,actionId:p.id,rig,cycle,origin:{x:placement.point[0]*.56,y:placement.point[1]*.56},scale:.56,footRadius:14.3*.56,actorVisible:false,active:false});}
 nativeWell=await loadNativeWell({mapImage:await LargeVillageMap.load(),cleanURL:window.ErionAssetURL('./assets/native-well/low-well-natural-r5.png',ROOT).href,scale:.56});
 rebuildGeometry();ready=true;
 })().catch(e=>{error=String(e);console.error('Local NPC work:',e);});return loading;}
const station=id=>stations.find(s=>s.actionId===id);
function syncSmith(){const s=station('forge'),n=window.ChapterLiving?.state?.('leon');if(!s||!n)return;
 const at=[s.origin.x,s.origin.y];n.x=at[0];n.y=at[1];n.nodes={...n.nodes,work:at,rest:at};n.moving=false;
 n.contact=[s.origin.x+s.cycle.tool.contactTarget.x*s.scale,s.origin.y+s.cycle.tool.contactTarget.y*s.scale];
}
function stop(a){a.state='working';a._wait=1e8;a.vx=a.vy=0;a.waypoints=[];a.resolvedMotion={x:0,y:0,dx:0,dy:0,distance:0,dt:1/120};a.lastStep={dx:0,dy:0,distance:0,stopped:true,turned:false};}
function startWork(j){
 const s=j.station,a=j.actor;stop(a);j.mode='settle';j.time=0;j.wait=.35;
 // Fixed stations remain fixed; arrival is accepted only within one native pixel.
 s.actorVisible=false;s.active=false;
 rounds?.note(j,'arrived-at-station',{action:s.actionId});
}
function route(j,next){
 j.station.actorVisible=false;j.station.active=false;j.station=next;j.mode='walk';j.time=0;j.retry=0;
 const a=j.actor,target={x:next.origin.x/env.surface.s,y:next.origin.y/env.surface.s};
 const path=base.world.debug.navigator.findPath(a,target,a.radius);
 if(!path.points.length){j.retry=1.5;stop(a);return false;}
 a.goal={id:next.id,...target};a.waypoints=path.points;a.state='walking';a._wait=0;a._blocked=0;a._replanIn=2;
 a.interests=[a.goal];metrics.walkReturns++;return true;
}
async function initialize(){
 if(initializedWorld===base.world||initializingWorld===base.world||!base.world||!ready)return;
 const world=base.world;initializingWorld=world;initialized=false;
 jobs=[];
 for(const s of stations){s.actorVisible=false;s.active=false;}
 nativeWell.resetHaul();
 nativeCarry=new NativeCarry({base,skin,station:station('carry-water'),well:nativeWell,supportRig:courierSupportRig});
 // Carry-only view materials must be ready before the courier starts working.
 // A map reload may replace the world while these assets are loading.
 await nativeCarry.ready;
 if(base.world!==world){if(initializingWorld===world)initializingWorld=null;return;}
 for(const [role,requested]of [['courier',['draw-water']],['herbalist',['water-flowers','sow','dry-herbs']],['stoneworker',['mill']]]){
  const sequence=requested.filter(id=>station(id));if(!sequence.length)continue;
  const actor=base.world.actors.find(a=>a.role===role),s=station(sequence[0]);
  if(!actor)throw Error('Existing village role missing '+role);
  const point={x:s.origin.x/env.surface.s,y:s.origin.y/env.surface.s};
  if(!originalGround.inside(s.origin.x,s.origin.y)||!free(s.origin.x,s.origin.y,actor.radius*env.surface.s))throw Error('Work foot is obstructed '+s.actionId);
  const job={role,actor,sequence,index:0,station:s,mode:'home',time:0,loops:0,wait:0};jobs.push(job);stop(actor);s.cycle.setTime(s.cycle.duration-1e-5);
 }
 const merchant=base.world.actors.find(a=>a.role==='merchant');if(merchant)jobs.push({role:'merchant',actor:merchant,ambient:true,patrolInterests:merchant.interests.map(p=>({...p})),sequence:[],index:0,station:{actionId:'trade',actorVisible:false,active:false},mode:'patrol',time:0,loops:0});
 const smith=station('forge');smithTime=0;if(smith){smith.actorVisible=true;smith.active=true;syncSmith();}
 rounds=new WorkRounds(clockHour);for(const j of jobs)rounds.initialize(j);
 homes=new VillageHomes({base,getJobs:()=>jobs,stop,getEnv:()=>env,shouldStayInside:j=>rounds.shouldStayInside(j),onPhase:(j,phase,door)=>rounds.onHomePhase(j,phase,door),returnToWork:j=>{rounds.start(j);j.index=0;j.loops=0;if(j.ambient){j.mode='patrol';j.actor.interests=j.patrolInterests.map(p=>({...p}));j.actor.goal=null;j.actor.state='idle';j.actor._wait=.8;return;}route(j,station(j.sequence[0]));}});
 daily=new VillageDaySchedule({base,getJobs:()=>jobs,getHomes:()=>homes,getSmith:()=>station('forge'),getEnv:()=>env});
 daily.refresh(0);if(isRestTime('leon',clockHour())){daily.smithRest=true;smithTime=smith?.cycle.duration-1e-5||0;}
 // The first visible appearance is always a walk out of the assigned house.
 // This runs before rendering, not as an end-of-work or offscreen respawn.
 for(const j of jobs){homes.initializeInside(j);base.gaits.find(g=>g.actor===j.actor)?.resetPosition({resetPhase:true});}
 if(!workNavigation)workNavigation=new NativeWorkNavigation({base,getActors:()=>jobs.map(j=>j.actor)});
 const walkingSkin=window.VillageWalkR16.skin;
 if(!walkingSkin.workVisibilityFilter){const render=walkingSkin.render.bind(walkingSkin);walkingSkin.render=(gaits,visible)=>render(gaits,visible.map((v,i)=>v&&!homes?.isHidden(gaits[i].actor)&&!jobs.some(j=>j.actor===gaits[i].actor&&j.station.actorVisible)&&!nativeCarry?.hidesWalker(gaits[i].actor.id)));walkingSkin.workVisibilityFilter=true;}
 initialized=true;initializedWorld=world;initializingWorld=null;
}
function contextFor(context){
 if(originalGround!==context.ground){originalGround=context.ground;
  groundBinding={...context.ground,inside:(x,y)=>context.ground.inside(x,y)&&free(x,y)};
 }
 const raw=context.surface,oldCast=raw.strictCast;
 return {...context,ground:groundBinding,surface:{...raw,strictCast:(a,b)=>{const one=oldCast?.(a,b),two=cast(a,b);return one&&two?(one.t<two.t?one:two):one||two;}}};
}
function update(dt,context){
 if(error){base.update(dt,context);return;}
 env=context;if(context.area!=='village'||!window.LargeVillageEnabled){base.update(dt,context);if(initialized)for(const s of stations)s.actorVisible=false;if(skin?.renderer.cache.size)skin.releaseGPU();return;}
 if(!ready){load();base.update(dt,context);return;}
 const bound=contextFor(context);
 if(!initialized||initializedWorld!==base.world||window.VillageWalkR16.env?.ground!==bound.ground){
  base.update(0,bound);if(!base.world)return;
  initialize().catch(e=>{error=String(e);initializingWorld=null;console.error('Local work materials:',e);});
  if(!initialized)return;
 }
 workNavigation?.update(bound);
 homes?.bind();
 if(!context.motion||document.hidden){base.update(dt,bound);return;}
 dt=Math.min(.1,Math.max(0,dt));clock+=dt;metrics.updates++;
 rounds?.update(dt);
 daily?.refresh(dt);
 homes?.update(dt);
 for(const j of jobs){
  if(j.home)continue;
  if(j.ambient){if(j.actor.state!=='walking'&&(j.sleepRequested||j.goHomeRequested||rounds.elapsed-j.round.startedAt>=90)){rounds.stageComplete(j,'trade');homes.start(j);}continue;}
  const a=j.actor,s=j.station,target={x:s.origin.x/context.surface.s,y:s.origin.y/context.surface.s};
  if(j.mode==='carry'){
   s.actorVisible=false;s.active=false;
   if(nativeCarry.completed){j.loops=0;rounds.note(j,'water-delivered-bucket-returned-rope-released',{trips:nativeCarry.metrics.trips});rounds.stageComplete(j,'draw-water');homes.start(j);}
   continue;
  }
  s.actorVisible=j.mode==='work'||j.mode==='rest';
  if(j.mode==='walk'){
   // Even after sunset, finish the remaining route and all stages of this
   // finite round. Never abandon watering / sowing / drying halfway through.
   if(Math.hypot(a.x-target.x,a.y-target.y)<1.25){startWork(j);}
   else if(a.state!=='walking'){j.retry=(j.retry||0)-dt;if(j.retry<=0)route(j,s);}
   continue;
  }
  stop(a);j.time+=dt;
  if(j.mode==='settle'){if(j.time<j.wait)continue;j.mode='work';j.time=0;s.actorVisible=true;s.active=true;}
  if(j.mode==='rest'){s.active=false;if(j.time>=j.wait){const next=rounds.stageComplete(j,s.actionId);if(next){j.index++;route(j,station(next));}else homes.start(j);}continue;}
  const c=s.cycle;c.setTime(j.time);
  if(j.time>=c.duration){
   j.time-=c.duration;metrics.workLoops++;j.loops++;
   if(s.actionId==='draw-water'){
    nativeWell.completeHaul();
    if(j.loops>=nativeWell.haulsRequired){rounds.note(j,'well-haul-complete');j.mode='carry';j.time=0;nativeCarry.start({job:j,drawStation:s,carryStation:station('carry-water')});}else c.setTime(j.time);
   }else{j.loops=0;j.mode='rest';j.time=0;j.wait=s.actionId==='mill'?1.4:.9;c.setTime(c.duration-1e-5);rounds.note(j,'finish-and-release',{action:s.actionId});}
  }
 }
 const smith=station('forge');if(smith){smithTime=daily.updateSmith(smithTime,smithTime+dt,smith.cycle.duration);smith.actorVisible=true;smith.active=!daily.smithRest;smith.cycle.setTime(smithTime);syncSmith();}
 nativeCarry?.updateBefore(dt,bound);
 base.update(dt,bound);
 nativeCarry?.updateAfter(dt,bound);
 daily?.observe(dt);
}
function append(castList,g,context){
 base.append(castList,g,context);
 if(!initialized&&context.area==='village'&&!error){const waiting=new Set(['courier','herbalist','stoneworker','merchant'].map(role=>'walk-r7-'+role));for(let i=castList.length-1;i>=0;i--)if(waiting.has(castList[i].id))castList.splice(i,1);}
 if(error||!ready||!initialized||context.area!=='village')return;
 for(const j of jobs)if(j.station.actorVisible||nativeCarry?.hidesWalker(j.actor.id)){const index=castList.findIndex(v=>v.id===j.actor.id);if(index>=0)castList.splice(index,1);}
 const v=context.view,w=env.width||g.canvas.width,h=env.height||g.canvas.height;
 const visible=stations.map(s=>{const b=skin.geometry(s).visualBounds;return b.maxX*v.s+v.x>=-90&&b.minX*v.s+v.x<=w+90&&b.maxY*v.s+v.y>=-90&&b.minY*v.s+v.y<=h+90;});
 skin.render(stations,visible);skin.append(castList,g);
 const well=station('draw-water');if(well&&nativeWell)castList.push(...nativeWell.collect(g,well));
 const mill=station('mill');if(mill)castList.push(...collectNativeMill(mill,g));
 nativeCarry?.append(castList,g);
 homes?.compose(castList,g);
}
function guarded(fn){return (...args)=>{try{return fn(...args);}catch(e){error=String(e);for(const j of jobs){j.actor.state='idle';j.actor._wait=.1;j.station.actorVisible=false;}console.error('Local work integration:',e);}};}
const api={version:'existing-scene-work-round-r2',get ready(){return ready&&initialized;},get error(){return error;},get stations(){return stations;},get jobs(){return jobs;},get env(){return env;},
 drawGround(g){if(ready&&!error&&env?.area==='village')nativeWell?.drawGround(g);},
 repairDepth(layers){if(!ready||error)return;for(const o of layers)if(o.id==='old-well'||o.id==='squareN')nativeWell?.repairDepth(o.can,o.worldBox);},
 nativeWellSnapshot(){return nativeWell?.snapshot(station('draw-water'));},
 get carry(){return nativeCarry;},
 get navigation(){return workNavigation;},
 get homes(){return homes;},
 get daily(){return daily;},
 get rounds(){return rounds;},
 free,cast,handlesSmith:()=>!error&&ready&&initialized&&!!station('forge')&&env?.area==='village',
 snapshot(){return{version:this.version,ready:this.ready,error,localOnly:true,published:false,visualAccepted:false,area:env?.area,clock,metrics:{...metrics},deferred:sceneConfiguration?.stations.filter(s=>s.enabled===false).map(s=>({id:s.id,reason:s.reason})),stations:stations.map(s=>({id:s.id,action:s.actionId,role:s.role,origin:s.origin,active:s.active,actorVisible:s.actorVisible,phase:s.cycle.phase,stage:s.cycle.stage,foot:s.cycle.actor,geometry:skin.geometry(s)})),jobs:jobs.map(j=>({role:j.role,mode:j.mode,action:j.station.actionId,time:j.time,position:{x:j.actor.x,y:j.actor.y}})),rendering:skin?.snapshot?.()};},
 debug:{requestWork(){return false;},get skin(){return skin;}},
 drawDebug(g){if(!new URLSearchParams(location.search).has('workDebug')||env?.area!=='village')return;g.save();g.strokeStyle='#d99842';g.lineWidth=1;for(const p of polygons){g.beginPath();p.points.forEach((v,i)=>i?g.lineTo(...v):g.moveTo(...v));g.closePath();g.stroke();}g.restore();}
};
window.NPCWorkActions=api;
async function install(){await window.VillageWalkR7Load;base=window.VillageWalkR16;if(!base)throw Error('R16 walking integration unavailable');
 const original={update:base.update,append:base.append,contactActors:base.contactActors};base={...base,...original,get world(){return window.VillageWalkR16.world;},get gaits(){return window.VillageWalkR16.gaits;}};
 window.VillageWalkR16.contactActors=area=>original.contactActors(area).filter(n=>!homes?.isHidden(n.source));
 window.VillageWalkR16.update=guarded(update);window.VillageWalkR16.append=guarded(append);
 const oldFree=PreviewContacts.npcFree;PreviewContacts.npcFree=(n,x,y,obstacles)=>!cast([n.x,n.y],[x,y],PreviewContacts.radius(n))&&oldFree(n,x,y,obstacles);
}
install().catch(e=>{error=String(e);console.error(e);});
