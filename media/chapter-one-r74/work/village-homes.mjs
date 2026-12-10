// Existing eight-direction characters enter surveyed doors after putting tools
// down. Outdoor motion uses the original full-foot A*. A doorway is an explicit,
// narrow interior portal, not a bypass of arbitrary building collision.
const S=.56,copy=p=>({x:p.x,y:p.y}),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>{x=clamp(x);return x*x*(3-2*x);};
const DEFINITIONS={
 oilhouse:{id:'oilhouse',name:'油坊內間',building:'oilhouse',quad:[[191,350],[265,334],[265,532],[191,548]],approach:{x:230,y:610},inside:{x:230,y:529},sort:611,rest:15},
 west:{id:'west',name:'西巷住屋',building:'west-home',quad:[[280,1099],[326,1082],[326,1229],[280,1245]],approach:{x:303,y:1325},queue:{x:370,y:1325},inside:{x:303,y:1236},sort:1332,rest:15},
 garden:{id:'garden',name:'藥圃旁住屋',building:'middle-house',quad:[[1806,577],[1850,564],[1850,708],[1806,722]],approach:{x:1828,y:831},inside:{x:1828,y:710},sort:830,rest:19}
};
const ROLE_HOME={courier:'west',stoneworker:'oilhouse',herbalist:'garden',merchant:'west'};
const pathOf=q=>'M'+q.map(p=>p.join(' ')).join(' L')+'Z';
export class VillageHomes{
 constructor({base,getJobs,stop,returnToWork,getEnv,shouldStayInside=()=>false,onPhase=()=>{}}){Object.assign(this,{base,getJobs,stop,returnToWork,getEnv,shouldStayInside,onPhase});this.doors=Object.fromEntries(Object.entries(DEFINITIONS).map(([k,d])=>[k,{...structuredClone(d),amount:0,owner:null}]));this.metrics={requests:0,entries:0,exits:0,outdoorRouteFailures:0,portalMoves:0,portalBoundaryStops:0,maxStepNative:0};this.events=[];this.time=0;this.world=null;}
 snapshot(){return{version:'doorstep-work-round-r3',metrics:{...this.metrics},doors:Object.values(this.doors).map(d=>({id:d.id,amount:d.amount,owner:d.owner,approach:d.approach,inside:d.inside,quad:d.quad})),jobs:this.getJobs().map(j=>({role:j.role,door:j.home?.door||ROLE_HOME[j.role],phase:j.home?.phase||'work',requested:!!j.goHomeRequested,hidden:!!j.home?.hidden,position:copy(j.actor)})),events:this.events.slice(-90)};}
 note(j,phase){j.home.phase=phase;j.home.time=0;this.events.push({at:this.time,role:j.role,phase,door:j.home.door,position:copy(j.actor)});if(this.events.length>180)this.events.shift();this.onPhase(j,phase,j.home.door);}
 request(role){const j=this.getJobs().find(j=>j.role===role);if(!j||j.home)return false;j.goHomeRequested=true;return true;}
 isHidden(a){return this.getJobs().some(j=>j.actor===a&&j.home?.hidden);}
 occupiesDoorway(a){const j=this.getJobs().find(j=>j.actor===a),h=j?.home;if(!h||!['enter','closing','inside','opening-out','exit'].includes(h.phase))return false;const d=this.doors[h.door],r=Math.max(14.3,a.radius||0);return Math.abs(a.x-d.approach.x)+r<=22.01&&a.y-r*.46>=d.inside.y-8&&a.y+r*.46<=d.approach.y+8;}
 crossing(a){const j=this.getJobs().find(j=>j.actor===a);return j?.home&&['enter','exit'].includes(j.home.phase)?{j,d:this.doors[j.home.door]}:null;}
 inPortal(a,x,y){const c=this.crossing(a);if(!c)return false;const d=c.d,r=Math.max(14.3,a.radius||0),half=22;return Math.abs(x-d.approach.x)+r<=half+.01&&y-r*.46>=d.inside.y-8&&y+r*.46<=d.approach.y+8;}
 bind(){const w=this.base.world;if(!w||this.world===w)return;this.world=w;
  const collision=w.debug.collision,navigator=w.debug.navigator,slide=collision.slide.bind(collision),find=navigator.findPath.bind(navigator),self=this;
  navigator.findPath=(a,t,r)=>{if(self.crossing(a)&&self.inPortal(a,t.x,t.y))return{points:[copy(t)],reason:'surveyed-door-portal'};return find(a,t,r);};
  collision.slide=(a,delta,r,others=[])=>{
   if(!self.crossing(a))return slide(a,delta,r,others.filter(n=>!self.isHidden(n)));
   const steps=Math.max(1,Math.ceil(Math.hypot(delta.x,delta.y)/.4)),dx=delta.x/steps,dy=delta.y/steps,p=copy(a),ctx=self.getEnv();let stopped=false;
   const obstacles=others.filter(n=>n.id!==a.id&&!self.isHidden(n)).map(n=>({x:n.x,y:n.y,r:n.radius||14.3}));if(ctx?.player)obstacles.push({x:ctx.player.x/S,y:ctx.player.y/S,r:14.3});
   for(let i=0;i<steps;i++){const x=p.x+dx,y=p.y+dy;if(!self.inPortal(a,x,y)||obstacles.some(n=>Math.hypot(x-n.x,(y-n.y)/.46)<(r||14.3)+n.r)){stopped=true;break;}p.x=x;p.y=y;}
   self.metrics.portalMoves++;if(stopped)self.metrics.portalBoundaryStops++;self.metrics.maxStepNative=Math.max(self.metrics.maxStepNative,Math.hypot(p.x-a.x,p.y-a.y));
   return{...p,dx:p.x-a.x,dy:p.y-a.y,contacts:[]};
  };
 }
 route(j,target){const a=j.actor,p=this.base.world.debug.navigator.findPath(a,target,a.radius);if(!p.points.length){j.home.retry=1.5;this.stop(a);this.metrics.outdoorRouteFailures++;return false;}a.goal={id:'home-'+j.role,...target};a.waypoints=p.points;a.interests=[a.goal];a.state='walking';a._wait=0;a._blocked=0;a._replanIn=3;return true;}
 start(j){if(j.home)return true;const id=ROLE_HOME[j.role];if(!id)return false;j.station.actorVisible=false;j.station.active=false;j.mode='home';j.goHomeRequested=false;j.home={door:id,phase:'approach',time:0,retry:0,hidden:false};this.metrics.requests++;const d=this.doors[id];this.note(j,d.queue?'queue':'approach');this.route(j,d.queue||d.approach);return true;}
 initializeInside(j){const id=ROLE_HOME[j.role];if(!id||j.home)return false;const d=this.doors[id];j.station.actorVisible=false;j.station.active=false;j.mode='home';j.home={door:id,phase:'inside',time:0,retry:0,hidden:true,initialDepartureDelay:({courier:1.5,stoneworker:2.5,herbalist:3.5,merchant:4.5})[j.role]};j.actor.x=d.inside.x;j.actor.y=d.inside.y;j.actor._homeHidden=true;this.stop(j.actor);return true;}
 update(dt){this.bind();this.time+=dt;
  for(const j of this.getJobs()){const h=j.home;if(!h)continue;const a=j.actor,d=this.doors[h.door];j.station.actorVisible=false;j.station.active=false;h.time+=dt;a._homeHidden=!!h.hidden;
   if(h.phase==='queue'){if(dist(a,d.queue)<1.2){this.stop(a);if(!d.owner){d.owner=j.role;this.note(j,'approach');this.route(j,d.approach);}}else if(a.state!=='walking'){h.retry-=dt;if(h.retry<=0){h.retry=1.5;this.route(j,d.queue);}}continue;}
   if(['approach','enter','exit'].includes(h.phase)){
    const target=h.phase==='enter'?d.inside:d.approach;
    if(dist(a,target)<1.2){this.stop(a);if(h.phase==='approach'){if(d.owner&&d.owner!==j.role)continue;d.owner=j.role;this.note(j,'opening');}else if(h.phase==='enter'){this.note(j,'closing');}else this.note(j,'closing-out');}
    else if(a.state!=='walking'){h.retry-=dt;if(h.retry<=0){h.retry=1.5;this.route(j,target);}}continue;
   }
   this.stop(a);
   if(h.phase==='opening'||h.phase==='opening-out'){d.amount=Math.min(1,h.time/.85);if(d.amount>=1){h.hidden=false;a._homeHidden=false;this.note(j,h.phase==='opening'?'enter':'exit');this.route(j,h.phase==='enter'?d.inside:d.approach);}}
   else if(h.phase==='closing'||h.phase==='closing-out'){d.amount=Math.max(0,1-h.time/.8);if(!d.amount){d.owner=null;if(h.phase==='closing'){h.hidden=true;a._homeHidden=true;this.metrics.entries++;this.note(j,'inside');}else{this.metrics.exits++;this.note(j,'work-return');j.home=null;a._homeHidden=false;this.returnToWork(j);}}}
   else if(h.phase==='inside'){h.hidden=true;a._homeHidden=true;if(!this.shouldStayInside(j)&&h.time>(h.initialDepartureDelay??(d.rest+(j.role==='courier'?2:6)))&&!d.owner){d.owner=j.role;h.hidden=false;a._homeHidden=false;this.note(j,'opening-out');}}
  }
 }
 compose(cast,g){const atlas=window.LargeVillageMap?.image;if(!atlas)return;
  for(const j of this.getJobs()){const h=j.home;if(!h)continue;const i=cast.findIndex(c=>c.id===j.actor.id);if(i<0)continue;if(h.hidden){cast.splice(i,1);continue;}if(h.phase==='approach'||h.phase==='queue')continue;
   const item=cast.splice(i,1)[0],d=this.doors[h.door];d.actorDraw=item.draw;d.actor=j.actor;
  }
  for(const d of Object.values(this.doors)){if(!d.owner&&!d.amount)continue;const q=d.quad,x0=Math.min(...q.map(p=>p[0])),y0=Math.min(...q.map(p=>p[1])),x1=Math.max(...q.map(p=>p[0])),y1=Math.max(...q.map(p=>p[1]));
   const draw=d.actorDraw;d.actorDraw=null;const actor=d.actor;
   cast.push({id:'home-door-'+d.id,y:d.sort*S,draw:()=>{
    g.save();g.scale(S,S);
    // Interior is visible only inside the existing door opening.
    g.save();g.clip(new Path2D(pathOf(q)));g.fillStyle='#211911';g.fillRect(x0,y0,x1-x0,y1-y0);const glow=g.createLinearGradient(0,y0,0,y1);glow.addColorStop(0,'#100e0d');glow.addColorStop(.8,'#44311d');glow.addColorStop(1,'#7a5730');g.fillStyle=glow;g.fillRect(x0,y0,x1-x0,y1-y0);g.restore();g.restore();
    if(draw){g.save();if(actor.y<y1+23){const mask=new Path2D(pathOf(q.map(p=>p.map(v=>v*S))));mask.rect((x0-60)*S,y1*S,170*S,130*S);g.clip(mask);}draw();g.restore();}
    g.save();g.scale(S,S);const c=Math.max(.065,Math.cos(ease(d.amount)*Math.PI*.47));g.translate(x0,y0);g.transform(c,-.20*Math.sin(d.amount*Math.PI*.5),0,1,0,0);g.translate(-x0,-y0);g.clip(new Path2D(pathOf(q)));g.drawImage(atlas,x0,y0,x1-x0,y1-y0,x0,y0,x1-x0,y1-y0);g.restore();
   }});
  }
 }
}
