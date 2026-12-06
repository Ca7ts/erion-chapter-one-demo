/* Candidate geometry only. Master coordinates are surveyed on new paintings, never old-map enlargement. */
window.ChapterExpansionSurveys=window.ChapterExpansionSurveys||{};
window.ChapterSurveyAuthoring=(()=>{
 const P=a=>a.map(n=>n*2), D=s=>s.replace(/-?\d+(?:\.\d+)?/g,n=>Number(n)*2);
 const polygon=ps=>'M'+ps.map(p=>p.join(' ')).join(' L')+'Z';
 const ellipse=(x,y,rx,ry)=>{const k=.55228475;return `M${x-rx} ${y} C${x-rx} ${y-ry*k} ${x-rx*k} ${y-ry} ${x} ${y-ry} C${x+rx*k} ${y-ry} ${x+rx} ${y-ry*k} ${x+rx} ${y} C${x+rx} ${y+ry*k} ${x+rx*k} ${y+ry} ${x} ${y+ry} C${x-rx*k} ${y+ry} ${x-rx} ${y+ry*k} ${x-rx} ${y}Z`;};
 const box=s=>{const a=s.match(/-?\d+(?:\.\d+)?/g).map(Number),x=a.filter((_,i)=>!(i%2)),y=a.filter((_,i)=>i%2);return [Math.max(0,Math.min(...x)-2),Math.max(0,Math.min(...y)-2),Math.min(1536,Math.max(...x)+2),Math.min(1024,Math.max(...y)+2)];};
 function make(id,c){
  const width=c.worldWidth||1720.32, shapes=c.shapes||[], blocks=shapes.filter(r=>r[1]).map(r=>[r[0],D(r[1])]);
  const depth=shapes.filter(r=>r[2]).map(r=>({id:r[0],path:D(r[2]),box:P(r[5]||box(r[2])),base:r[3]*2,pivot:r[4]?.map(P),leaves:!!r[6]}));
  const points=Object.fromEntries(Object.entries(c.points).map(([k,p])=>[k,P(p)]));
  const picks=Object.fromEntries(Object.entries(c.picks||{}).map(([k,v])=>[k,{path:D(v.path||v),box:P(v.box||box(v.path||v)),...(v.approach?{approach:P(v.approach)}:{})}]));
  const storyActors=Object.fromEntries(Object.entries(c.storyActors||{}).map(([k,v])=>[k,Array.isArray(v)?v.map(a=>({...a,at:P(a.at),...(a.depth?{depth:P(a.depth)}:{})})):({...v,...(v.at?{at:P(v.at)}:{}),...(v.depth?{depth:P(v.depth)}:{})})]));
  const flights=(xs=[])=>xs.map(f=>({...f,lo:f.lo||0,lines:f.lines.map(P)}));
  return {size:[3072,2048],worldWidth:width,actorHeight:75,foot:()=>8*3072/width,cameraScale:c.cameraScale||1,image:'/large-map-assets/maps/chapter-expanded/'+id+'/native-atlas',tiles:['nw','ne','sw','se'].map((k,i)=>({src:'/large-map-assets/maps/chapter-expanded/'+id+'/'+k+'-v2.png',x:i%2*1536,y:Math.floor(i/2)*1024})),floors:c.floors.map(f=>({...f,paths:f.paths.map(D)})),stairs:flights(c.stairs),bridges:flights(c.bridges),blocks,depth,picks,points,storyActors,start:c.start,purpose:c.purpose,rescueRoute:c.rescueRoute?.map(P),water:c.water?{...c.water,path:D(c.water.path)}:undefined,exploration:(c.exploration||[]).map(x=>({...x,polygon:x.polygon.map(P),approach:P(x.approach),...(x.panelRect?{panelRect:P(x.panelRect)}:{}),...(x.foot?{foot:P(x.foot)}:{}),...(x.material?{material:{...x.material,rect:P(x.material.rect)}}:{}),...(x.barrier?{barrier:P(x.barrier)}:{}),...(x.outcome?{outcome:{...x.outcome,...(x.outcome.park?{park:P(x.outcome.park)}:{}),...(x.outcome.path?{path:x.outcome.path.map(P)}:{})}}:{})})),review:'test-only',geometryRevision:1};
 }
 return {P,D,polygon,ellipse,box,make};
})();
