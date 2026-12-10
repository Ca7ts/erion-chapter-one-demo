// Local game adapter: the five reviewed ambient NPCs, with no persistence or UI.
// Original named NPCs, original paintings and story interactions stay in their
// existing render/update pipeline. All navigation uses the live map predicates.
import {loadRig,createCycle,SECTORS} from '../../npc-walking-r16/assets/runtime.mjs?v=9e74623a0a36e0e3';
import {GameSkin} from '../../npc-walking-r16/game-renderer.mjs?v=9e74623a0a36e0e3';
import {MovementGait} from '../../npc-walking-r16/movement-gait.mjs?v=9e74623a0a36e0e3';
const strideProjection=dir=>1/(Math.hypot(dir.x,dir.y/.42)||1);
import {createWorld} from './walking-schedule-world.mjs';

const roles = ['guard','courier','merchant','stoneworker','herbalist'];
const labels = ['巡邏守衛','村間信使','行旅商人','採石工','草藥採集者'];
const prefix = 'walk-r7-';
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
const root = window.ErionAssetURL("media/npc-walking-r16/",window.ErionNPCMediaBase);
let ready = false, loading = null, failure = null, rigs, skin, config;
const loadProgress={completed:0,total:25};
let world = null, gaits = [], env = null, boundGround = null, scale = .56;
let currentArea = '', enabled = true, lastVisible = [], frame = 0;
const timings = [], metrics = {updates:0,renderedFrames:0,contacts:0,invalidRoots:0,
  maxPairPenetration:0,footstepSounds:0,pauses:0,initializationMs:0};
const soundBank = new Map(), lastContact = new Map();
let unlocked = false, voiceCount = 0;

function unlock(e) {
  if (!e.isTrusted || !globalThis.Howl) return;
  unlocked = true;
  // Resume only on a real gesture; never suspend/replace the game's context.
  if (globalThis.Howler?.ctx?.state === 'suspended') Howler.ctx.resume().catch(()=>{});
}
window.addEventListener('pointerdown',unlock,{passive:true});
window.addEventListener('keydown',unlock,{passive:true});
function stopSounds(){for(const h of soundBank.values())h.stop();voiceCount=0;}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopSounds();});
window.addEventListener('pagehide',()=>{stopSounds();for(const h of soundBank.values())h.unload();soundBank.clear();});
function footstep(event){
  metrics.contacts++;
  if(!unlocked || !env?.motion || document.hidden || window.GameAudio?.blocked || voiceCount>=6)return;
  const opts=window.GameAudio?.effectsPreferences||{};
  if(opts.muted || opts.volume===0 || event.speed<=1)return;
  const x=event.x*scale,y=event.y*scale,p=env.player;
  const distance=Math.hypot(x-p.x,y-p.y),near=Math.max(0,1-distance/330);
  if(near<.02)return;
  const old=lastContact.get(event.actorId),now=performance.now();
  if(old&&(now-old.time<190||old.side===event.side))return;
  // Village walking surface is the surveyed stone street. Future areas must
  // supply their own material mapping; this adapter is village-only.
  const variant=(old?.variant??-1)+1,key='stone-'+(variant%3+1);
  if(!soundBank.has(key))soundBank.set(key,new Howl({src:[window.ErionAssetURL('audio/clips/'+key+'.wav',root).href],
    preload:true,volume:0,onend:()=>{voiceCount=Math.max(0,voiceCount-1);},
    onplayerror:()=>{voiceCount=Math.max(0,voiceCount-1);}}));
  const h=soundBank.get(key);if(h.state()!=='loaded')return;
  const id=h.play();voiceCount++;h.volume(.0385*near*near*(opts.volume??1),id);
  h.stereo(clamp((x-p.x)/250,-.75,.75),id);
  lastContact.set(event.actorId,{time:now,side:event.side,variant});metrics.footstepSounds++;
}

function contactActors(area){
  if(!enabled||!world||area!=='village'||currentArea!=='village')return [];
  return world.actors.filter(a=>!a._homeHidden).map(a=>({id:a.id,x:a.x*scale,y:a.y*scale,radius:a.radius*scale,
    source:a,height:config.actorHeight*scale}));
}

