/* C1 preview: continuous casts against authored ground-projected edges, preserving original tangential solver. */
(()=>{'use strict';
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1],norm=a=>Math.hypot(...a),eps=1e-9;
 const activeData=d=>!!(d.expanded||(window.LargeVillageEnabled&&d===window.LargeVillageSurvey));
 function capsule(a,b,edge,foot=[8,3.68]){
  const radius=edge.radius||0,rx=Math.max(1e-5,foot[0]+radius),ry=Math.max(1e-5,foot[1]+radius);
  const p=[a[0]/rx,a[1]/ry],v=[(b[0]-a[0])/rx,(b[1]-a[1])/ry],q=[edge.a[0]/rx,edge.a[1]/ry],r=[edge.b[0]/rx,edge.b[1]/ry],line=[r[0]-q[0],r[1]-q[1]],length=norm(line),u=length>eps?line.map(x=>x/length):[1,0],n=[-u[1],u[0]],offset=[p[0]-q[0],p[1]-q[1]],along=Math.max(0,Math.min(length,dot(offset,u))),closest=[q[0]+u[0]*along,q[1]+u[1]*along],gap=[p[0]-closest[0],p[1]-closest[1]],A=dot(v,v);
  if(A<eps)return null;
  const contact=(t,centre)=>{const hit=[p[0]+v[0]*t,p[1]+v[1]*t],g=[(hit[0]-centre[0])/rx,(hit[1]-centre[1])/ry],m=norm(g),normal=m>eps?g.map(x=>x/m):[-v[0],-v[1]].map(x=>x/(norm(v)||1));return{t,point:[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],safe:a.slice(),normal,id:edge.id,kind:'foot-edge'};};
  if(dot(gap,gap)<=1+eps){const hit=contact(0,closest);return dot([b[0]-a[0],b[1]-a[1]],hit.normal)<-eps?hit:null;}
  const hits=[];
  const side=dot(offset,n),speed=dot(v,n);if(Math.abs(speed)>eps&&length>eps)for(const sign of [-1,1]){const t=(sign-side)/speed;if(t<0||t>1)continue;const projection=dot([offset[0]+v[0]*t,offset[1]+v[1]*t],u);if(projection>=0&&projection<=length)hits.push(contact(t,[q[0]+u[0]*projection,q[1]+u[1]*projection]));}
  for(const end of [q,r]){const o=[p[0]-end[0],p[1]-end[1]],B=dot(o,v),C=dot(o,o)-1,D=B*B-A*C;if(D<0)continue;const t=(-B-Math.sqrt(D))/A;if(t>=0&&t<=1)hits.push(contact(t,end));}
  return hits.filter(h=>dot([b[0]-a[0],b[1]-a[1]],h.normal)<eps).sort((a,b)=>a.t-b.t)[0]||null;
 }
 function applicable(edge,meta){if(!meta)return !edge.surfaces?.length&&!edge.elevation;if(edge.surfaces?.length&&!edge.surfaces.includes(meta.id))return false;if(edge.elevation&&(meta.z<edge.elevation[0]-1e-4||meta.z>edge.elevation[1]+1e-4))return false;return true;}
 function broad(edge,a,b,foot){const r=edge.radius||0;return Math.max(a[0],b[0])+foot[0]+r>=Math.min(edge.a[0],edge.b[0])&&Math.min(a[0],b[0])-foot[0]-r<=Math.max(edge.a[0],edge.b[0])&&Math.max(a[1],b[1])+foot[1]+r>=Math.min(edge.a[1],edge.b[1])&&Math.min(a[1],b[1])-foot[1]-r<=Math.max(edge.a[1],edge.b[1]);}
 function occupied(edge,p,foot){const rx=Math.max(1e-5,foot[0]+(edge.radius||0)),ry=Math.max(1e-5,foot[1]+(edge.radius||0)),a=[(p[0]-edge.a[0])/rx,(p[1]-edge.a[1])/ry],v=[(edge.b[0]-edge.a[0])/rx,(edge.b[1]-edge.a[1])/ry],t=Math.max(0,Math.min(1,dot(a,v)/(dot(v,v)||1)));return (a[0]-t*v[0])**2+(a[1]-t*v[1])**2<=1;}
 function castEdges(edges,a,b,foot,meta=()=>null){let nearest=null;const origin=meta(...a);for(const edge of edges){if(!broad(edge,a,b,foot))continue;const hit=capsule(a,b,edge,foot);if(!hit)continue;const receiver=meta(...hit.point)||origin;if(!applicable(edge,receiver)&&!applicable(edge,origin))continue;if(!nearest||hit.t<nearest.t)nearest=hit;}return nearest;}
 function bindSurface(surface){if(!activeData(surface.data))return surface;const d=surface.data,s=surface.s,edges=(d.footEdges||[]).map(e=>({...e,a:e.a.map(x=>x*s),b:e.b.map(x=>x*s),radius:(e.radius||0)*s}));
  const footprint=y=>{const r=(d.foot?d.foot(y/s):8/s)*s;return[r,r*.46];},oldWalk=surface.walk;
  surface.walk=(x,y)=>{if(!oldWalk(x,y))return false;const p=[x,y],foot=footprint(y),at=surface.meta(x,y);return !edges.some(e=>broad(e,p,p,foot)&&applicable(e,at)&&occupied(e,p,foot));};
  surface.strictCast=(a,b)=>castEdges(edges,a,b,footprint(a[1]),surface.meta);
  surface.strictDiagnostics=()=>({version:'strict-c1-1',edges:edges.map(e=>({id:e.id,a:e.a,b:e.b,radius:e.radius,surfaces:e.surfaces,elevation:e.elevation})),unlayeredEdges:edges.filter(e=>!e.surfaces?.length&&!e.elevation).map(e=>e.id),bridgeVoids:d.bridgeVoids||[],heroFootWorld:(d.foot?d.foot(0):8/s)*s});return surface;
 }
 function create(options){const castBase=options.castSolid,edges=options.edges||[],foot=options.foot||[8,3.68],meta=options.meta||(()=>null),cast=(a,b)=>{const one=castBase?.(a,b),two=castEdges(edges,a,b,foot,meta);return one&&two?(one.t<two.t?one:two):one||two;};
  const m=MapMotion.create({...options,skin:1,castSolid:cast}),rawMove=m.move;
  m.move=(a,d,extra={})=>{const result=rawMove(a,d,{...extra,skin:extra.skin??1});for(const hit of result.contacts||[])window.StrictMapDebug?.trace?.({...hit,from:a,delta:d});return result;};
  const clear=m.clear;m.clear=(a,b)=>{const hit=cast(a,b);return !(hit&&hit.t<=1)&&clear(a,b);};m.strict={version:'strict-c1-1',skin:1,foot,edgeCount:edges.length};return m;
 }
 window.StrictFootprintMotion={version:'strict-c1-1',create,capsule,castEdges,occupied,bindSurface,activeData};
})();
