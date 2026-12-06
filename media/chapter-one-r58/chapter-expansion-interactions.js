/* Isolated environmental work. Existing actor art, UI, game flags and item data are not mutated. */
window.ChapterExpansionInteractions=(()=>{
 'use strict';
 const $=id=>document.getElementById(id),TAU=Math.PI*2,clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
 const storageKey='erion-large-map-work-v1',adapters=new Map(),images=new Map(),failures=[];
 let data={version:1,areas:{}},active=null;
 try{const old=JSON.parse(localStorage.getItem(storageKey)||'null');if(old?.version===1&&old.areas&&typeof old.areas==='object')data=old;}catch(error){failures.push('讀取探索操作紀錄失敗：'+error.message);}
 const make=(id,name,mode,outcome,body,result)=>({id,name,mode,outcome,body,result});
 const definitions={
  entrance:[
   make('entrance-signal','岩壁敲擊暗號','rhythm','light','沿用礦工的報平安暗號：三下，稍停，再兩下。循著回聲辨認岩壁後方的空隙。','敲擊聲在坑口回蕩，岩壁旁的微光照出了空隙。'),
   make('entrance-shoring','料場支架接榫','brace','clear-path','比對支架的榫槽，把三件木楔放進吻合的位置，穩住旁道上的木架。','支架已固定，料場旁道可以通行。')],
  mine:[
   make('mine-light-route','礦燈遮片','align','light','旋轉三片遮片，使燈口的光線沿著通路投向岩壁。','光線沿岩壁照進岔道，前方的路更清楚了。'),
   make('mine-plank-brace','裝卸棧板支撐','brace','clear-path','將木楔嵌入對應接點，固定裝卸旁道的鬆動棧板。','棧板支撐已固定，裝卸旁道開放。')],
  depths:[
   make('depths-echo','側室回聲','rhythm','light','三下，停頓，再兩下。把敲擊聲送入側室，辨認回聲折返的方向。','回聲從側室折返，岩隙深處的微光變得清晰。'),
   make('depths-ledge-clear','高道鬆石','lever','clear-path','從乾燥石道一側使用短撬桿，分三次把鬆石推入旁邊石窪。','鬆石落入旁邊石窪，側室的折返小路已經清出。')],
  annex:[
   make('annex-winch-tension','捲揚纜繩','winch','clear-path','握住捲揚把手，沿同一方向慢慢轉動，讓棘輪逐格固定鬆繩。','棘輪扣住捲軸，垂落的纜繩收緊，井旁通路重新露出。'),
   make('annex-rope-coil','井旁散繩整理','knots','arrange','先從自由端依序解開繩索交叉點，再把鬆開的長繩收回井邊。','繩索已整齊盤在井邊，腳下不再散落繩圈。')],
  forest:[
   make('forest-root-loop','倒木側路','lever','clear-path','沿樹根斷裂的方向分次施力，將乾枯枝根推離倒木旁的小路。','斷枝已移到樹根旁，倒木後方的小路露了出來。'),
   make('forest-herb-sort','背陰草藥晾架','sort','arrange','按葉片狀況把乾葉、濕葉和枯葉分開，讓林間的風穿過晾架。','完整的葉片攤開晾放，濕葉留在瀝水盤，枯葉已另外收好。')],
  cliff:[
   make('cliff-spring-measure','泉窪水位','gauge','waterline','把測繩慢慢放到石窪水面，穩住一秒後記下刻度。','水位刻度留在泉窪旁，下次經過便能比較泉水的深淺。'),
   make('cliff-shelter-clear','歇腳台浮塵','brush','reveal','沿石台表面擦去鬆散浮塵，露出平整石面與舊踏痕。','浮塵已拂去，舊踏痕與平整的歇腳石面重新顯露。')],
  court:[
   make('court-offering-clean','供臺落葉','brush','reveal','清去供臺表面落葉與浮塵，繞過穀穗和陶罐，擦出石面的紋理。','落葉與浮塵已清去，穀穗紋與陶罐的色澤重新顯露。'),
   make('court-channel-sluice','庭側小水閘','sluice','water','先拉開閘槽的兩處卡榫，再沿石槽抬起小水閘。','閘板沿槽升起，庭側的石渠重新暢通。')],
  sanctum:[
   make('sanctum-relief-dust','壁龕舊紋','brush','reveal','順著麥穗與葉脈的刻痕擦去浮塵，仔細清理壁龕的凹槽。','石縫間的積塵散去，麥穗與葉脈的舊刻痕清楚地露出。'),
   make('sanctum-light-relief','壁龕燈片','align','light','旋轉遮片，讓低角度燈光照出舊紋的深淺。','斜光掠過壁龕，刻痕的深淺和交錯方向變得分明。')],
  coast:[
   make('coast-net-knots','漁舍工作網','knots','clear-path','從自由端順序解開交叉結，再把垂網掛回旁邊的鉤架。','垂網已收向鉤架，漁舍旁的石路暢通了。'),
   make('coast-watermark','岸邊潮痕','gauge','waterline','放下測繩，對照乾岸下方的潮痕後記錄位置。','潮痕的刻度已留下，濕岩與乾岸的分界一目了然。')],
  oilHome:[
   make('oilHome-olive-sort','橄欖分揀','sort','arrange','把完整果、帶水的果與乾癟果分開放置，整理好今日的橄欖。','完整橄欖攤開通風，濕果留在瀝水盤，乾癟果已挑出。'),
   make('oilHome-table-clean','工作臺清理','brush','reveal','沿工作檯的細紋擦去浮塵，仔細清理器皿周圍的角落。','檯面的積塵已清去，器皿旁露出一片乾淨的作業空間。')]
 };
 function record(area,id){const group=data.areas[area]||(data.areas[area]={});return group[id]||(group[id]={done:false,progress:0,detail:{}});}
 function save(){try{localStorage.setItem(storageKey,JSON.stringify(data));return true;}catch(error){failures.push('寫入探索操作紀錄失敗：'+error.message);active?.ctx.toast?.('這次操作無法保存，請保留分頁。');return false;}}
 const shapePath=poly=>'M'+poly.map(p=>p.join(',')).join('L')+'Z';
 function boxOf(poly){const xs=poly.map(p=>p[0]),ys=poly.map(p=>p[1]);return[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];}
 function contains(poly,x,y){let yes=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])yes=!yes;}return yes;}
 function nativePath(g,poly){g.beginPath();poly.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();}
 function itemConfig(area){
  const source=window.ChapterExpansionSurveys?.[area]?.exploration||[];
  return source.flatMap(conf=>{
   const def=definitions[area]?.find(d=>d.id===conf.id);
   if(!def||!Array.isArray(conf.polygon)||conf.polygon.length<3||!conf.approach?.every(Number.isFinite))return [];
   const b=boxOf(conf.polygon),width=b[2]-b[0],height=b[3]-b[1];if(width<=0||height<=0)return [];
   return [{...def,...conf,mode:conf.action||def.mode,outcome:typeof conf.outcome==='object'?{type:def.outcome,...conf.outcome}:{type:conf.outcome||def.outcome},box:b,foot:Array.isArray(conf.foot)?conf.foot[1]:(conf.foot??b[3]),panelRect:conf.panelRect||[b[0],b[1],width,height]}];
  });
 }
 function point(area,p){return ChapterExpansion.point(area,p);}
 function scale(area){return ChapterExpansion.surface(area).s;}
 function progress(area,item){const r=record(area,item.id);return r.done?1:clamp(r.progress||0);}
 async function loadImage(src){const image=new window.ErionPublishedImage();image.src=src;await image.decode();return image;}
 function cacheImage(area,value){images.delete(area);images.set(area,value);while(images.size>2)images.delete(images.keys().next().value);}
 function worldImage(area,ctx){if(ctx?.image){cacheImage(area,{image:ctx.image});return ctx.image;}const entry=images.get(area);if(entry){cacheImage(area,entry);return entry.image||null;}const saved={image:null};cacheImage(area,saved);const src=ChapterExpansion.data(area).image;Promise.resolve(ChapterExpansion.image(src)).then(im=>im||loadImage(src)).then(im=>{saved.image=im;}).catch(e=>failures.push(area+' 背景載入：'+e.message));return null;}
 function text(g,str,x,y,size=18,color='#ead8aa'){if(y>=350&&str.length>16)return;g.fillStyle=color;g.font=Math.max(26,size)+'px serif';g.fillText(str,x,y);}
 function paragraph(str){const p=document.createElement('p');p.textContent=str;return p;}
 function button(str,fn){const b=document.createElement('button');b.className='talk-choice';b.textContent=str;b.onclick=fn;return b;}
 function release(){if(!active)return;cancelAnimationFrame(active.raf);clearTimeout(active.timer);if(active.pointerId!==undefined&&active.canvas?.hasPointerCapture?.(active.pointerId))active.canvas.releasePointerCapture(active.pointerId);active=null;}
 function obstacleSelection(item){
  if(item.outcome.type!=='clear-path'||!item.barrier)return null;
  const [cx,cy,rx,ry]=item.barrier,parts=[];
  // A control (winch/workbench) may move a different obstacle elsewhere.
  // Its selectable contour must remain on the actual control the player touches.
  if(!contains(item.polygon,cx,cy))return null;
  const add=poly=>parts.push(poly.map(([x,y])=>[cx+x,cy+y]));
  const line=(a,b,width)=>{const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||1,ox=-dy/d*width/2,oy=dx/d*width/2;add([[a[0]+ox,a[1]+oy],[b[0]+ox,b[1]+oy],[b[0]-ox,b[1]-oy],[a[0]-ox,a[1]-oy]]);};
  const curve=(a,c,b,width)=>{let p=a;for(let i=1;i<=12;i++){const t=i/12,u=1-t,q=[u*u*a[0]+2*u*t*c[0]+t*t*b[0],u*u*a[1]+2*u*t*c[1]+t*t*b[1]];line(p,q,width);p=q;}};
  if(item.mode==='knots'){for(let i=0;i<7;i++){const xx=-rx+i*rx/3;line([xx,-ry*3],[xx+rx*.11,ry*.5],Math.max(1,ry*.12));}for(let i=0;i<5;i++){const yy=-ry*3+i*ry*.8;curve([-rx,yy],[0,yy+ry*.3],[rx+rx*.11,yy],Math.max(1,ry*.12));}}
  else if(item.mode==='winch'){for(let i=0;i<3;i++)curve([-rx,-ry+i*ry*.55],[0,ry*.8],[rx,-ry+i*ry*.55],Math.max(1,ry*.12));}
  else if(item.id==='forest-root-loop'){for(const poly of rootBranches(rx,ry))add(poly);}
  else if(item.mode==='brace'){const top=-ry*3.1,left=[-rx*.75,ry*.7],right=[rx*.75,ry*.7],upperL=[-rx*.56,top],upperR=[rx*.56,top];for(const foot of [left,right])line([foot[0]-rx*.16,foot[1]],[foot[0]+rx*.16,foot[1]],ry*.35);line(left,upperL,rx*.14);line(right,upperR,rx*.14);line([left[0],left[1]-ry*.25],upperR,ry*.3);line([right[0],right[1]-ry*.25],upperL,ry*.3);line([-rx*.92,top],[rx*.92,top],ry*.6);}
  else add([[-rx,-ry],[-rx*.82,-ry*1.75],[-rx*.2,-ry*2.2],[rx*.4,-ry*1.8],[rx,-ry*.7],[rx*.9,ry*.65],[rx*.2,ry],[-rx*.8,ry*.7]]);
  return parts.map(shapePath).join(' ');
 }
 function siteSpec(area,item){
  let poly=item.polygon.map(p=>point(area,p)),b=boxOf(poly);const approach=point(area,item.approach);
  const authoredPath=item.path||obstacleSelection(item);const path=authoredPath?new Path2D(authoredPath):new Path2D(shapePath(item.polygon));
  const ink=new Path2D();ink.addPath(path,new DOMMatrix().scale(scale(area)));
  if(authoredPath){const bb=SelectionContours.box(authoredPath).map(n=>n*scale(area));poly=[[bb[0],bb[1]],[bb[2],bb[1]],[bb[2],bb[3]],[bb[0],bb[3]]];b=bb;}
  return {name:item.name,node:item.id,kind:'object',event:true,chapterExpansion:item.id,body:item.body,position:{x:approach[0],y:approach[1]},
   hits:[{polygon:poly,ink,fillRule:item.path?'evenodd':authoredPath?'nonzero':'evenodd',selectionSource:item.selectionSource||(authoredPath?'procedural-object':'authored-surface'),approach,label:point(area,item.label||[(item.box[0]+item.box[2])/2,item.box[1]-6]),effectPosition:[(b[0]+b[2])/2,(b[1]+b[3])/2],name:item.name}]};
 }
 function complete(work){
  if(work.rec.done)return;
  work.rec.done=true;work.rec.progress=1;work.rec.completedAt=Date.now();save();
  work.note.textContent=work.item.result;
  work.ctx.toast?.(work.item.result);work.ctx.rebuild?.();
 }
 function setProgress(work,value){work.rec.progress=Math.max(work.rec.progress||0,clamp(value));if(value>=1)complete(work);}
 function drawTexture(g,work,rect){
  const im=worldImage(work.area,work.ctx);if(!im)return;
  const src=work.item.panelRect,s=Math.min(rect[2]/src[2],rect[3]/src[3]),w=src[2]*s,h=src[3]*s;g.save();g.beginPath();g.rect(...rect);g.clip();g.drawImage(im,...src,rect[0]+(rect[2]-w)/2,rect[1]+(rect[3]-h)/2,w,h);g.restore();
 }
 function panelMaterialRect(work){const src=work.item.panelRect,s=Math.min(680/src[2],285/src[3]),w=src[2]*s,h=src[3]*s;return[20+(680-w)/2,55+(285-h)/2,w,h];}
 function basePanel(work){
  const {g,item}=work;g.clearRect(0,0,720,390);
  const grad=g.createLinearGradient(0,0,0,390);grad.addColorStop(0,'#182321');grad.addColorStop(1,'#0b1214');g.fillStyle=grad;g.fillRect(0,0,720,390);
  drawTexture(g,work,[20,55,680,285]);g.fillStyle='#05101248';g.fillRect(20,55,680,285);
  g.strokeStyle='#99825a';g.lineWidth=1;g.strokeRect(12,12,696,366);text(g,item.name,26,38,20);
  const n=Math.round(progress(work.area,item)*100);text(g,work.rec.done?'已完成':n+'%',610,38,18,work.rec.done?'#b6ddb7':'#b6c7c2');
 }
 function panelPoint(e,canvas){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*720/r.width,y:(e.clientY-r.top)*390/r.height};}
 function materialFill(g,work,x,y,w,h,color='#806342'){
  const im=worldImage(work.area,work.ctx),src=work.item.material?.rect;
  if(im&&src){g.drawImage(im,...src,x,y,w,h);g.fillStyle='#3c231333';g.fillRect(x,y,w,h);}
  else{const q=g.createLinearGradient(x,y,x+w,y+h);q.addColorStop(0,color);q.addColorStop(.5,'#b29a6f');q.addColorStop(1,color);g.fillStyle=q;g.fillRect(x,y,w,h);}
 }
 function toolLine(g,points,width=5,color='#bea16e'){g.lineJoin='round';g.lineCap='round';g.lineWidth=width;g.strokeStyle=color;g.beginPath();points.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.stroke();}
 function rootBranches(rx,ry){return [
  [[-rx,-ry*.3],[-rx*.53,-ry*1.25],[-rx*.1,-ry*.5],[rx*.44,-ry*1.5],[rx,-ry*.8],[rx*.9,ry*.4],[rx*.38,-ry*.2],[-rx*.12,ry*.4],[-rx*.52,-ry*.2],[-rx*.92,ry*.7]],
  [[-rx*.2,-ry*.3],[-rx*.45,-ry*3.8],[-rx*.3,-ry*4.1],[rx*.04,-ry*.3]],
  [[rx*.4,-ry*.6],[rx*.71,-ry*3.1],[rx*.87,-ry*2.8],[rx*.59,-ry*.2]]
 ];}
 function paintRoot(g,rx,ry,texture){for(const poly of rootBranches(rx,ry)){g.save();nativePath(g,poly);g.clip();texture();g.restore();nativePath(g,poly);g.strokeStyle='#483a27';g.lineWidth=Math.max(.8,ry*.08);g.stroke();}toolLine(g,[[-rx*.8,ry*.05],[-rx*.5,-ry*.7],[-rx*.12,-ry*.04],[rx*.4,-ry*.9],[rx*.8,-ry*.3]],Math.max(.6,ry*.06),'#b6a17d');}
 function createBrush(work){
  const cleared=new Set(work.rec.detail.cells||[]),cols=24,rows=12;let down=false,last=null;
  const [bx,by,bw,bh]=panelMaterialRect(work);
  const eligible=[];for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)eligible.push(y*cols+x);
  const brush=p=>{if(p.x<bx-20||p.x>bx+bw+20||p.y<by-20||p.y>by+bh+20)return;
   for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)if(Math.hypot(bx+(x+.5)*bw/cols-p.x,by+(y+.5)*bh/rows-p.y)<36)cleared.add(y*cols+x);
   work.rec.detail.cells=[...cleared];setProgress(work,cleared.size/eligible.length/.93);};
  return {down(p){down=true;last=p;brush(p);},move(p){if(!down)return;const length=Math.hypot(p.x-last.x,p.y-last.y),n=Math.max(1,Math.ceil(length/8));for(let i=1;i<=n;i++)brush({x:last.x+(p.x-last.x)*i/n,y:last.y+(p.y-last.y)*i/n});last=p;},up(){down=false;save();},draw(g){if(work.rec.done)return;g.save();g.beginPath();g.rect(bx,by,bw,bh);g.clip();drawDustCells(g,cleared,[bx,by,bw,bh],.72);if(down&&last&&last.x>=bx&&last.x<=bx+bw&&last.y>=by&&last.y<=by+bh){toolLine(g,[[last.x-17,last.y+18],[last.x+17,last.y-18]],10,'#9d7b49');for(let i=-4;i<=4;i++)toolLine(g,[[last.x+13+i,last.y-20+i],[last.x+22+i,last.y-29+i]],1.5,'#d5c4a5');}g.restore();text(g,'按住後沿石面擦拭，讓原有紋理逐漸露出。',160,364,16);}};
 }
 function createRhythm(work){
  let taps=[],flash=0,last=0;const timing=[0,320,320,1000,320];
  return {down(p){if(work.rec.done||p.y<60||p.y>330)return;const now=performance.now();if(taps.length){const gap=now-last,index=taps.length,expected=timing[index];if(gap<140||gap>1800||(index===3?gap<650:gap>650)){taps=[];work.note.textContent='節奏重新開始：三下，稍停，再兩下。';}}taps.push(now);last=now;flash=.16;setProgress(work,taps.length/5);if(taps.length===5)complete(work);},move(){},up(){},tick(dt){flash=Math.max(0,flash-dt);if(!work.rec.done&&taps.length&&performance.now()-last>2200)taps=[];},draw(g){const names=['一','二','三','停頓','一','二'];names.forEach((s,i)=>{text(g,s,190+i*58,280,24,i<3?taps.length>i?'#fff3c6':'#a58e6a':i===3?'#7198ac':taps.length>i-1?'#fff3c6':'#a58e6a');});if(flash){g.fillStyle='rgba(255,232,170,'+(flash*.65)+')';g.fillRect(80,100,560,120);}text(g,'在岩面點三下，停約一秒，再點兩下。',180,364,16);}};
 }
 function createBrace(work){
  const slots=[{x:540,y:260},{x:170,y:260},{x:355,y:260}],home=[{x:170,y:120},{x:355,y:120},{x:540,y:120}],placed=work.rec.detail.placed||[false,false,false];let drag=-1,pos=null;
  function outline(g,p,i){const x=p.x,y=p.y;g.beginPath();if(i===0){g.moveTo(x-45,y-15);g.lineTo(x+25,y-15);g.lineTo(x+45,y);g.lineTo(x+25,y+15);g.lineTo(x-45,y+15);}else if(i===1){g.moveTo(x-45,y-15);g.lineTo(x-10,y-15);g.lineTo(x-10,y-29);g.lineTo(x+10,y-29);g.lineTo(x+10,y-15);g.lineTo(x+45,y-15);g.lineTo(x+45,y+15);g.lineTo(x-45,y+15);}else{g.rect(x-45,y-18,90,36);g.rect(x-10,y-18,20,18);}g.closePath();}
  function piece(g,p,i,full){g.save();outline(g,p,i);g.clip('evenodd');if(full)materialFill(g,work,p.x-50,p.y-32,100,64);else{g.fillStyle='#07100ed9';g.fillRect(p.x-50,p.y-32,100,64);}g.restore();outline(g,p,i);g.strokeStyle='#c1ac7d';g.lineWidth=2;g.stroke();}
  return {down(p){drag=home.findIndex((h,i)=>!placed[i]&&Math.hypot(p.x-h.x,p.y-h.y)<55);pos=p;},move(p){if(drag>=0)pos=p;},up(p){if(drag>=0){if(Math.hypot(p.x-slots[drag].x,p.y-slots[drag].y)<48){placed[drag]=true;work.rec.detail.placed=placed;setProgress(work,placed.filter(Boolean).length/3);save();}else work.note.textContent='接榫不吻合，木楔已放回原位。';}drag=-1;},draw(g){for(let i=0;i<3;i++){piece(g,slots[i],i,placed[i]);if(!placed[i])piece(g,drag===i?pos:home[i],i,true);}text(g,'把木楔嵌入相同的接榫，不要強塞錯誤位置。',150,364,16);}};
 }
 function createWinch(work){
  let total=work.rec.detail.turns||0,last=null,down=false;const pivot={x:360,y:195},radius=100;
  return {down(p){if(Math.abs(Math.hypot(p.x-pivot.x,p.y-pivot.y)-radius)<48){down=true;last=Math.atan2(p.y-pivot.y,p.x-pivot.x);}},move(p){if(!down)return;const a=Math.atan2(p.y-pivot.y,p.x-pivot.x);let delta=a-last;while(delta>Math.PI)delta-=TAU;while(delta< -Math.PI)delta+=TAU;last=a;if(Math.abs(delta)<.6){total=Math.max(0,total+delta);work.rec.detail.turns=total;setProgress(work,total/(TAU*1.75));}},up(){down=false;last=null;save();},draw(g){const angle=total-.6;for(let i=0;i<12;i++){const a=i*TAU/12+angle;toolLine(g,[[360+Math.cos(a)*55,195+Math.sin(a)*55],[360+Math.cos(a)*86,195+Math.sin(a)*86]],8,'#806f50');}toolLine(g,[[360,195],[360+Math.cos(angle)*100,195+Math.sin(angle)*100]],16,'#b39562');const hx=360+Math.cos(angle)*100,hy=195+Math.sin(angle)*100;materialFill(g,work,hx-12,hy-22,24,44);text(g,'握住外側把手，順時針轉動一圈又四分之三。',140,364,16);}};
 }
 function createLever(work){
  let cycle=work.rec.detail.cycles||0,held=false,amount=0,ready=true;
  return {down(p){if(p.x>180&&p.x<590&&p.y>65&&p.y<315){held=true;ready=true;}},move(p){if(!held)return;amount=clamp((p.y-100)/180);if(amount>.9&&ready){ready=false;cycle++;work.rec.detail.cycles=cycle;setProgress(work,cycle/3);save();work.note.textContent=work.rec.done?work.item.result:'已推開一段。放開收回撬桿，再重新施力。';}},up(){held=false;amount=0;},draw(g){const lift=amount*65;g.save();g.translate(365,275);g.rotate(-.85+amount*.65);materialFill(g,work,-12,-195,24,220,'#62645c');g.restore();if(work.item.id==='forest-root-loop'){g.save();g.translate(350+(cycle+amount)*25,238-lift*.2);g.rotate(-.12+amount*.18);paintRoot(g,140,16,()=>materialFill(g,work,-150,-72,300,90,'#775b38'));g.restore();}else{for(let i=0;i<4;i++){g.save();g.translate(270+i*49+(cycle+amount)*13,237-i%2*17-lift*.2);g.rotate(i*.4);nativePath(g,[[-22,-8],[-11,-19],[13,-14],[25,4],[8,17],[-23,12]]);g.clip();materialFill(g,work,-25,-20,50,40,'#78796d');g.restore();}}text(g,'拉下撬桿施力，放開收招，共完成三段。',170,364,16);}};
 }
 function createAlign(work){
  const values=work.rec.detail.angles||[.4,1.9,-1.0],targets=[-.5,.7,.1];let chosen=-1;
  const centers=[170,360,550];
  return {down(p){chosen=centers.findIndex(x=>Math.hypot(p.x-x,p.y-195)<94);},move(p){if(chosen<0)return;values[chosen]=Math.atan2(p.y-195,p.x-centers[chosen]);work.rec.detail.angles=values;const matches=values.filter((v,i)=>Math.abs(Math.sin(v-targets[i]))<.09).length;setProgress(work,matches/3);},up(){chosen=-1;save();},draw(g){for(let i=0;i<3;i++){const x=centers[i],a=values[i],t=targets[i],okay=Math.abs(Math.sin(a-t))<.09;toolLine(g,[[x-Math.cos(t)*76,195-Math.sin(t)*76],[x+Math.cos(t)*76,195+Math.sin(t)*76]],2,'#e9d295');g.save();g.translate(x,195);g.rotate(a);materialFill(g,work,-70,-16,140,32,'#696650');g.restore();text(g,okay?'透光':'轉動遮片',x-32,306,16,okay?'#e5d99c':'#b1b6a9');}text(g,'沿遮片方向轉動，讓三道細光對齊原有導槽。',140,364,16);}};
 }
 function createGauge(work){
  let depth=work.rec.detail.depth||0,down=false,hold=0;const target=.72;
  return {down(p){down=!work.rec.done&&Math.abs(p.x-350)<60&&Math.abs(p.y-(80+depth*220))<48;},move(p){if(down)depth=clamp((p.y-80)/220,0,target);},up(){down=false;hold=0;work.rec.detail.depth=depth;save();},tick(dt){if(down&&depth>=target-.008){hold+=dt;setProgress(work,.7+.3*clamp(hold));if(hold>=1){work.rec.detail.depth=target;work.rec.detail.measurement=target;complete(work);}}else hold=0;},draw(g){toolLine(g,[[350,70],[350,80+depth*220]],4,'#bfa577');materialFill(g,work,341,75+depth*220,18,15,'#756b57');for(let i=0;i<8;i++){toolLine(g,[[435,80+i*27],[452,80+i*27]],2,'#b3a078');text(g,String(i),465,85+i*27,16);}g.strokeStyle='#7badbb';g.lineWidth=2;g.beginPath();g.moveTo(190,80+target*220);g.lineTo(409,80+target*220);g.stroke();text(g,'拉下繩結到接觸線，穩住一秒。',205,364,16);}};
 }
 function createKnots(work){
  let stage=work.rec.detail.knots||0,pull=work.rec.detail.pull||0,down=false;const knots=[[220,150],[400,210],[305,270]];
  return {down(p){if(stage<3){if(Math.hypot(p.x-knots[stage][0],p.y-knots[stage][1])<42){stage++;work.rec.detail.knots=stage;setProgress(work,stage*.2);save();}else work.note.textContent='從亮色自由端沿繩路依序鬆開交叉點。';}else down=Math.hypot(p.x-540,p.y-115)<60;},move(p){if(down){pull=clamp((p.x-540)/100);work.rec.detail.pull=pull;setProgress(work,.6+.4*pull);}},up(){down=false;save();},draw(g){const line=[[125,110],...knots.map((p,i)=>i<stage?[p[0],100+i*13]:p),[540+pull*100,115]];toolLine(g,line,8,'#b7a27a');knots.forEach((p,i)=>{if(i<stage)return;toolLine(g,[[p[0]-16,p[1]+10],[p[0]+16,p[1]-10],[p[0]-10,p[1]-14],[p[0]+12,p[1]+14]],7,i===stage?'#dfca95':'#857554');});text(g,stage<3?'沿自由端依序點開三個交叉結。':'把右上自由端向右拉到鉤架。',190,364,16);}};
 }
 function createSort(work){
  const homes=[{x:160,y:126},{x:360,y:126},{x:560,y:126}],placed=work.rec.detail.placed||[false,false,false];let drag=-1,pos=null;
  const targets=[2,0,1],labels=['攤開瀝水','移至廢料盤','通風晾放'];
  function leaf(g,p,i){g.save();g.translate(p.x,p.y);for(let j=0;j<5;j++){g.save();g.rotate(j*.5-.8);g.fillStyle=i===0?'#9ca465':i===1?'#486a58':'#75604c';g.beginPath();if(work.area==='oilHome'){g.ellipse((j-2)*7,(j%2)*9,10,i===2?8:16,.2,0,TAU);g.fill();g.strokeStyle='#c6bb7950';g.lineWidth=2;g.stroke();}else{g.moveTo(0,22);g.bezierCurveTo(-25,7,-20,-25,0,-28);g.bezierCurveTo(20,-25,22,7,0,22);g.fill();toolLine(g,[[0,20],[0,-22]],1,'#cfb87b');}g.restore();}if(i===1){g.fillStyle='#9cced3';g.fillRect(9,5,4,8);}if(i===2){g.fillStyle='#c2b8a0';g.fillRect(-7,-9,7,5);}g.restore();}
  return {down(p){drag=homes.findIndex((h,i)=>!placed[i]&&Math.hypot(p.x-h.x,p.y-h.y)<59);pos=p;},move(p){if(drag>=0)pos=p;},up(p){if(drag>=0){const t=targets[drag];if(Math.abs(p.x-(160+t*200))<75&&p.y>220&&p.y<310){placed[drag]=true;work.rec.detail.placed=placed;setProgress(work,placed.filter(Boolean).length/3);save();}else work.note.textContent='這一盤不適合目前的葉片／果實狀態，已放回。';}drag=-1;},draw(g){for(let i=0;i<3;i++){g.fillStyle='#17211cc7';g.fillRect(78+i*200,220,164,90);g.strokeStyle='#ae9264';g.strokeRect(78+i*200,220,164,90);text(g,labels[i],105+i*200,336,16);if(placed[i])leaf(g,{x:160+targets[i]*200,y:267},i);else leaf(g,drag===i?pos:homes[i],i);}text(g,'乾燥完整 · 帶水 · 乾枯；依狀況分開。',185,367,16);}};
 }
 function createSluice(work){
  let latches=work.rec.detail.latches||[false,false],up=work.rec.detail.lift||0,drag=false;
  return {down(p){if(p.y>150&&p.y<225){const i=p.x<360?0:1;if(Math.abs(p.x-(i?500:220))<60){latches[i]=true;work.rec.detail.latches=latches;setProgress(work,latches.filter(Boolean).length*.2);save();return;}}if(latches.every(Boolean)&&Math.abs(p.x-360)<90&&Math.abs(p.y-(275-up*140))<50)drag=true;},move(p){if(drag){up=clamp((275-p.y)/140);work.rec.detail.lift=up;setProgress(work,.4+up*.6);}},up(){drag=false;save();},draw(g){materialFill(g,work,260,155-up*110,200,145,'#656858');for(let i=0;i<2;i++){materialFill(g,work,(i?470:190)+(latches[i]?(i?22:-22):0),177,65,22,'#9e8154');}toolLine(g,[[315,275-up*140],[405,275-up*140]],12,'#bda273');text(g,latches.every(Boolean)?'向上拉起橫柄，水閘沿槽升起。':'先點開左右卡榫，再抬升閘板。',185,364,16);}};
 }
 const factories={brush:createBrush,rhythm:createRhythm,brace:createBrace,winch:createWinch,lever:createLever,align:createAlign,gauge:createGauge,knots:createKnots,sort:createSort,sluice:createSluice};
 const controls={brush:'按住石面來回擦拭，露出原有紋理。',rhythm:'點三下，停約一秒，再點兩下。每下間隔約三分之一秒。',brace:'拖曳上排木楔，嵌入下排輪廓相同的接榫。',winch:'握住外側把手，順時針轉一圈又四分之三。',lever:'按住撬桿向下拉，放開收回；分三次推開。',align:'按住三道遮片旋轉，逐一對齊金色導槽。',gauge:'拉下繩結到水面接觸線，穩住一秒。',knots:'沿亮色自由端依序解開三結，再把右上繩端向右拉。',sort:'把乾燥完整、帶水、乾枯的材料分開。三盤從左至右：瀝水、廢料、通風晾放。',sluice:'先點開左右卡榫，再握住橫柄向上抬升。'};
 function interact(area,site,zone,ctx){
  if(!site.chapterExpansion)return false;
  const item=itemConfig(area).find(d=>d.id===site.chapterExpansion);if(!item)return false;
  release();ctx.stop?.();
  const d=$('info');d.removeAttribute('data-dialogue-ui');d.dataset.side='right';$('info-category').textContent='場景作業';$('info-title').textContent=item.name;
  $('info-body').replaceChildren(paragraph(item.body));$('info-actions').replaceChildren(button('繼續探索',()=>d.close()));
  const canvas=Object.assign(document.createElement('canvas'),{width:720,height:390});canvas.style.cssText='display:block;width:min(100%,114vh);height:auto;margin-inline:auto;touch-action:none;user-select:none;border:1px solid #8f7447';canvas.tabIndex=0;canvas.setAttribute('aria-label',item.name+'；'+item.body);$('info-body').append(canvas);
  const note=paragraph(record(area,item.id).done?item.result:controls[item.mode]);note.setAttribute('aria-live','polite');$('info-body').append(note);
  const work={area,item,ctx,canvas,g:canvas.getContext('2d'),note,rec:record(area,item.id),last:performance.now(),raf:0,pointerId:undefined};
  active=work;const mechanism=factories[item.mode];if(!mechanism)throw Error('沒有實作的作業模式：'+item.mode);work.mechanism=mechanism(work);
  canvas.onpointerdown=e=>{e.preventDefault();if(work.rec.done)return;work.pointerId=e.pointerId;canvas.setPointerCapture(e.pointerId);work.mechanism.down(panelPoint(e,canvas));};
  canvas.onpointermove=e=>{if(work.pointerId===e.pointerId&&!work.rec.done)work.mechanism.move?.(panelPoint(e,canvas));};
  canvas.onpointerup=e=>{work.mechanism.up?.(panelPoint(e,canvas));if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);work.pointerId=undefined;};
  canvas.onpointercancel=()=>{work.mechanism.up?.({x:-1000,y:-1000});work.pointerId=undefined;};
  const loop=now=>{if(active!==work)return;const dt=Math.min(.05,(now-work.last)/1000);work.last=now;if(!document.hidden)work.mechanism.tick?.(dt);basePanel(work);work.mechanism.draw(work.g);work.raf=requestAnimationFrame(loop);};work.raf=requestAnimationFrame(loop);
  d.addEventListener('close',()=>{if(!d.open&&active===work)release();},{once:true});if(d.open)d.close();d.showModal();return true;
 }
 const dustPatches=Array.from({length:4},(_,seed)=>{const c=document.createElement('canvas');c.width=80;c.height=72;const q=c.getContext('2d');for(let j=0;j<16;j++){const x=18+((j*31+seed*17)%46),y=16+((j*19+seed*11)%40),r=10+((j*13+seed*3)%13),a=q.createRadialGradient(x,y,1,x,y,r);a.addColorStop(0,'rgba(161,145,111,.18)');a.addColorStop(.5,'rgba(142,130,102,.12)');a.addColorStop(1,'rgba(130,119,94,0)');q.fillStyle=a;q.fillRect(x-r,y-r,r*2,r*2);}for(let i=0;i<39;i++){const x=12+((i*31+seed*5)%56),y=10+((i*17+seed*9)%50);q.fillStyle=i%3?'#b8a57c35':'#594c3825';q.fillRect(x,y,1,1);}return c;});
 function drawDustCells(g,cleared,rect,opacity){const [x,y,w,h]=rect,cw=w/24,ch=h/12;g.save();g.globalAlpha=opacity;for(let row=0;row<12;row++)for(let col=0;col<24;col++){const i=row*24+col;if(cleared.has(i))continue;const jx=(((i*17)%13)-6)/30,jy=(((i*23)%11)-5)/30;g.drawImage(dustPatches[i%4],x+(col-.6+jx)*cw,y+(row-.7+jy)*ch,cw*2.3,ch*2.4);}g.restore();}
 function drawDust(g,item,rec){
  if(rec.done)return;const b=item.box,w=b[2]-b[0],h=b[3]-b[1],cells=new Set(rec.detail.cells||[]);g.save();nativePath(g,item.polygon);g.clip();
  drawDustCells(g,cells,[b[0],b[1],w,h],.46);g.restore();
 }
 function drawLight(g,item,rec,time){
  if(!rec.done)return;const b=item.box,out=item.outcome,poly=out.path||item.polygon;g.save();nativePath(g,poly);g.clip();
  const x=(b[0]+b[2])/2,y=b[3],r=Math.max(b[2]-b[0],b[3]-b[1])*1.3,q=g.createRadialGradient(x,y,1,x,y,r);q.addColorStop(0,'#f6d89b33');q.addColorStop(1,'#f6d89b00');g.globalCompositeOperation='screen';g.fillStyle=q;g.fillRect(b[0]-r,b[1]-r,r*3,r*3);g.restore();
 }
 function drawWater(g,item,rec,time,ctx){
  if(!rec.done||!ctx.state?.flags?.restored)return;const poly=item.outcome.path;if(!poly)return;
  g.save();nativePath(g,poly);g.clip();const b=boxOf(poly);g.fillStyle='#4b9ea946';g.fillRect(b[0],b[1],b[2]-b[0],b[3]-b[1]);g.strokeStyle='#c2e0d54a';g.lineWidth=1;
  for(let i=0;i<10;i++){const yy=b[1]+((time*12+i*19)%(b[3]-b[1]));g.beginPath();g.moveTo(b[0],yy);g.bezierCurveTo(b[0]+20,yy-2,b[2]-20,yy+3,b[2],yy);g.stroke();}g.restore();
 }
 function drawMarker(g,item,rec){
  if(!rec.done)return;const b=item.box,x=item.outcome.mark?.[0]??b[2]-6,y=item.outcome.mark?.[1]??b[3]-4;g.save();g.strokeStyle='#c4b07b';g.lineWidth=1.3;g.beginPath();g.moveTo(x,y-17);g.lineTo(x,y);for(let i=0;i<5;i++){g.moveTo(x,y-i*3);g.lineTo(x+4,y-i*3);}g.stroke();g.restore();
 }
 function drawObstacle(g,item,rec,im,amount){
  const barrier=item.barrier;if(!barrier)return;
  const [cx,cy,rx,ry]=barrier,park=item.outcome.park||[cx+rx*2.5,cy-ry*2];
  const p=rec.done?amount:0,x=cx+(park[0]-cx)*p,y=cy+(park[1]-cy)*p;
  // A moved obstacle remains upright; rotating around its floor anchor lifted
  // its feet off the ground during the old park animation.
  g.save();g.translate(x,y);if(item.mode!=='brace')g.rotate(p*.28);
  if(item.mode==='knots'||item.mode==='winch'){
   // Real gaps remain transparent between individual strands.
   g.strokeStyle='#af9870';g.lineWidth=Math.max(1,ry*.12);
   if(item.mode==='winch'){
    for(let i=0;i<3;i++){g.beginPath();g.moveTo(-rx,-ry+i*ry*.55);g.quadraticCurveTo(0,ry*(.8-p),rx,-ry+i*ry*.55);g.stroke();}
   }else{
    for(let i=0;i<7;i++){const xx=-rx+i*rx/3;g.beginPath();g.moveTo(xx,-ry*3);g.lineTo(xx+rx*.11,ry*.5);g.stroke();}
    for(let i=0;i<5;i++){const yy=-ry*3+i*ry*.8;g.beginPath();g.moveTo(-rx,yy);g.quadraticCurveTo(0,yy+ry*.3,rx+rx*.11,yy);g.stroke();}
   }g.restore();return;
  }
  if(item.id==='forest-root-loop'){
   const src=item.material?.rect||item.panelRect;paintRoot(g,rx,ry,()=>{if(im)g.drawImage(im,...src,-rx,-ry*4.2,rx*2,ry*5.2);else{g.fillStyle='#80613d';g.fillRect(-rx,-ry*4.2,rx*2,ry*5.2);}});g.restore();return;
  }
  if(item.mode==='brace'){
   // A connected timber trestle, using the existing surveyed wood material.
   // Both legs reach the same footprint used by the obstacle collider. The
   // previous two rectangular material swatches had no supports or contact.
   const src=item.material?.rect||item.panelRect,top=-ry*3.1;
   function timber(a,b,width){const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);g.save();g.translate(...a);g.rotate(Math.atan2(dy,dx));g.beginPath();g.moveTo(1,-width/2);g.lineTo(length-1,-width/2);g.lineTo(length,width/2-1);g.lineTo(0,width/2);g.closePath();g.clip();if(im)g.drawImage(im,...src,0,-width/2,length,width);else{g.fillStyle='#88704e';g.fillRect(0,-width/2,length,width);}g.strokeStyle='#372d21';g.lineWidth=1.4;g.strokeRect(0,-width/2,length,width);g.strokeStyle='#d4b67a90';g.beginPath();g.moveTo(1,-width/2+1);g.lineTo(length-1,-width/2+1);g.stroke();g.restore();}
   const left=[-rx*.75,ry*.7],right=[rx*.75,ry*.7],upperL=[-rx*.56,top],upperR=[rx*.56,top];
   for(const foot of [left,right]){g.fillStyle='#19170f55';g.beginPath();g.ellipse(foot[0],foot[1]+1,rx*.22,Math.max(2,ry*.22),0,0,TAU);g.fill();}
   timber([left[0]-rx*.16,left[1]],[left[0]+rx*.16,left[1]],ry*.35);
   timber([right[0]-rx*.16,right[1]],[right[0]+rx*.16,right[1]],ry*.35);
   timber(left,upperL,rx*.14);timber(right,upperR,rx*.14);
   timber([left[0],left[1]-ry*.25],upperR,ry*.3);
   timber([right[0],right[1]-ry*.25],upperL,ry*.3);
   timber([-rx*.92,top],[rx*.92,top],ry*.6);
   for(const joint of [upperL,upperR,left,right]){g.fillStyle='#372d23';g.beginPath();g.arc(joint[0],joint[1]-(joint===left||joint===right?ry*.25:0),1.7,0,TAU);g.fill();}
   g.restore();return;
  }
  const polygon=[[-rx,-ry],[-rx*.82,-ry*1.75],[-rx*.2,-ry*2.2],[rx*.4,-ry*1.8],[rx,-ry*.7],[rx*.9,ry*.65],[rx*.2,ry],[-rx*.8,ry*.7]];nativePath(g,polygon);g.clip();
  const src=item.material?.rect||item.panelRect;if(im)g.drawImage(im,...src,-rx,-ry*2.2,rx*2,ry*3.2);else{g.fillStyle='#6e695b';g.fillRect(-rx,-ry*2.2,rx*2,ry*3.2);}
  g.fillStyle='#191b151b';g.fillRect(-rx,-ry*2.2,rx*2,ry*3.2);g.restore();
 }
 function storyWater(g,area,ctx){
  const poly=window.ChapterExpansionSurveys?.[area]?.restoredWaterPolygon;
  if(!poly?.length||!ctx.state?.flags?.restored)return;
  const b=boxOf(poly),w=b[2]-b[0],h=b[3]-b[1],time=ctx.clock||0;
  g.save();nativePath(g,poly);g.clip();const grad=g.createLinearGradient(b[0],b[1],b[2],b[3]);grad.addColorStop(0,'#254d54cc');grad.addColorStop(.5,'#3b7982ba');grad.addColorStop(1,'#64958d9e');g.fillStyle=grad;g.fillRect(b[0],b[1],w,h);
  for(let i=0;i<14;i++){const yy=b[1]+((time*5+i*h/14)%h);g.strokeStyle=i%3?'#d8e7c333':'#b0e1d85c';g.lineWidth=.8;g.beginPath();g.moveTo(b[0],yy);g.bezierCurveTo(b[0]+w*.32,yy-3,b[0]+w*.69,yy+4,b[2],yy);g.stroke();}g.restore();
 }
 function drawArrangement(g,item,rec,im){
  if(!rec.done)return;const b=item.box,w=b[2]-b[0],h=b[3]-b[1];g.save();nativePath(g,item.polygon);g.clip();g.strokeStyle='#b19d76';g.lineWidth=Math.max(1,w*.012);
  if(item.mode==='knots'){for(let i=0;i<4;i++){g.beginPath();g.ellipse(b[0]+w*.65,b[1]+h*.68,w*(.13+i*.027),h*(.09+i*.018),-.1,0,TAU);g.stroke();}}
  else{for(let i=0;i<3;i++){const xx=b[0]+w*(.18+i*.29),yy=b[1]+h*.65;g.strokeStyle=['#a3ad73','#6d907a','#8d795a'][i];g.lineWidth=Math.max(1,w*.017);for(let j=0;j<5;j++){g.beginPath();g.moveTo(xx,yy);g.quadraticCurveTo(xx+(j-2)*w*.03,yy-h*.13,xx+(j-2)*w*.04,yy-h*(.25+j*.03));g.stroke();}}}g.restore();
 }
 function forArea(area){
  if(adapters.has(area))return adapters.get(area);
  const anim=new Map();
  const adapter={
   sites:()=>itemConfig(area).filter(item=>!(item.outcome.type==='clear-path'&&record(area,item.id).done)).map(item=>siteSpec(area,item)),
   blockers:()=>itemConfig(area).flatMap(item=>{if(!item.barrier)return [];const rec=record(area,item.id),finished=rec.done&&(anim.get(item.id)??1)>=.96;const [cx,cy,rx,ry]=item.barrier,park=item.outcome.park||[cx+rx*2.5,cy-ry*2];return [[...(finished?park:[cx,cy]),rx,ry].map(n=>n*scale(area))];}),
   interact:(site,zone,ctx)=>interact(area,site,zone,ctx),
   drawGround(g,ctx){worldImage(area,ctx);g.save();g.scale(scale(area),scale(area));storyWater(g,area,ctx);for(const item of itemConfig(area)){const rec=record(area,item.id);if(item.outcome.type==='reveal')drawDust(g,item,rec);if(item.outcome.type==='light')drawLight(g,item,rec,ctx.clock||0);if(item.outcome.type==='water')drawWater(g,item,rec,ctx.clock||0,ctx);if(item.outcome.type==='waterline')drawMarker(g,item,rec);}g.restore();},
   appendActors(cast,g,ctx){const im=worldImage(area,ctx);for(const item of itemConfig(area)){const rec=record(area,item.id),amount=anim.get(item.id)??(rec.done?1:0),baseY=item.outcome.type==='clear-path'&&item.barrier?item.barrier[1]+item.barrier[3]:item.foot,shift=rec.done&&item.barrier?((item.outcome.park?.[1]??item.barrier[1]-item.barrier[3]*2)-item.barrier[1])*amount:0,y=(baseY+shift)*scale(area);if(item.outcome.type==='clear-path'&&item.barrier)cast.push({y,draw(){g.save();g.scale(scale(area),scale(area));drawObstacle(g,item,rec,im,amount);g.restore();}});if(item.outcome.type==='arrange')cast.push({y,draw(){g.save();g.scale(scale(area),scale(area));drawArrangement(g,item,rec,im);g.restore();}});}},
   update(dt,ctx){let rebuild=false;for(const item of itemConfig(area)){const done=record(area,item.id).done;if(!anim.has(item.id)){anim.set(item.id,done?1:0);continue;}const old=anim.get(item.id),next=Math.min(done?1:0,old+Math.max(0,dt)*.9);if(done&&old<1){anim.set(item.id,next);if(old<.96&&next>=.96)rebuild=true;}}if(rebuild)ctx.rebuild?.();},
   diagnostics:()=>({area,definitions:definitions[area]?.map(d=>({id:d.id,mode:d.mode,result:d.result}))||[],configured:itemConfig(area).map(d=>({id:d.id,approach:point(area,d.approach),outcome:d.outcome.type,barrier:d.barrier||null})),state:JSON.parse(JSON.stringify(data.areas[area]||{})),limitations:['工作介面有實際工具操作與場景狀態；未新增角色蹲下、手臂、握持骨骼動畫。','所有新互動只寫隔離測試紀錄；不代領主線物品，不修改主線旗標。']})
  };adapters.set(area,adapter);return adapter;
 }
 return {forArea,definitions,diagnostics:()=>({storageKey,version:1,areas:Object.keys(definitions),configured:Object.fromEntries(Object.keys(definitions).map(k=>[k,itemConfig(k).length])),active:active?{area:active.area,id:active.item.id,mode:active.item.mode}:null,failures:failures.slice()}),cancel:release};
})();

