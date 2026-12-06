// Local work actors use the original map, A*, swept-contact and tangent solver.
// The added predicate is their entire flattened footprint, never the sprite box.
const copy=p=>({x:p.x,y:p.y}),distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const RIM=Array.from({length:64},(_,i)=>{const a=i*Math.PI/32;return [Math.cos(a),Math.sin(a)*.46];});
export class NativeWorkNavigation {
 constructor({base,getActors,radiusNative=14.3,paddingNative=2}={}){
  if(!base||typeof getActors!=='function')throw Error('Work navigation needs the original world and work actor list');
  this.base=base;this.getActors=getActors;this.radiusNative=radiusNative;this.paddingNative=paddingNative;this.context=null;this.world=null;this.motions=new WeakMap();this.grids=new Map();this.paths=new Map();
  this.metrics={routes:0,failedRoutes:0,plannedPoints:0,moves:0,contacts:0,blockedMoves:0,substepWorld:.25};
 }
 handles(actor){return !!actor&&this.context?.area==='village'&&globalThis.LargeVillageEnabled&&(this.getActors()||[]).includes(actor);}
 radius(actor){return Math.max(this.radiusNative,Number(actor?.radius)||0);}
 acceptsWorldFoot(actor,x,y,paddingNative=0){
  const ground=this.context?.ground,s=this.scale;if(!ground?.inside||!Number.isFinite(x+y)||!ground.inside(x,y))return false;
  const r=(this.radius(actor)+paddingNative)*s;
  // surface.walk/ground.inside already checks a complete flattened footprint.
  // Expanding that predicate by another footprint sealed real narrow paths.
  // Test the denser 64-point rim against raw floor metadata instead.
  for(const [dx,dy]of RIM)if(!this.context.surface.meta(x+dx*r,y+dy*r))return false;
  return true;
 }
 update(context){
  if(!context?.surface||!context?.ground)return;
  if(this.ground!==context.ground){this.ground=context.ground;this.grids.clear();this.motions=new WeakMap();}
  this.context=context;this.scale=context.surface.s;const world=this.base.world;if(!world)return;
  if(this.world===world)return;
  this.world=world;this.grids.clear();this.motions=new WeakMap();
  const collision=world.debug.collision,navigator=world.debug.navigator;
  this.originalSlide=collision.slide.bind(collision);this.originalFindPath=navigator.findPath.bind(navigator);this.originalClear=navigator.clear.bind(navigator);
  const self=this;
  collision.slide=function(actor,delta,radius,others=[]){return self.handles(actor)?self.slide(actor,delta,others):self.originalSlide(actor,delta,radius,others);};
  navigator.findPath=function(actor,target,radius){return self.handles(actor)?self.findPath(actor,target):self.originalFindPath(actor,target,radius);};
  world.debug.workFootprintNavigation=this;
 }
 motion(actor){
  let record=this.motions.get(actor);if(record)return record;
  record={obstacles:[]};const self=this;
  record.motion=globalThis.StrictFootprintMotion.create({
   walk:(x,y)=>self.acceptsWorldFoot(actor,x,y),
   cross:(a,b)=>self.context.surface.cross(...a,...b),
   meta:(x,y)=>self.context.surface.meta(x,y),step:.25,
   castSolid:(a,b)=>{
    let hit=self.context.surface.strictCast?.(a,b)||null;
    for(const n of record.obstacles){const q=globalThis.PreviewContacts.sweep(a,b,n,self.radius(actor)*self.scale);if(q&&(!hit||q.t<hit.t))hit=q;}
    return hit;
   }
  });this.motions.set(actor,record);return record;
 }
 slide(actor,delta,others){
  const record=this.motion(actor),s=this.scale,obstacles=new Map();
  for(const n of globalThis.PreviewContacts.actors('village'))if(n.id!==actor.id&&!n.id.startsWith('walk-r7-'))obstacles.set(n.id,n);
  for(const n of others)if(n.id!==actor.id)obstacles.set(n.id,{...n,x:n.x*s,y:n.y*s,radius:n.radius*s});
  if(this.context.player)obstacles.set('player',{id:'player',x:this.context.player.x,y:this.context.player.y,radius:globalThis.PreviewContacts.heroRadius});
  record.obstacles=[...obstacles.values()];const result=record.motion.move([actor.x*s,actor.y*s],[delta.x*s,delta.y*s]),p={x:result.position[0]/s,y:result.position[1]/s};
  this.metrics.moves++;this.metrics.contacts+=(result.contacts||[]).length;
  if(Math.hypot(delta.x,delta.y)>.001&&distance(actor,p)<1e-6)this.metrics.blockedMoves++;
  return{...p,dx:p.x-actor.x,dy:p.y-actor.y,contacts:(result.contacts||[]).map(c=>({...c,id:String(c.id).replace(/^npc:/,''),normal:{x:c.normal[0],y:c.normal[1]}}))};
 }
 region(actor,target,margin){
  const size=this.context.surface.data?.size||[3072,2048],x=Math.max(0,Math.floor((Math.min(actor.x,target.x)-margin)/64)*64),y=Math.max(0,Math.floor((Math.min(actor.y,target.y)-margin)/64)*64);
  return[x,y,Math.min(size[0],Math.ceil((Math.max(actor.x,target.x)+margin)/64)*64),Math.min(size[1],Math.ceil((Math.max(actor.y,target.y)+margin)/64)*64)];
 }
 grid(actor,box){
  const radius=this.radius(actor),key=[radius,...box].join(':');let cached=this.grids.get(key);if(cached)return cached;
  const [x,y,r,b]=box,s=this.scale,world=p=>({x:p[0]+x,y:p[1]+y});
  const free=(xx,yy)=>this.acceptsWorldFoot(actor,(xx+x)*s,(yy+y)*s,this.paddingNative);
  const clear=(a,b)=>{
   const from=world(a),to=world(b);if(!this.originalClear(from,to))return false;
   const n=Math.max(1,Math.ceil(distance(from,to)/2));
   for(let i=0;i<=n;i++){const t=i/n;if(!free(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t))return false;}
   return true;
  };
  cached={origin:{x,y},box,navigation:globalThis.createMapNavigation({walk:free,clear,size:[r-x,b-y],cell:8,nearest:false})};
  this.grids.set(key,cached);if(this.grids.size>5)this.grids.delete(this.grids.keys().next().value);return cached;
 }
 findPath(actor,target){
  if(!this.handles(actor))return this.originalFindPath(actor,target,actor?.radius);
  this.metrics.routes++;let points=[],box=null;
  if(Number.isFinite(actor.x+actor.y+target.x+target.y))for(const margin of [256,512,3072]){
   box=this.region(actor,target,margin);const {origin:o,navigation}=this.grid(actor,box);
   points=navigation.route([actor.x-o.x,actor.y-o.y],[target.x-o.x,target.y-o.y]).map(p=>({x:p[0]+o.x,y:p[1]+o.y}));if(points.length)break;
  }
  if(!points.length)this.metrics.failedRoutes++;this.metrics.plannedPoints+=points.length;
  this.paths.set(actor.id,{from:copy(actor),to:copy(target),points:points.map(copy),box,paddingNative:this.paddingNative});
  return{points,reason:'work-full-footprint-astar'};
 }
 snapshot(){return{radiusNative:this.radiusNative,scaleY:.46,paddingNative:this.paddingNative,rimSamples:64,metrics:{...this.metrics},paths:[...this.paths.entries()].map(([id,p])=>({id,...p}))};}
}
