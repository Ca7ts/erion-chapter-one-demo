/* Local review only. Original scene pixels, original FieldEcology fire, and
 * world-space fixtures. This module does not read or write inventory/saves. */
window.VillagePresentation=(()=>{
 'use strict';
 // Attachment pairs are surveyed on the original 3072 × 2048 scene:
 // herb pergola fascia, forge eave beam, and the bench front apron.
 // The same outline drives paint and picking; these signs add no foot collider.
 const S=.56,signs=[
  {id:'mill',text:'油坊',mount:[[425,174],[595,130]],w:220,h:58,base:606,hang:12,paint:['#594329','#30291c'],trim:'#e0bb77',ink:'#fff2cb',motif:'leaf'},
  {id:'herbs',text:'藥草鋪',mount:[[2310,105],[2510,147]],w:262,h:64,base:456,hang:17,paint:['#294b3b','#132c25'],trim:'#e0bb77',ink:'#fff2cb',motif:'leaf'},
  {id:'forge',text:'鐵匠鋪',mount:[[2566,1176],[2766,1212]],w:264,h:64,base:1566,hang:17,paint:['#3c3e40','#1d2429'],trim:'#e3b16c',ink:'#ffedbd',motif:'hammer'},
  {id:'brace-fitting',text:'配料台',mount:[[2314,1731],[2452,1701]],w:180,h:48,base:1814,hang:5,paint:['#51402e','#2e241a'],trim:'#e3c187',ink:'#fff2ce',motif:'joinery'}
 ].map(s=>({...s,x:(s.mount[0][0]+s.mount[1][0])/2,y:(s.mount[0][1]+s.mount[1][1])/2+s.hang+s.h/2,slope:(s.mount[1][1]-s.mount[0][1])/(s.mount[1][0]-s.mount[0][0])}));
 const fires=[
  {id:'forge-fire',x:2761,y:1366,size:20,base:1486,seed:13,
   clip:'M2718 1371 L2717 1336 Q2718 1298 2757 1294 Q2798 1297 2802 1331 L2804 1375Z',
   receiver:'M2693 1282 L2749 1250 2828 1288 2845 1407 2808 1485 2680 1466Z',light:[2762,1376,99,83],ground:[2755,1491,94,26]},
  {id:'warehouse-lamp',x:1092,y:730,size:8.5,base:1006,seed:27,
   clip:'M1075 733 L1077 707 Q1090 693 1106 711 L1108 735Z',
   receiver:'M1018 696 L1093 660 1157 708 1140 879 1020 880Z',light:[1092,737,66,83],ground:[1089,887,58,20]},
  {id:'oilhouse-lamp',x:535,y:284,size:8,base:580,seed:35,
   clip:'M517 288 L518 260 Q530 249 548 263 L551 290Z',
   receiver:'M475 210 L567 196 588 305 562 428 478 410Z',light:[535,289,61,75],ground:[535,482,53,18]}
 ];
 let time=0,rendered=0,atlas=null,wood=null;const plaques=new Map();
 const gradient=(g,x,y,rx,ry,power)=>{g.save();g.translate(x,y);g.scale(rx,ry);const a=g.createRadialGradient(0,0,0,0,0,1);a.addColorStop(0,'rgba(255,166,67,'+power+')');a.addColorStop(.4,'rgba(243,119,28,'+power*.44+')');a.addColorStop(1,'rgba(230,88,15,0)');g.fillStyle=a;g.fillRect(-1,-1,2,2);g.restore();};
 function outline(s,inset=0){const a=s.w/2-inset,b=s.h/2-inset,c=Math.max(3,s.h*.14-inset*.25);return[[-a+c,-b],[a-c,-b],[a,-b+c],[a,b-c],[a-c,b],[-a+c,b],[-a,b-c],[-a,-b+c]];}
 function contour(g,points){g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();}
 function hitPolygon(id){const s=signs.find(s=>s.id===id);return s?outline(s).map(([x,y])=>[s.x+x,s.y+y+s.slope*x]):null;}
 function motif(g,s,x){g.save();g.translate(x,0);const k=s.h/64;g.scale(k,k);g.strokeStyle=s.trim;g.fillStyle=s.trim;g.lineWidth=1.4;g.lineCap='round';
  if(s.motif==='leaf'){g.beginPath();g.moveTo(-4,12);g.quadraticCurveTo(6,0,4,-12);g.stroke();for(const [y,side] of [[-7,1],[0,-1],[7,1]]){g.beginPath();g.ellipse(3+side*4,y,2.5,5,side*.8,0,Math.PI*2);g.fill();}}
  else if(s.motif==='hammer'){g.rotate(-.45);g.fillRect(-1.8,-4,3.6,18);g.fillRect(-9,-11,18,8);g.strokeStyle='#fff0bd';g.lineWidth=.6;g.beginPath();g.moveTo(-8,-10);g.lineTo(8,-10);g.stroke();}
  else{g.strokeRect(-9,-7,18,14);g.beginPath();g.moveTo(-5,0);g.lineTo(0,0);g.lineTo(0,-4);g.lineTo(5,-4);g.lineTo(5,4);g.lineTo(0,4);g.lineTo(0,0);g.stroke();}
  g.restore();}
 function bakePlaque(s){const pad=12,c=document.createElement('canvas');c.width=(s.w+pad*2)*2;c.height=(s.h+pad*2)*2;const g=c.getContext('2d');g.scale(2,2);g.translate(s.w/2+pad,s.h/2+pad);const {w,h}=s;
  contour(g,outline(s));g.shadowColor='#160e09a8';g.shadowBlur=4;g.shadowOffsetY=3;g.fillStyle='#34251a';g.fill();g.shadowColor='transparent';
  g.save();g.clip();g.drawImage(wood,-w/2,-h/2,w,h);const paint=g.createLinearGradient(0,-h/2,0,h/2);paint.addColorStop(0,s.paint[0]);paint.addColorStop(1,s.paint[1]);g.globalAlpha=.93;g.fillStyle=paint;g.fillRect(-w/2,-h/2,w,h);g.globalAlpha=1;
  // Quiet carved grain and seams keep the plaque a painted wooden fixture.
  g.lineWidth=.6;for(let i=0;i<9;i++){const y=-h/2+8+i*(h-16)/8;g.strokeStyle=i%2?'#edc68a0b':'#0f100d1f';g.beginPath();g.moveTo(-w/2+6,y);g.bezierCurveTo(-w*.23,y-1,w*.22,y+1,w/2-6,y);g.stroke();}g.restore();
  contour(g,outline(s,1.5));g.lineWidth=3;g.strokeStyle=s.trim;g.stroke();contour(g,outline(s,5));g.lineWidth=1;g.strokeStyle='#f5d89b90';g.stroke();contour(g,outline(s,7));g.strokeStyle='#0e1717bd';g.stroke();
  for(const x of [-w/2+12,w/2-12])for(const y of [-h/2+11,h/2-11]){g.fillStyle='#0f1716';g.beginPath();g.arc(x,y,2.1,0,Math.PI*2);g.fill();g.fillStyle=s.trim;g.beginPath();g.arc(x-.5,y-.5,1.25,0,Math.PI*2);g.fill();}
  motif(g,s,-w*.395);motif(g,s,w*.395);
  g.textAlign='center';g.textBaseline='middle';g.font='700 '+(h*.62)+'px "Microsoft JhengHei", "Noto Serif TC", serif';g.lineJoin='round';g.lineWidth=1.8;g.strokeStyle='#0e1717';g.strokeText(s.text,0,1,w*.69);g.fillStyle=s.ink;g.fillText(s.text,0,1,w*.69);
  return{canvas:c,pad};}
 function prepare(){const im=window.LargeVillageMap?.image;if(!im)return false;if(atlas===im)return true;atlas=im;wood=document.createElement('canvas');wood.width=360;wood.height=90;const g=wood.getContext('2d');g.drawImage(atlas,2320,1690,150,19,0,0,360,90);plaques.clear();for(const s of signs)plaques.set(s.id,bakePlaque(s));return true;}
 function board(g,s){g.save();g.translate(s.x,s.y);g.transform(1,s.slope,0,1,0,0);
  for(const [mx] of s.mount){const x=mx-s.x,top=-s.h/2-s.hang;g.strokeStyle='#302a21';g.lineWidth=4;g.beginPath();g.moveTo(x,top);g.lineTo(x,-s.h/2+6);g.stroke();g.strokeStyle='#c7a36b';g.lineWidth=1;g.beginPath();g.moveTo(x-.8,top+1);g.lineTo(x-.8,-s.h/2+3);g.stroke();g.fillStyle='#433629';g.beginPath();g.arc(x,top,3,0,Math.PI*2);g.fill();g.fillStyle='#dec28b';g.beginPath();g.arc(x-.7,top-.8,1.3,0,Math.PI*2);g.fill();}
  const p=plaques.get(s.id);g.drawImage(p.canvas,-s.w/2-p.pad,-s.h/2-p.pad,s.w+2*p.pad,s.h+2*p.pad);g.restore();}
 function ground(g,ctx){if(!prepare())return;g.save();g.scale(S,S);const floor=ctx?.state?.area; // caller already limits this to the village
  for(const f of fires){const [x,y,rx,ry]=f.ground;gradient(g,x,y,rx,ry,.034+.009*Math.sin(time*5.7+f.seed));}
  g.restore();}
 function actors(cast,g,ctx){if(!prepare())return;
  for(const s of signs)cast.push({id:'village-sign-'+s.id,y:s.base*S,draw(){g.save();g.scale(S,S);board(g,s);g.restore();}});
  for(const f of fires)cast.push({id:f.id,y:f.base*S+.1,draw(){g.save();g.scale(S,S);
   // Receiver masks keep warm reflection on the hearth/arch, never the UI or sky.
   g.save();g.clip(new Path2D(f.receiver));gradient(g,...f.light,.12+.028*Math.sin(time*6.1+f.seed));g.restore();
   g.save();g.clip(new Path2D(f.clip));window.FieldEcology?.registeredFlame?.(g,f.x,f.y,f.size,f.seed,time);g.restore();g.restore();rendered++;}});
 }
 function update(dt,ctx){if(ctx?.blocked||document.hidden)return;time+=Math.min(.06,Math.max(0,dt));}
 return{ground,actors,update,signs,fires,hitPolygon,snapshot:()=>({revision:'centered-eave-r5',time,rendered,flameSource:'original FieldEcology.flame',signs:signs.map(s=>({id:s.id,text:s.text,position:[s.x*S,s.y*S],mount:s.mount,slope:s.slope,outline:hitPolygon(s.id),paint:s.paint,ink:s.ink})),receivers:fires.map(f=>({id:f.id,clip:f.clip}))})};
})();
