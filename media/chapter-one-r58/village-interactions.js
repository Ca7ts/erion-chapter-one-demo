/* New map interactions, isolated from inventory and story flags. No character rig edits. */
window.LargeVillageInteractions=(()=>{
 'use strict';
 const key='erion-large-village-work-v1',scale=LargeVillageSurvey.worldWidth/1536,$=id=>document.getElementById(id);
 let data={version:1,herbs:[false,false,false],measure:null,brace:[false,false,false],gate:false},api=null,gateAmount=0,clock=0,scene=null,gateInitialized=false,openedAttempted=false,routeBuilt=false;
 try{const old=JSON.parse(localStorage.getItem(key)||'null');if(old?.version===1)data={...data,...old};}catch{}
 gateAmount=data.gate?1:0;
 const openGround=new window.ErionPublishedImage();let imageReady=false;
 const save=()=>localStorage.setItem(key,JSON.stringify(data));
 const points=ps=>ps.map(p=>p.map(n=>n*scale));
 const definitions=[
 {id:'well-measure',name:'井口測深',polygon:[[727,467],[749,454],[772,450],[796,462],[804,473],[801,513],[779,526],[745,520],[726,509]],approach:[779,550],body:'放下測繩，記下繩上刻度。測量不會改變井水或提前完成地脈主線。'},
 {id:'brace-fitting',name:'配料台',polygon:[[1137,850],[1192,830],[1252,849],[1256,878],[1205,903],[1144,882]],approach:[1274,922],body:'查看利昂的運料委託：交付修繕材料、打通前往礦口的側門，完成後領取遠行補給。'},
 {id:'supply-gate',name:'運礦側門',polygon:[[680,876],[795,876],[795,954],[679,951]],approach:[736,842],body:'運料門的門軸與橫撐損壞。修復後可從工坊一側直接前往塌方礦口，並領取工坊補給。'}
 ];
 function sites(){VillageWorkshop.bind(data);return definitions.filter(o=>o.id!=='supply-gate'||!VillageWorkshop.isOpen()).map(o=>({name:o.name,node:o.id,kind:'object',event:true,expansion:o.id,body:o.body,position:{x:o.approach[0]*scale,y:o.approach[1]*scale},hits:[{polygon:points(o.polygon),approach:o.approach.map(n=>n*scale),label:[o.polygon[0][0]*scale,(o.polygon[0][1]-8)*scale],name:o.name},...(o.id==='brace-fitting'&&window.VillagePresentation?.hitPolygon(o.id)?[{fixtureSign:true,polygon:VillagePresentation.hitPolygon(o.id).map(p=>p.map(n=>n*scale/2)),approach:o.approach.map(n=>n*scale),label:[1192*scale,850*scale],name:o.name}]:[])]})).concat(VillageWorkshop.isOpen()&&gateAmount>=.94?[VillageWorkshop.route()]:[]);}
 function blockers(){return gateAmount>=.94?[]:[[736*scale,949*scale,64*scale,10*scale]];}
 function paragraph(text){const p=document.createElement('p');p.textContent=text;return p;}
 function button(text,fn){const b=document.createElement('button');b.textContent=text;b.onclick=fn;return b;}
 function finish(text){save();api?.toast(text);}
 function workCanvas(){const c=document.createElement('canvas');c.width=640;c.height=330;c.style.cssText='display:block;width:min(100%,81vh);height:auto;margin-inline:auto;touch-action:none;border:1px solid #8f7447;background:#151c1c';c.setAttribute('aria-label','可用滑鼠或手指拖曳的工作區');$('info-body').append(c);return c;}
 function head(g,title){g.fillStyle='#172120';g.fillRect(0,0,640,330);g.strokeStyle='#8f7447';g.lineWidth=1;g.strokeRect(8,8,624,314);g.font='19px serif';g.fillStyle='#e6ce97';g.fillText(title,24,34);}
 function text(g,s,x,y,color='#dccda7',size=16){g.font=size+'px serif';g.fillStyle=color;g.fillText(s,x,y);}
 function leaf(g,x,y,type,n=0){g.save();g.translate(x,y);g.rotate(n*.37);g.strokeStyle='#b2a073';g.lineWidth=2;g.beginPath();g.moveTo(0,24);g.lineTo(0,-24);g.stroke();for(let i=0;i<6;i++){g.save();g.translate(i%2?7:-7,-19+i*7);g.rotate(i%2?.65:-.65);g.fillStyle=type===2?'#675445':type===1?'#466852':'#92a55f';g.beginPath();g.ellipse(0,0,5,11,0,0,Math.PI*2);g.fill();g.restore();}if(type===1){g.fillStyle='#8ac4cf';g.beginPath();g.ellipse(15,20,3,5,0,0,7);g.fill();}if(type===2){g.fillStyle='#c3bd98';for(let i=0;i<4;i++){g.beginPath();g.arc(-6+i*3,-10+i*7,2.5,0,7);g.fill();}}g.restore();}
 function pointerCanvas(c,handlers){const pos=e=>{const r=c.getBoundingClientRect();return{x:(e.clientX-r.left)*640/r.width,y:(e.clientY-r.top)*330/r.height};};c.onpointerdown=e=>{e.preventDefault();c.setPointerCapture(e.pointerId);handlers.down(pos(e));};c.onpointermove=e=>handlers.move?.(pos(e));c.onpointerup=e=>{handlers.up?.(pos(e));if(c.hasPointerCapture(e.pointerId))c.releasePointerCapture(e.pointerId);};c.onpointercancel=()=>handlers.cancel?.();}
 function well(){const c=workCanvas(),g=c.getContext('2d');let depth=data.measure??0,drag=false,steady=0,done=data.measure!==null,status=paragraph('把繩結往下拉；感覺到底後在刻度處停住一秒。');$('info-body').append(status);
  function draw(){head(g,'測繩刻度 · 井水尚未恢復');g.fillStyle='#090f12';g.beginPath();g.ellipse(267,158,139,107,0,0,7);g.fill();g.strokeStyle='#7b7564';g.lineWidth=12;g.stroke();g.strokeStyle='#c3ac77';g.lineWidth=4;g.beginPath();g.moveTo(269,53);g.lineTo(269,75+depth*1.6);g.stroke();for(let i=0;i<6;i++){g.lineWidth=2;g.beginPath();g.moveTo(425,78+i*34);g.lineTo(447,78+i*34);g.stroke();text(g,String(i),457,85+i*34);}g.fillStyle='#b69961';g.beginPath();g.arc(269,75+depth*1.6,12,0,7);g.fill();text(g,done?'井深已記錄':depth>=87?'繩底已抵住，保持位置':'拖曳繩結，慢慢向下放',150,298);}
  let timer=null;const clear=()=>{if(timer)clearTimeout(timer);timer=null;};pointerCanvas(c,{down(p){drag=!done&&Math.hypot(p.x-269,p.y-(75+depth*1.6))<45;},move(p){if(!drag)return;depth=Math.max(0,Math.min(88,(p.y-75)/1.6));if(depth>=87&&!timer)timer=setTimeout(()=>{if(!drag)return;done=true;data.measure=88;save();status.textContent='測繩末端抵住了井底。刻度已記下；日後水位改變時，可以回來比較。';finish('井深已記錄；主線的復水條件維持原樣。');timer=null;draw();},1000);if(depth<87)clear();draw();},up(){drag=false;clear();},cancel(){drag=false;clear();}});$('info').addEventListener('close',clear,{once:true});draw();
 }
 function interact(s,z,context){if(!s.expansion)return false;api=context;api.stop();const item=definitions.find(o=>o.id===s.expansion);if(!item)return false;const dialog=$('info');dialog.removeAttribute('data-dialogue-ui');$('info-category').textContent='村內工作';$('info-title').textContent=item.name;$('info-body').replaceChildren(paragraph(item.body));$('info-actions').replaceChildren(button('繼續探索',()=>$('info').close()));$('info').dataset.side='right';if(item.id==='well-measure')well();if(item.id==='brace-fitting')VillageWorkshop.atTable(api);if(item.id==='supply-gate')VillageWorkshop.atGate(api);if(dialog.open)dialog.close();dialog.showModal();return true;}
 function startImages(){if(imageReady)return;imageReady=true;openGround.src='/large-map-assets/maps/village-large/gate-open-native-v2.png';}
 function drawGround(g,context){scene=context;clock=context.clock;startImages();window.VillagePresentation?.ground(g,context);const atlas=LargeVillageMap.image;if(!atlas||!openGround.complete||!openGround.naturalWidth)return;g.save();g.scale(scale,scale);
  // The empty gateway was painted by imagegen; runtime only composites state layers.
  g.save();g.beginPath();g.moveTo(679,872);g.lineTo(796,872);g.lineTo(795,955);g.lineTo(680,953);g.closePath();g.clip();g.drawImage(openGround,558,768,384,256);g.restore();g.restore();
 }
 function appendActors(cast,g){window.VillagePresentation?.actors(cast,g,scene);const atlas=LargeVillageMap.image;if(!atlas)return;cast.push({y:953*scale,draw(){g.save();g.scale(scale,scale);const a=gateAmount*Math.PI*.47,cos=Math.cos(a),lift=Math.sin(a)*36;g.save();g.translate(680,0);g.transform(cos,-lift/58,0,1,0,0);g.drawImage(atlas,1360,1744,116,166,0,872,58,83);g.restore();g.save();g.translate(796,0);g.transform(cos,lift/58,0,1,0,0);g.drawImage(atlas,1476,1744,116,166,-58,872,58,83);g.restore();g.restore();}});
  if(data.measure!==null)cast.push({y:529*scale,draw(){g.save();g.scale(scale,scale);g.fillStyle='#be9d5e';g.fillRect(790,507,5,15);g.strokeStyle='#645232';g.lineWidth=1;for(let y=510;y<521;y+=3){g.beginPath();g.moveTo(790,y);g.lineTo(793,y);g.stroke();}g.restore();}});
 }
 function update(dt,ctx){scene=ctx;window.VillagePresentation?.update(dt,ctx);const j=VillageWorkshop.bind(data);if(!j||ctx.blocked)return;if(!gateInitialized){gateInitialized=true;gateAmount=VillageWorkshop.isOpen()?1:0;}const wasOpen=gateAmount>=.94,target=VillageWorkshop.shouldOpen()?1:0;gateAmount+=Math.sign(target-gateAmount)*Math.min(Math.abs(target-gateAmount),dt*.7);if(gateAmount>=.999&&!openedAttempted&&j.stage==='opening'){openedAttempted=true;VillageWorkshop.opened();}const ready=VillageWorkshop.isOpen()&&gateAmount>=.94;if(wasOpen!==(gateAmount>=.94)||ready!==routeBuilt){routeBuilt=ready;window.ChapterRuntime?.game?.hooks.rebuild();}}
 return {sites,blockers,interact,drawGround,appendActors,update,diagnostics:()=>({data:JSON.parse(JSON.stringify(data)),gateAmount,workshop:VillageWorkshop.diagnostics(),definitions:definitions.map(o=>({id:o.id,approach:o.approach.map(n=>n*scale)}))})};
})();





