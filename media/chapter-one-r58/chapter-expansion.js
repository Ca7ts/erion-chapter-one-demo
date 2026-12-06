/* Isolated Chapter I survey adapter. No character, inventory or formal save data is authored here. */
window.ChapterExpansion = (() => {
 'use strict';
 const query=new URLSearchParams(location.search);
 const enabled=true;
 const snapshots=new Map(),surfaces=new Map(),atlases=new Map(),audit=[];
 let installed=false;
 const registry=()=>window.ChapterExpansionSurveys||{};
 const has=key=>enabled&&!!registry()[key];
 const data=key=>registry()[key];
 const point=(key,p)=>p.map(n=>n*(data(key).worldWidth||1536)/data(key).size[0]);
 const finite=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
 const copyHit=(h,dx,dy)=>{
  const next={...h};
  for(const k of ['approach','label','effectPosition','foot'])if(h[k])next[k]=[h[k][0]+dx,h[k][1]+dy];
  if(h.polygon)next.polygon=h.polygon.map(([x,y])=>[x+dx,y+dy]);
  if(h.ellipse)next.ellipse=[h.ellipse[0]+dx,h.ellipse[1]+dy,...h.ellipse.slice(2)];
  if(h.ink){next.ink=new Path2D();next.ink.addPath(h.ink,new DOMMatrix().translate(dx,dy));}
  return next;
 };
 function actorSpec(key,id,index=0){
  const value=data(key)?.storyActors?.[id];
  if(Array.isArray(value))return value[index]||value[0];
  return value;
 }
 function actorFoot(key,id,fallback,index=0){
  const spec=actorSpec(key,id,index);
  return spec?.at?point(key,spec.at):fallback;
 }
 function actorDepth(key,id,fallback){
  const spec=actorSpec(key,id);
  return spec?.depth?point(key,spec.depth)[1]:spec?.at?point(key,spec.at)[1]:fallback;
 }
 function relocate(key,p){
  const old=snapshots.get(key),delta=old?.assemblyDelta;
  return delta?[p[0]+delta[0],p[1]+delta[1]]:p;
 }
 function surface(key){
  if(!has(key))return null;
  if(surfaces.has(key))return surfaces.get(key);
  const d=data(key),definition={...d,expanded:true,picks:d.picks||{},depth:d.depth||[],blocks:d.blocks||[],floors:d.floors||[],stairs:d.stairs||[],bridges:d.bridges||[]};
  const base=makeStoneScene(definition);
  base.collision=()=>false;
  base.worldKey=key;
  surfaces.set(key,base);
  // Retain at most the current surface and its neighbour, including native pixel masks.
  if(surfaces.size>2)surfaces.delete(surfaces.keys().next().value);
  return base;
 }
 function validate(key,d,a){
  if(!d||!finite(d.size)||d.size.some(n=>n<=0)||!Number.isFinite(d.worldWidth)||d.worldWidth<=0)throw Error('大型地圖尺寸無效：'+key);
  if(!d.image||!d.points||!d.floors?.length)throw Error('大型地圖資料未完整：'+key);
  const required=new Set([a.start,...a.sites.map(s=>s.node)]);
  for(const node of required)if(!finite(d.points[node]))throw Error('大型地圖缺少原劇情站位：'+key+'/'+node);
  for(const [node,pick] of Object.entries(d.picks||{}))if(!pick.path||!Array.isArray(pick.box)||pick.box.length!==4)throw Error('物件輪廓未完成：'+key+'/'+node);
 }
 function migrateProps(key,a,old){
  const group=WORLD_PROP_CATALOG['c1:'+key];if(!group)return;
  // WorldProps preloads a source solely for legacy background patch bookkeeping.
  // The real scene uses the native atlas through image(), and every retained prop is independent.
  group.base=data(key).propBackground||a.image.replace(/\/native-atlas$/,'/layout-master.png');group.width=data(key).worldWidth;group.height=group.width*data(key).size[1]/data(key).size[0];
  delete group.hdPatches;
  const counts=new Map();
  const originalCore=group.props.find(p=>p.id==='core');
  if(key==='sanctum'&&originalCore){
   const origin=[480*1536/945,198*1536/945];
   const target=actorFoot(key,'core',[a.nodes.core[0],a.nodes.core[1]-26]);
   old.assemblyDelta=[target[0]-origin[0],target[1]-origin[1]];
   // All original fittings remain registered together; their per-piece predicates survive.
   for(const p of group.props){p.x+=old.assemblyDelta[0];p.y+=old.assemblyDelta[1];p.foot+=old.assemblyDelta[1];}
   return;
  }
  const aliases={'mother-fallen':'boss','released-timber':'ledge2','sounding-lamp':'ledge2',workbench:'tools'};
  const oldTool=group.props.find(p=>p.id==='tools');
  const toolDelta=oldTool&&a.nodes.tools?[a.nodes.tools[0]-(oldTool.x+oldTool.w/2),a.nodes.tools[1]-26-oldTool.foot]:null;
  for(const p of group.props){
   const i=counts.get(p.id)||0;counts.set(p.id,i+1);
   const spec=actorSpec(key,p.id,i),node=p.id in a.nodes?p.id:aliases[p.id];
   if(spec?.hidden){p.available=()=>false;p.expansionHidden=true;continue;}
   let target=spec?.at?point(key,spec.at):null;
   if(!target&&key==='mine'&&toolDelta)target=[p.x+p.w/2+toolDelta[0],p.foot+toolDelta[1]];
   if(!target&&node&&a.nodes[node]){
    const original=old.nodes[node],next=a.nodes[node];
    target=original?[next[0]+p.x+p.w/2-original[0],next[1]+p.foot-original[1]]:[next[0],next[1]-26];
   }
   if(!target){
    // A physical item may not silently stay at coordinates surveyed on another painting.
    throw Error('大型地圖缺少分件腳座：'+key+'/'+p.id);
   }
   const originalFootRatio=p.h?(p.foot-p.y)/p.h:1,oldW=p.w,oldH=p.h,oldX=p.x,oldY=p.y;
   if(spec?.size){p.w=spec.size[0];p.h=spec.size[1];}
   if(spec?.contact)p.contact=spec.contact;
   if(p.id==='gateGuards'&&!p.contact)p.contact=[.5,.94,.3,.10];
   p.x=target[0]-p.w/2;p.y=target[1]-originalFootRatio*p.h;p.foot=target[1];p.patch=false;
   p.expansionOffset=[p.x-oldX,p.y-oldY];p.expansionScale=(data(key).worldWidth||1536)/data(key).size[0];
   if(p.parent&&oldW&&oldH)p.expansionParent=p.parent;
  }
 }
 function setSites(key,a,old){
  const d=data(key),s=surface(key),book=REGION_OBJECT_HOTSPOTS[key]||{};
  for(const site of a.sites){
   const node=site.node,at=a.nodes[node],pick=d.picks?.[node],before=old.nodes[node]||at;
   let hits;
   if(key==='sanctum'&&(node==='core'||node==='east')&&old.assemblyDelta){
    hits=(book[node]||[]).map(h=>copyHit(h,...old.assemblyDelta));
    if(node==='core')hits=hits.map(h=>({...h,approach:at}));
   }else if(pick){
    const b=pick.box.map(v=>v*s.s),center=[(b[0]+b[2])/2,b[1]];
    hits=[{polygon:s.bounds[node],ink:pick.outline,approach:pick.approach?point(key,pick.approach):at,label:pick.label?point(key,pick.label):center,effectPosition:pick.effect?point(key,pick.effect):[(b[0]+b[2])/2,(b[1]+b[3])/2]}];
   }else{
    hits=(book[node]||site.hits||[]).map(h=>copyHit(h,at[0]-before[0],at[1]-before[1]));
    if(!hits.length)hits=[{approach:at,label:at,polygon:[[at[0]-12,at[1]-6],[at[0]+12,at[1]-6],[at[0]+12,at[1]+6],[at[0]-12,at[1]+6]]}];
    hits=hits.map(h=>({...h,approach:at}));
   }
   book[node]=hits;delete site.hits;site.labelPosition=hits[0]?.label;
  }
  REGION_OBJECT_HOTSPOTS[key]=book;
 }
 function install(){
  if(installed||!enabled)return;installed=true;
  for(const [key,d] of Object.entries(registry())){
   const a=REGION_MAPS.areas[key];if(!a)throw Error('不能以大型圖建立未核准章節：'+key);
   validate(key,d,a);
   const old={nodes:Object.fromEntries(Object.entries(a.nodes).map(([k,p])=>[k,p.slice()])),image:a.image};snapshots.set(key,old);
   a.image=d.image;a.nodes=Object.fromEntries(Object.entries(d.points).map(([k,p])=>[k,point(key,p)]));a.start=d.start||a.start;a.edges=[];
   for(const site of a.sites)if(d.siteNames?.[site.node])site.name=d.siteNames[site.node];
   if(d.purpose)a.purpose=d.purpose;
   a.fx={...a.fx,leaves:[],water:[]};
   const profile=SceneActorScale.profiles[key];Object.assign(profile,{top:d.worldWidth*.08,bottom:d.worldWidth*d.size[1]/d.size[0]*.95,far:d.actorHeight||75,near:d.actorHeight||75});
   const ambient=ChapterFields.ambient[key]||{};
   for(const k of Object.keys(ambient))delete ambient[k];
   ambient.people=(d.residents||[]).map((r,i)=>({kind:r.kind??i%3,route:(r.route||r).map(p=>point(key,p)),pace:r.pace||.4,wait:r.wait||5+i*2}));
   migrateProps(key,a,old);setSites(key,a,old);
   if(key==='entrance'&&d.rescueRoute)MINE_DUNGEON.areas.daylight.rescueTransfer.points=d.rescueRoute.map(p=>point(key,p));
   audit.push({area:key,nodes:Object.keys(a.nodes),world:[d.worldWidth,d.worldWidth*d.size[1]/d.size[0]],props:(WORLD_PROP_CATALOG['c1:'+key]?.props||[]).map(p=>({id:p.id,foot:[p.x+p.w/2,p.foot],size:[p.w,p.h]}))});
  }
  const originalSurface=ChapterFields.surface;
  ChapterFields.surface=key=>has(key)?surface(key):originalSurface(key);
  const originalObstacles=MineDepths.obstacles;
  MineDepths.obstacles=(key,state)=>{
   if(!has(key))return originalObstacles(key,state);
   const raw=key==='entrance'?(WORLD_PROP_CATALOG['c1:'+key]?.props||[]).filter(p=>p.contact&&(!p.available||p.available())).map(p=>PropDepth.contact(p)):originalObstacles(key,state);
   // Static survey masks already sample the hero's whole footprint. Dynamic story props need the same clearance.
   return raw.map(([x,y,rx,ry])=>[x,y,rx+8,ry+3.7]);
  };
 }
 async function image(src){
  const entry=Object.entries(registry()).find(([key,d])=>has(key)&&d.image===src);if(!entry)return null;
  const [key,d]=entry;if(!d.tiles)return null;
  if(atlases.has(src)){const value=atlases.get(src);atlases.delete(src);atlases.set(src,value);return value;}
  const pending=Promise.all(d.tiles.map(async tile=>{const im=new window.ErionPublishedImage();im.src=tile.src;await im.decode();return{tile,im};})).then(parts=>{
   const canvas=Object.assign(document.createElement('canvas'),{width:d.size[0],height:d.size[1]}),g=canvas.getContext('2d');
   for(const {tile,im}of parts){const r=tile.rect||[tile.x||0,tile.y||0,im.width,im.height];g.drawImage(im,...r);}
   // The copied pixels are now owned by the atlas. Do not retain four decoded tile Images.
   parts.length=0;return canvas;
  }).catch(error=>{atlases.delete(src);throw error;});atlases.set(src,pending);
  // Evict references, never resize/clear a canvas that the active scene may still be drawing.
  while(atlases.size>2)atlases.delete(atlases.keys().next().value);
  return pending;
 }
 const hooks=key=>has(key)?window.ChapterExpansionInteractions?.forArea?.(key)||window.ChapterExpansionInteractions?.[key]:null;
 const sites=key=>hooks(key)?.sites?.()||[];
 return {enabled,has,data,point,surface,install,image,actorFoot,actorDepth,relocate,hooks,sites,audit:()=>audit,old:key=>snapshots.get(key),cacheAudit:()=>({surfaceCount:surfaces.size,atlasCount:atlases.size,atlasKeys:[...atlases.keys()],retainedAtlasRGBABytes:[...atlases.keys()].reduce((sum,src)=>{const d=Object.values(registry()).find(v=>v.image===src);return sum+(d?d.size[0]*d.size[1]*4:0);},0)})};
})();
