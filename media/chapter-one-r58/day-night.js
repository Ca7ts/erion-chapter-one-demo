/* Local 8982 review only. Lighting never writes a save or changes navigation.
 * Painted cast shadows remain in the original art; no duplicate shadow silhouettes are invented. */
window.DayNightCycle=(()=>{
 'use strict';
 const outdoors=new Set(['village','entrance','forest','cliff','court','coast']);
 // Lamp glass, metal housing and local receivers are separate from the floor mask.
 // Surveyed in the same native 3072 × 2048 artwork as the two hanging lanterns.
 const entranceFixtures=[
  {id:'entrance-path-lantern',seed:17,clip:'M278 347 L294 347 Q298 366 294 377 L278 377 Q273 365 278 347Z',
   receiver:'M268 334 Q285 324 303 338 L305 383 Q288 394 268 382Z',light:[286,363,34,40],ground:[286,422,74,25]},
  {id:'entrance-tunnel-lantern',seed:31,clip:'M2698 214 L2710 214 L2710 232 Q2703 236 2696 231Z',
   receiver:'M2691 204 Q2703 194 2716 207 L2716 237 Q2703 245 2690 236Z',light:[2703,223,28,33],ground:[2700,285,60,23]}
 ];
 const keys=[
  [0,.24,.31,.48],[4,.24,.31,.48],[5,.30,.36,.50],[6,.52,.52,.60],
  [7,.79,.72,.66],[9,.96,.93,.88],[12,1,1,1],[15,.99,.94,.86],
  [17,.91,.73,.59],[18,.70,.49,.47],[19,.40,.38,.53],[20,.25,.32,.49],[24,.24,.31,.48]
 ];
 const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
 const wrap=h=>{const r=h%24;return r<0?r+24:r;};
 function sample(h){h=wrap(h);let k=0;while(keys[k+1][0]<h)k++;const a=keys[k],b=keys[k+1],t=smooth((h-a[0])/(b[0]-a[0]));
  const rgb=a.slice(1).map((x,i)=>x+(b[i+1]-x)*t),altitude=Math.sin((h-6)/12*Math.PI),sun=smooth((altitude+.12)/.42),night=1-sun;
  return {hour:h,rgb,sun,night,altitude,lightX:Math.cos((h-6)/12*Math.PI),warm:sun*(1-smooth((altitude-.1)/.8)),contactOpacity:.17+.23*sun,phase:h<5?'深夜':h<7?'晨曦':h<11?'上午':h<15?'日中':h<17?'午後':h<19?'夕照':h<22?'夜晚':'深夜'};
 }
 let seconds=17.5*60,playing=true,enabled=true,last=null,current=sample(17.5),area='village',held=false;
 let source=null,light=null,cadenceLast=null;const intervals=[],receivers=new Map(),stats={frames:0,totalMs:0,maxMs:0,bufferBytes:0};
 function state(){const elapsed=intervals.reduce((a,b)=>a+b,0);return {enabled,playing,held,hour:seconds/60,dayMinutes:24,phase:current.phase,area,interior:!outdoors.has(area),lighting:current,stats:{...stats,averageMs:stats.frames?stats.totalMs/stats.frames:0,frameSamples:intervals.length,frameFps:elapsed?intervals.length*1000/elapsed:0},method:'2D scene relight with original painted shadows'};}
 function setHour(h){if(!Number.isFinite(Number(h)))return;seconds=wrap(Number(h))*60;current=sample(seconds/60);last=null;}
 function beginFrame(now,options={}){area=options.area||area;held=!!options.paused||document.hidden;const dt=last===null?0:Math.min(5,Math.max(0,(now-last)/1000));last=now;
  if(!held){if(cadenceLast!==null){const gap=now-cadenceLast;if(gap>0&&gap<1000){intervals.push(gap);if(intervals.length>120)intervals.shift();}}cadenceLast=now;}else{cadenceLast=null;intervals.length=0;}
  if(enabled&&playing&&!held){seconds=(seconds+dt)%1440;current=sample(seconds/60);}
 }
 function receiver(key){if(receivers.has(key))return receivers.get(key);const d=key==='village'?window.VillagePlaza?.data:window.ChapterExpansion?.data(key);if(!d?.floors)return null;
  const c=document.createElement('canvas');c.width=768;c.height=Math.round(c.width*d.size[1]/d.size[0]);const g=c.getContext('2d');g.scale(c.width/d.size[0],c.height/d.size[1]);g.fillStyle='#fff';
  for(const f of d.floors)for(const p of f.paths)g.fill(new Path2D(p));
  for(const flight of [...d.stairs||[],...d.bridges||[]]){const a=flight.lines[0],b=flight.lines.at(-1);g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(a[2],a[3]);g.lineTo(b[2],b[3]);g.lineTo(b[0],b[1]);g.closePath();g.fill();}
  g.globalCompositeOperation='destination-out';for(const [,p]of d.blocks||[])g.fill(new Path2D(p));
  // Tall foreground surfaces must never receive a ground pool of light.
  for(const o of d.depth||[])g.fill(new Path2D(o.path),'evenodd');
  const r={canvas:c,width:d.worldWidth,height:d.worldWidth*d.size[1]/d.size[0]};receivers.set(key,r);while(receivers.size>2)receivers.delete(receivers.keys().next().value);return r;
 }
 function ellipse(g,x,y,rx,ry,power){g.save();g.translate(x,y);g.scale(rx,ry);const p=g.createRadialGradient(0,0,0,0,0,1);p.addColorStop(0,`rgba(255,255,255,${power})`);p.addColorStop(.35,`rgba(255,255,255,${power*.72})`);p.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=p;g.fillRect(-1,-1,2,2);g.restore();}
 function resize(w,h){if(source?.width===w&&source.height===h)return;source=Object.assign(document.createElement('canvas'),{width:w,height:h});light=Object.assign(document.createElement('canvas'),{width:w,height:h});stats.bufferBytes=w*h*8;}
 function composite(g,key,ctx){if(!enabled||!outdoors.has(key)||document.hidden)return;const start=performance.now(),{width:w,height:h}=g.canvas;resize(w,h);const copy=source.getContext('2d'),l=light.getContext('2d');copy.setTransform(1,0,0,1,0,0);copy.clearRect(0,0,w,h);copy.drawImage(g.canvas,0,0);
  // Only the world canvas is graded: menus, minimap, quest markers and click hit areas are separate.
  g.save();g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='multiply';g.fillStyle='rgb('+current.rgb.map(v=>Math.round(v*255)).join(',')+')';g.fillRect(0,0,w,h);
  const v=ctx.view,d=v.d||1,worldScale=v.s*d,tx=v.x*d,ty=v.y*d;
  // A broad, continuous east/west sky contribution; no screen-space flare or fake sun painted onto roofs.
  if(current.warm>.001){const sunRight=current.lightX>0,edge=sunRight?w:0,grad=g.createLinearGradient(edge,0,sunRight?0:w,h*.75);grad.addColorStop(0,`rgba(255,168,99,${current.warm*.09})`);grad.addColorStop(.65,'rgba(250,141,89,0.015)');grad.addColorStop(1,'rgba(250,141,89,0)');g.globalCompositeOperation='screen';g.fillStyle=grad;g.fillRect(0,0,w,h);}
  const strength=.05+current.night*.90+(1-current.sun)*.05;
  l.setTransform(1,0,0,1,0,0);l.globalCompositeOperation='source-over';l.clearRect(0,0,w,h);l.setTransform(worldScale,0,0,worldScale,tx,ty);
  const fixtures=key==='village'?window.VillagePresentation?.fires||[]:key==='entrance'?entranceFixtures:[];
  // Restore real scene colours inside light pools, including characters already depth-sorted there.
  for(const f of fixtures){const [x,y,rx,ry]=f.ground,flicker=ctx.motion===false?1:1+.035*Math.sin((ctx.clock||0)*5.7+f.seed);ellipse(l,x*.56,y*.56,rx*.56*2.4,ry*.56*2.8,strength*.82*flicker);}
  const floor=receiver(key);if(floor){l.globalCompositeOperation='destination-in';l.drawImage(floor.canvas,0,0,floor.width,floor.height);l.globalCompositeOperation='source-over';}
  for(const f of fixtures){l.save();l.scale(.56,.56);l.save();l.clip(new Path2D(f.receiver));const flicker=ctx.motion===false?1:1+.025*Math.sin((ctx.clock||0)*5.7+f.seed);ellipse(l,...f.light,clamp(strength*.93*flicker));l.restore();l.fillStyle=`rgba(255,255,255,${clamp(strength+.15)})`;l.fill(new Path2D(f.clip));l.restore();}
  l.setTransform(1,0,0,1,0,0);l.globalCompositeOperation='source-in';l.drawImage(source,0,0);l.globalCompositeOperation='source-atop';l.fillStyle='rgba(255,157,56,.15)';l.fillRect(0,0,w,h);l.globalCompositeOperation='source-over';
  g.globalCompositeOperation='source-over';g.drawImage(light,0,0);g.restore();
  const elapsed=performance.now()-start;stats.frames++;stats.totalMs+=elapsed;stats.maxMs=Math.max(stats.maxMs,elapsed);
 }
 document.addEventListener('visibilitychange',()=>{last=null;cadenceLast=null;intervals.length=0;});
 return {beginFrame,composite,state,sample,setHour,setPlaying(v){playing=!!v;last=null;},setEnabled(v){enabled=!!v;last=null;},contactOpacity:()=>enabled&&outdoors.has(area)?current.contactOpacity:.4,resetStats(){stats.frames=stats.totalMs=stats.maxMs=0;cadenceLast=null;intervals.length=0;}};
})();