function makePhysics(ground,surface){
  // Keep formal ground, footprint, bridge/elevation and CCD predicates.
  const baseOptions={walk:ground.inside,cross:(a,b)=>surface.cross(...a,...b),
    meta:surface.meta,step:Math.min(.4,scale*.45)};
  const staticMotion=StrictFootprintMotion.create({...baseOptions,castSolid:(a,b)=>surface.strictCast?.(a,b)});
  const staticNav=createMapNavigation({walk:ground.inside,clear:staticMotion.clear,
    size:[surface.width||config.width*scale,surface.height||config.height*scale],cell:8,nearest:true});
  let dynamic=[];
  const motion=StrictFootprintMotion.create({...baseOptions,castSolid:(a,b)=>{
    let first=surface.strictCast?.(a,b)||null;
    for(const n of dynamic){const hit=PreviewContacts.sweep(a,b,n,config.actorFootRadius*scale);
      if(hit&&(!first||hit.t<first.t))first=hit;}
    return first;
  }});
  const to=p=>[p.x*scale,p.y*scale],from=p=>({x:p[0]/scale,y:p[1]/scale});
  const external=()=>[
    ...PreviewContacts.actors('village').filter(n=>!n.id.startsWith(prefix)),
    ...(env?.player?[{id:'player',x:env.player.x,y:env.player.y,radius:PreviewContacts.heroRadius}]:[])
  ];
  const collision={
    free:(p)=>ground.inside(p.x*scale,p.y*scale),
    sweep(p,v){const r=staticMotion.move(to(p),[v.x*scale,v.y*scale]);return r.contacts?.[0]||null;},
    slide(p,v,r,others=[]){
      dynamic=[...external(),...others.map(n=>({...n,x:n.x*scale,y:n.y*scale,radius:n.radius*scale}))];
      const result=motion.move(to(p),[v.x*scale,v.y*scale]),q=from(result.position);
      return {...q,dx:q.x-p.x,dy:q.y-p.y,contacts:(result.contacts||[]).map(c=>({id:c.id.replace(/^npc:/,''),normal:{x:c.normal[0],y:c.normal[1]}}))};
    }
  };
  const navigator={
    findPath(a,b){const points=staticNav.route(to(a),to(b)).map(from);
      return {points,reason:points.length===1?'direct-clear':'astar',expanded:staticNav.last?.visited||0};},
    clear:(a,b)=>staticMotion.clear(to(a),to(b)),
    nearestFree(p){const q=staticNav.points.filter((v,i)=>staticNav.grid[i]).reduce((best,v)=>
      !best||Math.hypot(v[0]-p.x*scale,v[1]-p.y*scale)<Math.hypot(best[0]-p.x*scale,best[1]-p.y*scale)?v:best,null);
      return q&&from(q);}
  };
  const neighbors=()=>external().map(n=>({...n,x:n.x/scale,y:n.y/scale,
    radius:n.radius/scale,avoidanceRadius:40}));
  const spawnFree=(p,r)=>external().every(n=>Math.hypot(p.x*scale-n.x,
    (p.y*scale-n.y)*PreviewContacts.scaleY)>r*scale+n.radius+1);
  return {collision,navigator,staticNav,external,neighbors,spawnFree};
}

// Bound concurrent role loads; retain source ordering and the approved art.
async function loadInBatches(items,limit,loadItem){
 const results=new Array(items.length);let next=0;
 async function worker(){for(;;){const i=next++;if(i>=items.length)return;results[i]=await loadItem(items[i],i);}}
 await Promise.all(Array.from({length:Math.min(limit,items.length)},()=>worker()));return results;
}
async function load(){
  if(loading)return loading;
  loading=(async()=>{
    const response=await fetch(window.ErionAssetURL('map-config.json',root));
    if(!response.ok)throw Error('NPC map metadata '+response.status);
    config=await response.json();rigs=[];skin=new GameSkin(roles.length);
    // Three independent roles may load together; each role still yields
    // between views while building the unchanged animation caches.
    rigs=await loadInBatches(roles,3,async(role,i)=>{
      const views=new Map(),cycles=new Map();
      for(const sector of SECTORS){
        const rig=await loadRig(role,sector.id);
        if(!views.has(sector.view)){views.set(sector.view,rig);loadProgress.completed++;}
        cycles.set(sector.id,createCycle(rig,sector.id,{height:config.actorHeight,speed:40+i*1.5}));
        await new Promise(resolve=>setTimeout(resolve,0));
      }
      return {role,views,cycles};
    });
    ready=true;
  })().catch(error=>{failure=String(error);console.error('Village NPC R16:',error);});
  return loading;
}
function enter(){
  const started=performance.now();
  scale=env.surface.s;
  const physics=makePhysics(env.ground,env.surface);
  physics.movementScale=(actor,direction)=>strideProjection(direction);
  physics.beforeMove=(actor,movement,dt)=>gaits.find(g=>g.actor===actor)?.prepare(dt,movement);
  world=createWorld(config,rigs.map((r,i)=>({id:prefix+r.role,role:r.role,
    spawn:config.spawnPoints.find(p=>p.role===r.role),radius:config.actorFootRadius,
    speed:40+i*1.5,interestCount:4})),20261128,physics);
  world.debug.gamePhysics=physics;
  gaits=rigs.map((r,i)=>new MovementGait({role:r.role,actor:world.actors[i],cycles:r.cycles,initialSector:'SE',onContact:footstep}));
  boundGround=env.ground;
  metrics.initializationMs=performance.now()-started;
}

