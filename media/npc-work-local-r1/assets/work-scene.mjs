// Deterministic review-only particles. Endpoints belong to the cycle/manifest,
// never to guessed anatomy; no sound or permanent game state is touched.
const clamp=x=>Math.max(0,Math.min(1,x)),noise=(id,seed)=>{const n=Math.sin(id*127.1+seed*311.7)*43758.5453;return n-Math.floor(n);};
export function effectPoint(value,cycle,anchors={}){if(anchors[value])return anchors[value];if(value==='tool-tip')return cycle.tool.tip;if(value==='tool-origin')return cycle.tool.position;if(value==='contactTarget')return cycle.tool.contactTarget;if(value==='hand-R'||value==='hand-L')return cycle.hands[value.slice(-1)].palm;return Array.isArray(value)?{x:value[0],y:value[1]}:typeof value==='object'?value:null;}
export function drawWorkEffects(ctx,cycle,config,toScreen,zoom,anchors={}){for(const fx of config||[]){
 const start=fx.start??0,end=fx.end??1,q=cycle.phase,scheduled=fx.start!==undefined,active=fx.type==='rope'||(scheduled?q>=start&&q<end:(fx.type==='sparks'?cycle.tool.contact:cycle.tool.active)),tail=fx.tail??.08,fade=active?1:scheduled&&q>=end&&q<end+tail?1-(q-end)/tail:0;
 if(fade<=0)continue;const from=effectPoint(fx.from||'tool-tip',cycle,anchors),target=effectPoint(fx.target||'contactTarget',cycle,anchors);if(!from||!target)continue;const a=toScreen(from),b=toScreen(target);ctx.save();ctx.globalAlpha=fade;
 if(fx.type==='rope'){const end=effectPoint(fx.endPoint,cycle,anchors);ctx.lineCap='round';ctx.strokeStyle='#675039';ctx.lineWidth=zoom*.58;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);if(end){const e=toScreen(end);ctx.lineTo(e.x,e.y);}ctx.stroke();ctx.strokeStyle='#ba9a68';ctx.lineWidth=zoom*.14;ctx.setLineDash([zoom*.5,zoom*.7]);ctx.lineDashOffset=-(cycle.tool.haul?.totalLift||0)*zoom;ctx.stroke();ctx.restore();continue;}
 if(fx.type==='water-stream'){
  const mx=(a.x+b.x)*.5,my=a.y+(b.y-a.y)*.18;ctx.lineCap='round';ctx.strokeStyle=fx.color||'rgba(120,180,194,.65)';ctx.lineWidth=Math.max(1,zoom*.45);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(mx,my,b.x,b.y);ctx.stroke();
  for(let i=0;i<22;i++){const t=(cycle.time*1.9+i/22)%1,x=(1-t)**2*a.x+2*(1-t)*t*mx+t*t*b.x+(noise(i,3)-.5)*t*zoom*.7,y=(1-t)**2*a.y+2*(1-t)*t*my+t*t*b.y;ctx.fillStyle='rgba(211,239,239,.84)';ctx.beginPath();ctx.ellipse(x,y,Math.max(.8,zoom*.11),Math.max(1.4,zoom*.32),Math.atan2(b.y-a.y,b.x-a.x)-Math.PI/2,0,Math.PI*2);ctx.fill();}
  for(let i=0;i<5;i++){const u=(cycle.time*2.3+i/5)%1;ctx.fillStyle='rgba(139,191,204,'+(.7*(1-u))+')';ctx.beginPath();ctx.ellipse(b.x+(noise(i,9)-.5)*u*zoom*5,b.y-4*u*(1-u)*zoom*1.3,zoom*.16,zoom*.11,0,0,Math.PI*2);ctx.fill();}
 }else if(fx.type==='seeds'||fx.type==='grain'){
  const count=fx.type==='seeds'?18:24;for(let i=0;i<count;i++){const t=(cycle.time*(fx.type==='seeds'?1.2:2)+i/count)%1,x=a.x+(b.x-a.x)*t+(noise(i,11)-.5)*zoom*(fx.spread??9)*t,y=a.y+(b.y-a.y)*t*t-(fx.type==='seeds'?zoom*7*Math.sin(Math.PI*t):0);ctx.fillStyle=fx.color||'#b99354';ctx.beginPath();ctx.ellipse(x,y,Math.max(1,zoom*.32),Math.max(.6,zoom*.14),noise(i,7)*Math.PI+cycle.time*.7,0,Math.PI*2);ctx.fill();}
 }else if(fx.type==='sparks'){
  const age=scheduled?clamp((q-start)/Math.max(.001,end-start)):.25;for(let i=0;i<18;i++){const ang=-Math.PI+noise(i,2)*Math.PI,r=(3+noise(i,5)*9)*age*zoom,x=a.x+Math.cos(ang)*r,y=a.y+Math.sin(ang)*r+age*age*zoom*4;ctx.strokeStyle=i%3?'#d68c3c':'#f1c66c';ctx.lineWidth=Math.max(.8,zoom*.18);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(ang)*zoom*.9,y+Math.sin(ang)*zoom*.9);ctx.stroke();}
 }else if(fx.type==='ripple'){for(let i=0;i<3;i++){const u=(cycle.time*.8+i/3)%1;ctx.strokeStyle='rgba(113,159,169,'+(.5*(1-u))+')';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(b.x,b.y,(2+u*8)*zoom,(.6+u*2)*zoom,0,0,Math.PI*2);ctx.stroke();}}
 ctx.restore();
}}
