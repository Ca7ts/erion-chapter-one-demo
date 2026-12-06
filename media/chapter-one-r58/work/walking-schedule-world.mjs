// Isolated local NPC navigation. Coordinates are native map pixels, +Y down.
// Footprints are circles; art bounds never become colliders.
const EPS=1e-8,SKIN=.035,TAU=Math.PI*2;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const len=v=>Math.hypot(v.x,v.y),dot=(a,b)=>a.x*b.x+a.y*b.y;
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
const xy=p=>Array.isArray(p)?{x:p[0],y:p[1]}:{x:p.x,y:p.y};
const unit=v=>{const d=len(v);return d>EPS?{x:v.x/d,y:v.y/d}:{x:0,y:0};};
export function seededRandom(seed=1){let a=typeof seed==='number'?seed>>>0:[...String(seed)].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261);return()=>{a+=0x6D2B79F5;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
export function pointInPolygon(p,points){let inside=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const a=points[i],b=points[j];if(((a.y>p.y)!==(b.y>p.y))&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;}return inside;}
function nearestSegment(p,a,b){const v=sub(b,a),n=dot(v,v),t=n?clamp(dot(sub(p,a),v)/n,0,1):0;return{x:a.x+v.x*t,y:a.y+v.y*t};}
export function circleSegmentDistance(p,a,b){return len(sub(p,nearestSegment(p,xy(a),xy(b))));}
function circleHit(p,v,c,r){const q=sub(p,c),d2=dot(q,q),rr=r*r,into=dot(q,v);if(d2<rr-EPS){return{t:0,normal:len(q)>EPS?unit(q):unit({x:-v.x,y:-v.y})};}const A=dot(v,v);if(A<EPS||into>=0)return null;const disc=into*into-A*(d2-rr);if(disc<0)return null;const t=(-into-Math.sqrt(disc))/A;if(t< -EPS||t>1+EPS)return null;return{t:clamp(t,0,1),normal:unit({x:q.x+v.x*t,y:q.y+v.y*t})};}
function segmentHit(p,v,a,b,r){let best=null;const check=h=>{if(h&&dot(v,h.normal)<-EPS&&(!best||h.t<best.t))best=h;};check(circleHit(p,v,a,r));check(circleHit(p,v,b,r));const e=sub(b,a),L=len(e);if(L<EPS)return best;const tangent={x:e.x/L,y:e.y/L},n={x:-tangent.y,y:tangent.x},d=dot(sub(p,a),n),speed=dot(v,n);
 for(const sign of [-1,1]){const normal={x:n.x*sign,y:n.y*sign};if(dot(v,normal)>=-EPS)continue;const t=(sign*r-d)/speed;if(t< -EPS||t>1+EPS)continue;const q={x:p.x+v.x*t,y:p.y+v.y*t},along=dot(sub(q,a),tangent);if(along>=-EPS&&along<=L+EPS)check({t:clamp(t,0,1),normal});}
 return best;
}
class SpatialHash{constructor(size=128){this.size=size;this.cells=new Map();}keys(b){const out=[];for(let y=Math.floor(b.y0/this.size);y<=Math.floor(b.y1/this.size);y++)for(let x=Math.floor(b.x0/this.size);x<=Math.floor(b.x1/this.size);x++)out.push(x+','+y);return out;}add(item,b){for(const k of this.keys(b)){if(!this.cells.has(k))this.cells.set(k,[]);this.cells.get(k).push(item);}}query(b){const out=[],seen=new Set();for(const k of this.keys(b))for(const item of this.cells.get(k)||[])if(!seen.has(item)){seen.add(item);out.push(item);}return out;}}
function bounds(points,pad=0){return{x0:Math.min(...points.map(p=>p.x))-pad,y0:Math.min(...points.map(p=>p.y))-pad,x1:Math.max(...points.map(p=>p.x))+pad,y1:Math.max(...points.map(p=>p.y))+pad};}
export function createCollisionMap(map){
 if(!(map.width>0&&map.height>0))throw Error('Map needs positive native-pixel width and height.');
 const shapes=[],edges=[],hash=new SpatialHash(map.broadphaseCellSize||128),shapeHash=new SpatialHash(map.broadphaseCellSize||128);
 const addEdge=(a,b,pad,id)=>{const e={a,b,pad,id};edges.push(e);hash.add(e,bounds([a,b],pad));};
 const boundary=(map.boundaryPolygon||[[0,0],[map.width,0],[map.width,map.height],[0,map.height]]).map(xy);
 for(let i=0;i<boundary.length;i++)addEdge(boundary[i],boundary[(i+1)%boundary.length],0,'world-boundary');
 for(const c of map.colliders||[]){const id=c.id||'obstacle-'+shapes.length;let s;if(c.type==='circle'){s={id,type:'circle',x:c.x,y:c.y,radius:c.radius||0};hash.add(s,{x0:c.x-s.radius,y0:c.y-s.radius,x1:c.x+s.radius,y1:c.y+s.radius});shapeHash.add(s,{x0:c.x-s.radius,y0:c.y-s.radius,x1:c.x+s.radius,y1:c.y+s.radius});}
  else if(c.type==='segment'){const a=xy(c.a),b=xy(c.b),pad=(c.thickness||0)/2;s={id,type:'segment',a,b,pad};addEdge(a,b,pad,id);shapeHash.add(s,bounds([a,b],pad));}
  else if(c.type==='polygon'||c.points){const points=c.points.map(xy);if(points.length<3)throw Error('Polygon '+id+' requires at least three points.');s={id,type:'polygon',points};shapeHash.add(s,bounds(points));for(let i=0;i<points.length;i++)addEdge(points[i],points[(i+1)%points.length],0,id);}
  else throw Error('Unsupported collider '+id);shapes.push(s);
 }
 const free=(p,r)=>{if(!pointInPolygon(p,boundary))return false;const box={x0:p.x-r,y0:p.y-r,x1:p.x+r,y1:p.y+r};for(const e of hash.query(box)){if(e.type==='circle'){if(len(sub(p,e))<r+e.radius-SKIN/2)return false;}else if(circleSegmentDistance(p,e.a,e.b)<r+e.pad-SKIN/2)return false;}for(const s of shapeHash.query(box))if(s.type==='polygon'&&pointInPolygon(p,s.points))return false;return true;};
 const sweep=(p,v,r,dynamic=[])=>{let result=null;const choose=(h,id)=>{if(h&&dot(v,h.normal)<-EPS&&(!result||h.t<result.t))result={...h,id};};const box=bounds([p,{x:p.x+v.x,y:p.y+v.y}],r+.01);for(const e of hash.query(box))choose(e.type==='circle'?circleHit(p,v,e,r+e.radius):segmentHit(p,v,e.a,e.b,r+e.pad),e.id);for(const e of dynamic)choose(circleHit(p,v,e,r+e.radius),e.id);return result;};
 const slide=(p,v,r,dynamic=[])=>{let pos={x:p.x,y:p.y},remaining={...v},contacts=[];for(let i=0;i<6&&len(remaining)>EPS;i++){const hit=sweep(pos,remaining,r,dynamic);if(!hit){pos.x+=remaining.x;pos.y+=remaining.y;break;}const t=Math.max(0,hit.t-SKIN/Math.max(len(remaining),SKIN));pos.x+=remaining.x*t;pos.y+=remaining.y*t;remaining.x*=1-t;remaining.y*=1-t;const into=dot(remaining,hit.normal);if(into<0){remaining.x-=hit.normal.x*into;remaining.y-=hit.normal.y*into;}contacts.push({id:hit.id,normal:hit.normal});if(t===0&&Math.abs(into)<EPS)break;}return{x:pos.x,y:pos.y,dx:pos.x-p.x,dy:pos.y-p.y,contacts};};
 return{width:map.width,height:map.height,boundary,shapes,edges,free,sweep,slide};
}
class Heap{constructor(){this.a=[];}push(v){let i=this.a.length;this.a.push(v);while(i){const p=(i-1)>>1;if(this.less(this.a[p],v))break;this.a[i]=this.a[p];i=p;}this.a[i]=v;}less(a,b){return a.f<b.f||(a.f===b.f&&(a.h<b.h||(a.h===b.h&&a.tie<=b.tie)));}pop(){const a=this.a,out=a[0],v=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let c=i*2+1;if(c+1<a.length&&this.less(a[c+1],a[c]))c++;if(this.less(v,a[c]))break;a[i]=a[c];i=c;}a[i]=v;}return out;}get length(){return this.a.length;}}
export function createNavigator(map,collision=createCollisionMap(map),seed=1){
 const random=seededRandom(seed);
 const cell=map.cellSize||16,cols=Math.ceil(map.width/cell),rows=Math.ceil(map.height/cell),N=cols*rows,caches=new Map();
 const point=i=>({x:(i%cols+.5)*cell,y:(Math.floor(i/cols)+.5)*cell});
 function grid(radius){const key=radius.toFixed(4);if(!caches.has(key)){const valid=new Int8Array(N);valid.fill(-1);caches.set(key,{valid,links:new Map()});}return caches.get(key);}
 function valid(i,r,g){if(i<0||i>=N)return false;if(g.valid[i]<0)g.valid[i]=collision.free(point(i),r)?1:0;return !!g.valid[i];}
 function clear(a,b,r){return !collision.sweep(a,sub(b,a),r);}
 function nearest(p,r,requireLOS=true){const g=grid(r),cx=clamp(Math.floor(p.x/cell),0,cols-1),cy=clamp(Math.floor(p.y/cell),0,rows-1);let best=null,bestD=Infinity;for(let ring=0;ring<Math.max(cols,rows);ring++){for(let y=Math.max(0,cy-ring);y<=Math.min(rows-1,cy+ring);y++)for(let x=Math.max(0,cx-ring);x<=Math.min(cols-1,cx+ring);x++){if(Math.max(Math.abs(x-cx),Math.abs(y-cy))!==ring)continue;const id=y*cols+x;if(!valid(id,r,g))continue;const q=point(id),d=len(sub(q,p));if(d<bestD&&(!requireLOS||clear(p,q,r))){best=id;bestD=d;}}if(best!==null&&ring*cell>bestD+cell)return best;if(ring>12&&requireLOS&&best===null)return null;}return best;}
 function findPath(start,end,radius=14.3){const startPoint=xy(start),desired=xy(end),g=grid(radius);if(!collision.free(startPoint,radius))return{points:[],reason:'start-blocked',expanded:0};const exact=collision.free(desired,radius),goalID=nearest(desired,radius,exact),goal=exact?desired:goalID!==null?point(goalID):null;if(!goal)return{points:[],reason:'no-free-goal',expanded:0};if(clear(startPoint,goal,radius))return{points:[goal],reason:'direct-clear',expanded:0,requested:desired,resolved:goal};const s=nearest(startPoint,radius,true),target=nearest(goal,radius,true);if(s===null||target===null)return{points:[],reason:'no-connected-grid-anchor',expanded:0};
  const costs=new Float64Array(N);costs.fill(Infinity);const parents=new Int32Array(N);parents.fill(-1);const closed=new Uint8Array(N),open=new Heap(),goalGrid=point(target);let expanded=0;const heuristic=i=>{const q=point(i),dx=Math.abs(q.x-goalGrid.x)/cell,dy=Math.abs(q.y-goalGrid.y)/cell;return Math.max(dx,dy)+(Math.SQRT2-1)*Math.min(dx,dy);};costs[s]=0;open.push({id:s,f:heuristic(s),h:heuristic(s),tie:random()});
  while(open.length){const item=open.pop(),id=item.id;if(closed[id])continue;closed[id]=1;expanded++;if(id===target)break;const x=id%cols,y=Math.floor(id/cols),a=point(id);for(const[dx,dy]of [[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,1],[-1,-1],[1,-1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=cols||ny>=rows)continue;const ni=ny*cols+nx;if(closed[ni]||!valid(ni,radius,g))continue;const key=id<ni?id*N+ni:ni*N+id;if(!g.links.has(key))g.links.set(key,clear(a,point(ni),radius));if(!g.links.get(key))continue;const next=costs[id]+(dx&&dy?Math.SQRT2:1);if(next+1e-9>=costs[ni])continue;costs[ni]=next;parents[ni]=id;const h=heuristic(ni);open.push({id:ni,f:next+h,h,tie:random()});}}
  if(!closed[target])return{points:[],reason:'no-route',expanded};const raw=[];for(let id=target;id!==-1;id=parents[id])raw.push(point(id));raw.reverse();raw.unshift(startPoint);raw.push(goal);const smooth=[];for(let i=0;i<raw.length-1;){let j=raw.length-1;while(j>i+1&&!clear(raw[i],raw[j],radius))j--;smooth.push(raw[j]);i=j;}return{points:smooth,reason:'astar',expanded,requested:desired,resolved:goal};
 }
 return{findPath,nearestFree:(p,r=14.3)=>{const i=nearest(xy(p),r,false);return i===null?null:point(i);},clear,cellSize:cell,gridColumns:cols,gridRows:rows};
}
export function createWorld(map,npcConfigs,seed=1,adapters={}){
 const random=seededRandom(seed),collision=adapters.collision||createCollisionMap(map),navigator=adapters.navigator||createNavigator(map,collision,seed),actors=[],interest=(map.interestPoints||[]).map(p=>({...p,...xy(p)})),pairCooldown=new Map();let time=0,accumulator=0,frame=0;const fixedStep=1/120,maxSteps=240;
 const metrics={substeps:0,pathRequests:0,astarPaths:0,directPaths:0,pathFailures:0,arrivals:0,idleArrivals:0,greetings:0,greetingOpportunities:0,staticContacts:0,npcContacts:0,blockedRecoveries:0,suppressedCreepSteps:0,progressYields:0,maxBacklogSeconds:0};
 function event(a,type,data={}){const e={type,time,...data};a.events.push(e);if(a.events.length>64)a.events.shift();return e;}
 function setState(a,state){if(a.state===state)return;const previous=a.state;a.state=state;event(a,'state',{from:previous,to:state});if(state!=='walking'){event(a,'stop',{reason:state});a._previousMoving=false;a.lastStep.stopped=true;}}
 function plan(a){const options=a.interests.filter(p=>p.id!==a.goal?.id&&len(sub(p,a))>a.radius*2),candidates=options.length?options:a.interests;
  // Two actors must not keep orbiting while trying to occupy one final point.
  // Prefer an unclaimed interest point; waiting actors retain their reservation.
  const available=candidates.filter(p=>!actors.some(b=>b!==a&&b.goal&&len(sub(b.goal,p))<a.radius+b.radius+4)),pool=available.length?available:candidates;
  for(let tryNo=0;tryNo<pool.length;tryNo++){const index=(Math.floor(random()*pool.length)+tryNo)%pool.length,goal=pool[index],path=navigator.findPath(a,goal,a.radius);metrics.pathRequests++;if(path.points.length){a.goal=goal;a.waypoints=path.points.map(p=>({...p}));a._pathReason=path.reason;a._blocked=0;a._replanIn=1.5+random();setState(a,'walking');event(a,'route',{goal:goal.id,method:path.reason,points:a.waypoints.length});if(path.reason==='astar')metrics.astarPaths++;else metrics.directPaths++;return true;}metrics.pathFailures++;}setState(a,'blocked');a._wait=1.5;event(a,'route-failed');return false;}
 for(let i=0;i<npcConfigs.length;i++){const cfg=npcConfigs[i],spawn=cfg.spawn||(Number.isFinite(cfg.x)&&Number.isFinite(cfg.y)?cfg:null)||map.spawnPoints?.find(p=>p.id===cfg.id||p.role===cfg.role)||map.spawnPoints?.[i]||cfg;let p=xy(spawn);const radius=cfg.radius??14.3;if(!Number.isFinite(p.x)||!Number.isFinite(p.y))throw Error('Missing spawn for '+cfg.id);const requested={...p};const spawnFree=q=>collision.free(q,radius)&&(!adapters.spawnFree||adapters.spawnFree(q,radius))&&actors.every(a=>len(sub(a,q))>=radius+a.radius+SKIN);
  if(!spawnFree(p)){let found=null;for(let ring=0;ring<80&&!found;ring++)for(let k=0;k<Math.max(1,ring*8);k++){const theta=k/Math.max(1,ring*8)*TAU,q={x:requested.x+Math.cos(theta)*ring*(map.cellSize||16),y:requested.y+Math.sin(theta)*ring*(map.cellSize||16)};if(spawnFree(q)){found=q;break;}}if(!found)throw Error('No non-overlapping spawn for '+cfg.id);p=found;}
  const allowed=cfg.interestPointIds?interest.filter(p=>cfg.interestPointIds.includes(p.id)):interest.filter(p=>!p.roles||p.roles.includes(cfg.role));if(allowed.length<1)throw Error('No interest points for '+cfg.id+' ('+cfg.role+')');
  const shuffled=[...allowed];for(let k=shuffled.length-1;k>0;k--){const j=Math.floor(random()*(k+1));[shuffled[k],shuffled[j]]=[shuffled[j],shuffled[k]];}
  const a={id:cfg.id||'npc-'+i,role:cfg.role||'resident',x:p.x,y:p.y,vx:0,vy:0,radius,avoidanceRadius:cfg.avoidanceRadius??40,speed:cfg.speed??60,state:'idle',facing:cfg.facing??0,facingVector:{x:1,y:0},distanceTravelled:0,waypoints:[],events:[],lastStep:{dx:0,dy:0,distance:0,turned:false,stopped:false},interests:shuffled.slice(0,clamp(cfg.interestCount??5,Math.min(3,shuffled.length),5)),goal:null,_wait:0,_blocked:0,_replanIn:0,_headingNotice:cfg.facing??0,_previousMoving:false};actors.push(a);if(p.x!==requested.x||p.y!==requested.y)event(a,'spawn-corrected',{requested,resolved:p});}
 for(const a of actors)plan(a);
 function arriving(a){metrics.arrivals++;event(a,'arrive',{goal:a.goal?.id});a.vx=a.vy=0;a.waypoints=[];if(random()<.6){metrics.idleArrivals++;a._wait=3+random()*5;setState(a,'idle');event(a,'idle',{duration:a._wait});}else plan(a);}
 function greet(){for(let i=0;i<actors.length;i++)for(let j=i+1;j<actors.length;j++){const a=actors[i],b=actors[j],key=a.id+'|'+b.id;if((pairCooldown.get(key)||0)>time||a.state!=='walking'||b.state!=='walking')continue;const delta=sub(b,a),d=len(delta),ua=unit(a.waypoints.length?sub(a.waypoints[0],a):a.facingVector),ub=unit(b.waypoints.length?sub(b.waypoints[0],b):b.facingVector);if(d>a.radius+b.radius+40||d<a.radius+b.radius+4||dot(ua,ub)>-.55||dot(ua,unit(delta))<.4)continue;pairCooldown.set(key,time+12);metrics.greetingOpportunities++;if(random()<.4){for(const n of [a,b]){n._wait=1.5;setState(n,'greeting');event(n,'greet',{other:n===a?b.id:a.id,duration:1.5});}metrics.greetings++;}}}
 function tick(dt){time+=dt;metrics.substeps++;greet();const order=actors.map((_,i)=>(i+frame)%actors.length);frame++;
  for(const index of order){const a=actors[index];if(a.state!=='walking'){a.vx=a.vy=0;a._wait-=dt;if(a._wait<=0){if(a.waypoints.length)setState(a,'walking');else plan(a);}continue;}
   while(a.waypoints.length&&len(sub(a.waypoints[0],a))<Math.max(1.1,a.speed*dt)){a.waypoints.shift();}
   if(!a.waypoints.length){arriving(a);continue;}
   const target=a.waypoints[0],to=sub(target,a),distance=len(to),forward=unit(to);let desired={x:forward.x*a.speed,y:forward.y*a.speed};const dynamic=actors.filter(b=>b!==a&&!b._homeHidden).map(b=>({id:b.id,x:b.x,y:b.y,radius:b.radius+SKIN}));
   for(const b of [...actors,...(adapters.neighbors?.()||[])]){if(a===b||a.id===b.id||b._homeHidden)continue;const delta=sub(a,b),d=len(delta),reach=Math.max(a.avoidanceRadius,b.avoidanceRadius,a.radius+b.radius+4);if(d>=reach)continue;const away=d>EPS?{x:delta.x/d,y:delta.y/d}:{x:a.id<b.id?-1:1,y:0},strength=clamp((reach-d)/(reach-a.radius-b.radius),0,1);desired.x+=away.x*a.speed*.9*strength;desired.y+=away.y*a.speed*.9*strength;
    if(dot(forward,away)<-.15){desired.x+=-forward.y*a.speed*.85*strength;desired.y+=forward.x*a.speed*.85*strength;}}
   // Separation may move sideways, but must not drive backwards from its
   // current route target. If passing is impossible, yield and select another
   // patrol interest instead of circling an occupied contact forever.
   const reverse=dot(desired,forward);if(reverse<0){desired.x-=forward.x*reverse;desired.y-=forward.y*reverse;}
   const direction=unit(desired),movementScale=clamp(adapters.movementScale?.(a,direction,dt)??1,0,1),speed=Math.min(a.speed,len(desired))*movementScale,limit=Math.min(speed*dt,distance),wanted={x:direction.x*limit,y:direction.y*limit};
   let moved=collision.slide(a,wanted,a.radius,dynamic),d=Math.hypot(moved.dx,moved.dy);
   // Sub-pixel wall creep is not useful locomotion. Stop the ROOT too, rather
   // than hiding an opposite-facing movement only in the animation renderer.
   const minimumSpeed=a.minimumWalkSpeed??2.5;if(d/dt<minimumSpeed){if(d>EPS)metrics.suppressedCreepSteps++;moved={...moved,x:a.x,y:a.y,dx:0,dy:0};d=0;}
   // This is the one direction authority consumed by animation: avoidance
   // and footprint collision have already resolved the executable movement.
   a.resolvedMotion={x:d>EPS?moved.dx/d:0,y:d>EPS?moved.dy/d:0,dx:moved.dx,dy:moved.dy,distance:d,dt};
   adapters.beforeMove?.(a,a.resolvedMotion,dt);
   a.x=moved.x;a.y=moved.y;a.vx=moved.dx/dt;a.vy=moved.dy/dt;a.distanceTravelled+=d;a.lastStep.dx+=moved.dx;a.lastStep.dy+=moved.dy;a.lastStep.distance+=d;
   if(d>.0001){a.facing=Math.atan2(a.vy,a.vx);a.facingVector=unit({x:a.vx,y:a.vy});const turn=Math.atan2(Math.sin(a.facing-a._headingNotice),Math.cos(a.facing-a._headingNotice));if(Math.abs(turn)>Math.PI/7){event(a,'turn',{from:a._headingNotice,to:a.facing});a._headingNotice=a.facing;a.lastStep.turned=true;}if(!a._previousMoving){event(a,'start');a._previousMoving=true;}}
   else if(a._previousMoving){event(a,'stop',{reason:'contact'});a._previousMoving=false;a.lastStep.stopped=true;}
   const progress=distance-len(sub(target,a));a.forwardProgressSpeed=progress/dt;
   a._blocked=progress/dt<minimumSpeed*.5?a._blocked+dt:Math.max(0,a._blocked-dt*2);
   for(const contact of moved.contacts){if(actors.some(b=>b.id===contact.id))metrics.npcContacts++;else metrics.staticContacts++;}
   a._replanIn-=dt;
   if(a._blocked>.75&&a._replanIn<=0){a.waypoints=[];a._wait=1.5;a.vx=a.vy=0;metrics.blockedRecoveries++;metrics.progressYields++;setState(a,'yielding');event(a,'yield-route',{reason:'low-forward-progress',goal:a.goal?.id,duration:1.5});}
  }
  world.debug.onSubstep?.(actors,time);
 }
 const world={actors,metrics,get time(){return time;},get backlog(){return accumulator;},fixedStep,update(dt){if(!Number.isFinite(dt)||dt<0)throw Error('dt must be a finite nonnegative number of seconds.');for(const a of actors){a.events=[];a.lastStep={dx:0,dy:0,distance:0,turned:false,stopped:false};}accumulator+=dt;metrics.maxBacklogSeconds=Math.max(metrics.maxBacklogSeconds,accumulator);let steps=0;while(accumulator+EPS>=fixedStep&&steps<maxSteps){tick(fixedStep);accumulator=Math.max(0,accumulator-fixedStep);steps++;}return{time,steps,backlog:accumulator,actors};},snapshot(){return{time,seed,backlog:accumulator,metrics:{...metrics},actors:actors.map(a=>({id:a.id,role:a.role,x:a.x,y:a.y,vx:a.vx,vy:a.vy,radius:a.radius,state:a.state,facing:a.facing,distanceTravelled:a.distanceTravelled,goal:a.goal?.id,waypoints:a.waypoints.map(p=>({...p})),lastStep:{...a.lastStep},events:a.events.map(e=>({...e}))}))};},debug:{collision,navigator,interestPoints:interest,pointFree:(x,y,r)=>collision.free({x,y},r),findPath:(a,b,r)=>navigator.findPath(a,b,r)}};
 return world;
}