function update(dt,context){
  env=context;currentArea=context.area;
  if(!enabled||context.area!=='village'||!window.LargeVillageEnabled){
    if(skin?.renderer.cache.size)skin.releaseGPU();
    api.accumulator=0;stopSounds();return;
  }
  if(!ready){load();return;}
  if(!world||boundGround!==context.ground)enter();
  if(!context.motion||document.hidden){metrics.pauses++;api.accumulator=0;stopSounds();return;}
  const start=performance.now();
  // Physics and gait alternate at 120 Hz. Keep substep remainder; never discard
  // the displacement of a route corner between two animation updates.
  api.accumulator+=Math.min(Math.max(dt,0),.1);
  while(api.accumulator+1e-9>=1/120){
    for(let i=0;i<world.actors.length;i++){
      const a=world.actors[i];a.baseSpeed??=40+i*1.5;
      // Projection now uses this substep's resolved steering direction inside
      // world.tick, not a stale heading or a gait-generated movement hold.
      a.speed=a.baseSpeed;
    }
    world.update(1/120);
    for(const gait of gaits)gait.update(1/120);
    api.accumulator=Math.max(0,api.accumulator-1/120);metrics.updates++;
  }
  if(++frame%30===0){
    for(const a of world.actors)if(!a._homeHidden&&!window.NPCWorkActions?.homes?.occupiesDoorway(a)&&!context.ground.inside(a.x*scale,a.y*scale))metrics.invalidRoots++;
    const all=contactActors('village');
    for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
      const a=all[i],b=all[j],d=Math.hypot(a.x-b.x,(a.y-b.y)*PreviewContacts.scaleY);
      metrics.maxPairPenetration=Math.max(metrics.maxPairPenetration,a.radius+b.radius-d);
    }
  }
  timings.push(performance.now()-start);if(timings.length>600)timings.shift();
}

function append(cast,g,context){
  if(!enabled||!ready||!world||context.area!=='village'||currentArea!=='village')return;
  const view=context.view,h=config.actorHeight*scale;
  // view: world transform is translate(view.x,view.y), then scale(view.s).
  const visible=world.actors.map(a=>{
    const x=a.x*scale*view.s+view.x,y=a.y*scale*view.s+view.y;
    return x>=-h*view.s&&x<=(env.width||g.canvas.width)+h*view.s&&
      y>=-h*view.s&&y<=(env.height||g.canvas.height)+h*view.s;
  });
  lastVisible=visible;skin.render(gaits,visible);metrics.renderedFrames++;
  for(let i=0;i<world.actors.length;i++)if(visible[i]){
    const a=world.actors[i],x=a.x*scale,y=a.y*scale;
    cast.push({id:a.id,kind:'npc',y,draw:()=>{
      env.surface.shadow(g,x,y,h);
      g.save();g.scale(scale,scale);skin.draw(g,i,a.x,a.y);g.restore();
    }});
  }
}

function guarded(fn){return (...args)=>{try{return fn(...args);}catch(error){
  failure=String(error);enabled=false;stopSounds();console.error('Village NPC R16 disabled:',error);
}};}
const api={version:'local-village-walk-r16-eight-direction',accumulator:0,update:guarded(update),append:guarded(append),contactActors,
  get ready(){return ready;},get error(){return failure;},get world(){return world;},
  get gaits(){return gaits;},get skin(){return skin;},get env(){return env;},
  snapshot(){return {version:this.version,ready,error:failure,area:currentArea,scale,
    sourceRoles:rigs?.map((r,i)=>({role:r.role,label:labels[i],views:[...r.views.keys()],revision:'r16-final-approved'})),loadProgress:{...loadProgress},rendering:skin?.snapshot(),
    metrics:{...metrics,updateMeanMs:timings.reduce((s,n)=>s+n,0)/(timings.length||1)},
    visible:lastVisible,world:world?.snapshot(),gaits:gaits.map((g,i)=>({role:roles[i],metrics:g.metrics,
      sector:g.sector,phase:g.phase,cycleDistance:g.cycleDistance,diagnostics:g.snapshot?.(),
      pelvis:g.pose.pelvisOffset,feet:g.feet,flip:g.pose.flip,motionDirection:g.motionDirection,
      stationaryTime:g.stationaryTime||0,swing:g.swing,resolvedMotion:g.actor.resolvedMotion,
      forwardProgressSpeed:g.actor.forwardProgressSpeed||0,stalledFor:g.actor._blocked||0})),reviewedArtApplied:true,localIntegrationOnly:true};},
  setEnabled(value){enabled=!!value;stopSounds();}
};
window.VillageWalkR7=api;
window.VillageWalkR16=api;
