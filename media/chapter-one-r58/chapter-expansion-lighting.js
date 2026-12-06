/* Preview-only registered light: no full-screen colour grade, character repaint or new shadow silhouette. */
(()=>{'use strict';
 const cache=new Map(),stats={frames:0,totalMs:0,maxMs:0,rebuildMs:0},reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const lamps={
  entrance:[[143,181,30],[1350,109,24]],
  mine:[[55,53,26],[117,52,26],[420,115,30],[809,85,27],[949,84,27],[1064,116,28],[1143,185,27],[1272,164,27],[1425,312,25],[364,463,38],[198,393,31],[349,848,35],[157,878,30],[1312,691,30],[1447,696,30]],
  depths:[[92,250,32],[376,196,30],[394,403,32],[754,216,30],[977,160,30],[1020,405,32],[1178,345,30],[1023,706,32],[225,799,30],[62,878,30]],
  annex:[[419,275,30],[832,362,30],[1177,331,30],[1103,107,27],[1452,119,27],[1303,139,26],[451,81,28],[223,805,32],[866,786,32]],
  sanctum:[[621,86,34],[996,85,34],[1114,139,28],[1360,300,34],[1516,336,30],[1400,629,30],[1297,796,28],[1018,872,30],[798,900,30],[577,870,30],[81,578,30]],
  oilHome:[[1457,253,28],[978,603,24],[1116,687,22],[698,666,22],[242,681,46]]
 };
 const waters={mine:['west-pool','east-pool','hoist-water','right-basin'],depths:['spring-black-water','north-recess-water','northeast-water'],forest:['stream-bed'],cliff:['spring-water']};
 const extraWater={entrance:['M447 886 L506 870 557 866 565 881 511 899 453 900Z'],coast:['M358 0 L1536 0 1536 92 1490 111 1465 140 1443 190 1429 244 1392 286 1340 311 1280 323 1200 322 1136 306 1118 284 1148 264 1198 253 1255 237 1273 216 1264 193 1220 193 1152 205 1116 219 1094 194 1056 172 1016 150 971 134 899 136 847 123 800 116 750 133 699 155 673 153 655 128 624 119 590 130 551 134 509 112 460 107 419 92 385 86 370 63Z']};
 const waterExclusions={coast:['M1183 247 Q1214 240 1246 259 L1273 264 1269 289 Q1211 296 1183 263Z','M694 36 L713 26 739 29 764 44 754 53 718 52Z','M1330 82 L1371 68 1413 72 1459 98 1442 119 1399 121 1357 110 1314 104Z']};
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const canvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
 function path(s){return new Path2D(s);}
 function polygon(points){const p=new Path2D();points.forEach(([x,y],i)=>i?p.lineTo(x,y):p.moveTo(x,y));p.closePath();return p;}
 function flight(f){const a=f.lines[0],b=f.lines.at(-1);return polygon([[a[0],a[1]],[a[2],a[3]],[b[2],b[3]],[b[0],b[1]]]);}
 function registerMask(c,d,kind,key){const g=c.getContext('2d');g.scale(c.width/d.size[0],c.height/d.size[1]);g.fillStyle='#fff';
  if(kind==='receiver'){
   for(const f of d.floors||[])for(const s of f.paths)g.fill(path(s));
   for(const f of d.stairs||[])g.fill(flight(f));
   g.globalCompositeOperation='destination-out';for(const [,s]of d.blocks||[])g.fill(path(s));
   g.globalCompositeOperation='source-over';for(const f of d.bridges||[])g.fill(flight(f));
  }else{
   for(const [id,s]of d.blocks||[])if((waters[key]||[]).includes(id))g.fill(path(s));
   for(const s of extraWater[key]||[]){g.save();g.scale(2,2);g.fill(path(s));g.restore();}
   if(key==='court'&&d.restoredWaterPolygon)g.fill(polygon(d.restoredWaterPolygon));
   g.globalCompositeOperation='destination-out';for(const f of [...d.stairs||[],...d.bridges||[]])g.fill(flight(f));
   for(const s of waterExclusions[key]||[]){g.save();g.scale(2,2);g.fill(path(s));g.restore();}
   // Water light cannot leak through the foreground rails, rocks or props baked into the ground.
   // Fountain/trough sprites contain the open bowl too; their interior water mask already excludes the stone rim.
   if(key!=='court'&&key!=='entrance')for(const dep of d.depth||[])if(!dep.leaves)g.fill(path(dep.path),'evenodd');
  }
 }
 function makeLeaves(d,im){const list=[];
  // Modulate the EXISTING dark ground marks close to each tree; do not cast a second invented tree shadow.
  for(const dep of d.depth||[]){if(!dep.leaves)continue;const [x0,y0,x1]=dep.box,cx=(x0+x1)/2,foot=dep.base;
   const rect=[x0-18,foot-20,x1-x0+76,Math.max(110,(x1-x0)*.32)],[x,y,w,h]=rect,c=canvas(Math.ceil(w/3),Math.ceil(h/3)),g=c.getContext('2d',{willReadFrequently:true});
   g.drawImage(im,x,y,w,h,0,0,c.width,c.height);const data=g.getImageData(0,0,c.width,c.height);
   for(let i=0;i<data.data.length;i+=4){const px=(i/4)%c.width,py=Math.floor(i/4/c.width),R=data.data[i],G=data.data[i+1],B=data.data[i+2],lum=R*.22+G*.64+B*.14;
    const edge=Math.min(clamp(px/12,0,1),clamp((c.width-px)/12,0,1),clamp(py/8,0,1),clamp((c.height-py)/8,0,1));
    data.data[i]=18;data.data[i+1]=24;data.data[i+2]=24;data.data[i+3]=Math.round(clamp((125-lum)/80,0,1)*edge*120);
   }g.putImageData(data,0,0);list.push({id:dep.id,rect,c});
  }return list;
 }
 function prepare(key,im){let r=cache.get(key);if(r){cache.delete(key);cache.set(key,r);return r;}const begun=performance.now(),d=ChapterExpansion.data(key);if(!d||!im)return null;
  const width=innerWidth<700?512:768,height=Math.round(width*d.size[1]/d.size[0]),receiver=canvas(width,height),water=canvas(width,height);
  registerMask(receiver,d,'receiver',key);registerMask(water,d,'water',key);
  const waterCount=(waters[key]||[]).length+(extraWater[key]||[]).length+(key==='court'&&d.restoredWaterPolygon?1:0);
  r={key,d,receiver,water,layer:canvas(width,height),waterLayer:canvas(width,height),lamps:(lamps[key]||[]).map(p=>p.map(n=>n*2)),leaves:makeLeaves(d,im),waterCount,phase:0,tick:-1,draws:0};
  cache.set(key,r);while(cache.size>2)cache.delete(cache.keys().next().value);stats.rebuildMs+=performance.now()-begun;return r;
 }
 function illumination(r){const g=r.layer.getContext('2d'),d=r.d,phase=r.phase;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,r.layer.width,r.layer.height);g.save();g.scale(r.layer.width/d.size[0],r.layer.height/d.size[1]);
  for(let i=0;i<r.lamps.length;i++){const [x,y,radius]=r.lamps[i],amount=.035+.012*Math.sin(phase*4.9+i*2.7)+.007*Math.sin(phase*8.1+i*.8);
   const pool=g.createRadialGradient(x,y+radius*.45,0,x,y+radius*.45,radius*1.9);pool.addColorStop(0,`rgba(255,179,73,${amount})`);pool.addColorStop(.4,`rgba(244,144,45,${amount*.55})`);pool.addColorStop(1,'rgba(244,144,45,0)');g.fillStyle=pool;g.fillRect(x-radius*2,y-radius*1.6,radius*4,radius*4);
  }
  for(let i=0;i<r.leaves.length;i++){const item=r.leaves[i];g.globalAlpha=.09+.06*Math.sin(phase*.73+i*1.7)+.025*Math.sin(phase*1.81+i);g.drawImage(item.c,...item.rect);}
  g.restore();g.globalAlpha=1;g.globalCompositeOperation='destination-in';g.drawImage(r.receiver,0,0);g.globalCompositeOperation='source-over';
 }
 function reflections(r){const g=r.waterLayer.getContext('2d'),d=r.d,phase=r.phase;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,r.waterLayer.width,r.waterLayer.height);g.save();g.scale(r.waterLayer.width/d.size[0],r.waterLayer.height/d.size[1]);
  g.lineCap='round';g.lineWidth=1.5;for(let i=0;i<95;i++){const y=(i*173.37+phase*9)%d.size[1],x=(i*379.73)%d.size[0],length=14+Math.sin(i*7.4)*9,alpha=.025+.025*(.5+.5*Math.sin(phase*.9+i));g.strokeStyle=`rgba(197,230,216,${alpha})`;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+length*.45,y-2-Math.sin(phase*1.3+i)*2,x+length,y-1);g.stroke();}
  g.restore();g.globalCompositeOperation='destination-in';g.drawImage(r.water,0,0);g.globalCompositeOperation='source-over';
 }
 function draw(g,key,ctx={}){if(!ChapterExpansion.has(key)||!ctx.image||document.hidden)return;const begin=performance.now(),r=prepare(key,ctx.image);if(!r)return;
  const moving=ctx.motion!==false&&!reduced.matches&&!ctx.blocked;if(moving)r.phase+=Math.min(.05,ctx.dt||0);
  // Update only the light buffers at 30 Hz; the original character/navigation update cadence is untouched.
  const tick=Math.floor(r.phase*30);if(tick!==r.tick){r.tick=tick;illumination(r);reflections(r);}
  const s=r.d.worldWidth/r.d.size[0],width=r.d.worldWidth,height=r.d.size[1]*s;g.save();g.drawImage(r.layer,0,0,width,height);
  const waterOn=key!=='court'||!!ctx.state?.flags?.restored;if(waterOn&&r.waterCount)g.drawImage(r.waterLayer,0,0,width,height);g.restore();
  const elapsed=performance.now()-begin;stats.frames++;stats.totalMs+=elapsed;stats.maxMs=Math.max(stats.maxMs,elapsed);r.draws++;r.waterOn=waterOn;
 }
 function audit(){return{...stats,averageMs:stats.frames?stats.totalMs/stats.frames:0,cacheCount:cache.size,estimatedBufferBytes:[...cache.values()].reduce((n,r)=>n+(r.layer.width*r.layer.height*4*4)+r.leaves.reduce((s,l)=>s+l.c.width*l.c.height*4,0),0),areas:[...cache.values()].map(r=>({area:r.key,lamps:r.lamps.length,leafShadowMasks:r.leaves.length,waterMasks:r.waterCount,waterActive:r.waterOn,draws:r.draws,phase:r.phase})),characterRelight:false,contactShadow:'original surface.shadow remains unchanged'};}
 window.ChapterExpansionLighting={draw,audit,resetStats(){stats.frames=stats.totalMs=stats.maxMs=stats.rebuildMs=0;},prepare};
})();
