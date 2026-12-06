import {ViewRenderer,calibrateWorkScene,workSceneLayout,propPoint,drawWorkEffects,
  loadWorkPropsManifest,loadWorkPropImages} from './assets/runtime.mjs?v=a5e6bf48df7cbeb4';
import {decorateMillLayout} from './native-mill.mjs?v=a5e6bf48df7cbeb4';
import {decorateHerbLayout,drawNativeHerbEffects} from './native-herbs.mjs?v=a5e6bf48df7cbeb4';

const finite=n=>Number.isFinite(n),copy=p=>({x:p.x,y:p.y});
const ellipse=(x,y,rx,ry,n=10)=>Array.from({length:n},(_,i)=>[x+rx*Math.cos(i*2*Math.PI/n),y+ry*Math.sin(i*2*Math.PI/n)]);
// Foot surfaces measured in the approved prop's own UV rectangle. The table
// tops, flowers and well uprights are visual height, never full-image walls.
// Each table leg remains a separate footprint; gaps between legs stay open.
export const WORK_PROP_FOOTPRINTS=Object.freeze({
  well:[[[.08,.86],[.17,.94],[.36,.985],[.66,.985],[.89,.93],[.955,.85],[.79,.79],[.23,.79]]],
  anvil:[ellipse(.46,.93,.29,.062)],
  'dry-rack':[ellipse(.075,.76,.034,.022),ellipse(.238,.96,.045,.025),ellipse(.718,.57,.032,.023),ellipse(.904,.735,.04,.026)],
  planter:[ellipse(.102,.803,.043,.027),ellipse(.315,.957,.055,.029),ellipse(.91,.775,.052,.026)],
  'mill-base':[ellipse(.086,.835,.056,.035),ellipse(.65,.951,.064,.035),ellipse(.939,.759,.048,.03),ellipse(.384,.887,.173,.047)],
  'seed-pouch':[ellipse(.245,.79,.23,.085),ellipse(.713,.886,.268,.094)]
});
const bounds=points=>points.length?{minX:Math.min(...points.map(p=>p.x)),minY:Math.min(...points.map(p=>p.y)),maxX:Math.max(...points.map(p=>p.x)),maxY:Math.max(...points.map(p=>p.y))}:null;
const corners=p=>[[0,0],[1,0],[1,1],[0,1]].map(uv=>propPoint(p,uv));
const world=(s,p)=>({x:s.origin.x+p.x*s.scale,y:s.origin.y+p.y*s.scale});
const local=(s,p)=>({x:(p.x-s.origin.x)/s.scale,y:(p.y-s.origin.y)/s.scale});
const isActorShown=s=>s.actorVisible!==false&&!s.hideActor;
const isActive=s=>s.active!==false&&isActorShown(s);
const propSource=p=>p.sourceId||p.id;
const groupName=p=>p.id==='well-front-rim'||p.id==='bucket'&&p.motion==='well-bucket'?'well':p.id==='mill-runner'?'mill-base':p.id;
const NATIVE_DYNAMIC_PROPS=new Set(['bucket','ewer','hammer','herb-bundle']);
const smooth01=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
const polygonContains=(p,polygon)=>{let inside=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
  const a=polygon[i],b=polygon[j],ax=a.x??a[0],ay=a.y??a[1],bx=b.x??b[0],by=b.y??b[1];
  if((ay>p.y)!==(by>p.y)&&p.x<(bx-ax)*(p.y-ay)/(by-ay)+ax)inside=!inside;
}return inside;};

class GameWorkViewRenderer extends ViewRenderer {
  texture(image,unit){
    const gl=this.gl,mask=unit===gl.TEXTURE1,w=image.naturalWidth||image.width,h=image.naturalHeight||image.height,max=gl.getParameter(gl.MAX_TEXTURE_SIZE);
    if(w>max||h>max)throw Error('Work character texture exceeds GPU limit');
    const texture=gl.createTexture();gl.activeTexture(unit);gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!mask);
    // Ownership R and cloth-coverage G both remain full-resolution and exact.
    // The walking adapter's R-only LUMINANCE optimization must not be reused.
    const ratio=mask?1:Math.min(1,1536/Math.max(w,h));
    if(ratio<1){const c=document.createElement('canvas');c.width=Math.round(w*ratio);c.height=Math.round(h*ratio);const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(image,0,0,c.width,c.height);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);c.width=c.height=1;}
    else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,mask?gl.NEAREST:gl.LINEAR);
    for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
    return texture;
  }
}

export class GameWorkSkin {
  constructor({count=7,density=2}={}){
    this.count=count;this.density=density;this.cellW=384;this.cellH=448;this.bottom=382;
    this.canvas=document.createElement('canvas');this.renderer=new GameWorkViewRenderer(this.canvas);this.renderer.maxResidentViews=4;this.gl=this.renderer.gl;
    const max=this.gl.getParameter(this.gl.MAX_RENDERBUFFER_SIZE);this.columns=Math.min(count,Math.max(1,Math.floor(max/this.cellW)));
    this.canvas.width=this.columns*this.cellW;this.canvas.height=Math.ceil(count/this.columns)*this.cellH;
    if(this.canvas.height>max)throw Error('Work sprite atlas exceeds renderbuffer size');
    this.calibrations=new WeakMap();this.records=new Map();this.manifest=null;this.images=new Map();
    this.metrics={renders:0,visibleActors:0,actorDraws:0,propDraws:0,contextLosses:0,maxRenderMs:0};
    this.canvas.addEventListener('webglcontextlost',()=>{this.metrics.contextLosses++;});
  }
  async loadProps(){this.manifest=await loadWorkPropsManifest();this.images=await loadWorkPropImages(this.manifest);return this.manifest;}
  normalize(station){
    const s={...station,actionId:station.actionId||station.action,scale:station.scale??1,origin:station.origin||{x:0,y:0}};
    if(!s.id||!s.cycle||!s.rig||!finite(s.scale)||s.scale<=0||!finite(s.origin.x)||!finite(s.origin.y))throw Error('Invalid work station');
    return s;
  }
  layout(station){
    if(!this.manifest)throw Error('Call GameWorkSkin.loadProps before rendering stations');
    const s=this.normalize(station);let cal=this.calibrations.get(s.cycle);
    if(!cal){cal=calibrateWorkScene(s.cycle,this.manifest,s.actionId);this.calibrations.set(s.cycle,cal);}
    const layout=workSceneLayout(s.cycle,this.manifest,s.actionId,cal);
    if(s.actionId==='carry-water'){
      // The old rear-centre tabletop contact put the near table leg inside
      // the worker's 8px foot circle. Place the unchanged bucket on the real
      // left-front tabletop area instead; move each whole table rigidly.
      // Keep the two supports fixed as the moving hand changes its angle.
      const bucket=layout.props.find(p=>p.id==='bucket'),contactUV=[.30,.32];
      if(bucket)for(const id of ['carry-source-table','dry-rack']){
        const support=layout.props.find(p=>p.id===id);if(!support)continue;
        const sample=id==='carry-source-table'?cal.samples[0]:(cal.destination||cal.samples[.9]);
        const bottom=propPoint({...bucket,position:sample.tool.position,angle:id==='carry-source-table'?(sample.tool.angle||0):0},[.5,.98]);
        const at=propPoint(support,contactUV);
        support.position={x:support.position.x+bottom.x-at.x,y:support.position.y+bottom.y-at.y};
      }
    }
    if(s.existingWell&&s.actionId==='draw-water'){
      const well=s.existingWell;
      if(!well.pulley||!well.bucketTop||!finite(well.footY))throw Error('Existing well requires world pulley, bucketTop and footY');
      layout.props=layout.props.filter(p=>!['well','well-front-rim'].includes(p.id)&&(p.id!=='bucket'||isActive(s)));
      layout.anchors['well-pulley']=local(s,well.pulley);
      const bucket=layout.props.find(p=>p.id==='bucket');
      if(bucket){const top=local(s,well.bucketTop);bucket.position={x:top.x,y:top.y-(s.cycle.tool.haul?.totalLift||0)};
        if(well.openingPolygon)bucket.clipWorldPolygon=well.openingPolygon;
        layout.anchors['bucket-handle']=propPoint(bucket,[.5,.035]);}
    }
    if(s.sceneBinding?.mode==='existing')this.applyNativeBinding(s,cal,layout);
    if(s.sceneBinding?.mode==='existing'){
      if(s.actionId==='draw-water'){layout.props=[];layout.effects=[];}
      decorateMillLayout(layout,s);decorateHerbLayout(s,cal,layout);
    }
    if(s.hiddenPropIds?.length){const hidden=new Set(s.hiddenPropIds);layout.props=layout.props.filter(p=>!hidden.has(p.id));}
    return {s,cal,layout};
  }
  applyNativeBinding(s,cal,layout){
    const binding=s.sceneBinding,provided=binding.anchors||{},errors=[];
    const hidden=new Set([...(s.hiddenPropIds||[]),...(binding.hiddenPropIds||[])]);
    layout.props=layout.props.filter(p=>NATIVE_DYNAMIC_PROPS.has(p.id)&&!hidden.has(p.id));
    layout.nativeBinding={nativeId:binding.nativeId||null,mode:'existing',footY:binding.footY,errors};
    if(!binding.nativeId)errors.push('missing-native-id');
    if(!finite(binding.footY))errors.push('missing-native-foot-y');
    // Only scene-owned target points may replace targets. Emitter/contact
    // sources remain calculated from the actual held prop or hand.
    const targets=['well-pulley','anvil-contact','soil-target','seed-landing','herb-placement','herb-resting','mill-pivot','mill-handle','mill-outlet','grain-bowl'];
    for(const name of targets){const p=provided[name];if(p&&finite(p.x)&&finite(p.y))layout.anchors[name]=local(s,p);}
    const need=name=>{const p=provided[name],ok=!!p&&finite(p.x)&&finite(p.y);if(!ok)errors.push('missing-anchor:'+name);return ok;};
    if(s.actionId==='draw-water'){
      const bucket=layout.props.find(p=>p.id==='bucket'),good=need('well-pulley')&&need(bucket?'bucket-start':'bucket-handle');
      layout.anchors['rope-hand']=s.cycle.hands.L.palm;
      if(bucket&&good){const p=local(s,provided['bucket-start']);bucket.position={x:p.x,y:p.y-(s.cycle.tool.haul?.totalLift||0)};
        bucket.clipWorldPolygon=binding.openingPolygon||null;layout.anchors['bucket-handle']=propPoint(bucket,[.5,.035]);layout.anchors['rope-hand']=s.cycle.hands.L.palm;}
      else if(!bucket&&good)layout.anchors['bucket-handle']=local(s,provided['bucket-handle']);
      layout.nativeBinding.bucketAnimated=!!bucket&&good;
      if(!good||!isActive(s)){layout.props=layout.props.filter(p=>p.id!=='bucket');layout.effects=layout.effects.filter(f=>f.type!=='rope');}
    }
    if(s.actionId==='forge'){
      const good=need('anvil-contact'),actual=world(s,layout.anchors['hammer-face']);
      if(good&&s.cycle.tool.contact&&Math.hypot(actual.x-provided['anvil-contact'].x,actual.y-provided['anvil-contact'].y)>(binding.maxContactError??1))errors.push('hammer-face-misses-native-anvil');
      if(!good||errors.includes('hammer-face-misses-native-anvil'))layout.effects=layout.effects.filter(f=>f.type!=='sparks');
    }
    if(s.actionId==='water-flowers'&&!need('soil-target'))layout.effects=layout.effects.filter(f=>f.type!=='water-stream');
    if(s.actionId==='sow'){
      if(need('seed-landing')){for(const fx of layout.effects)if(fx.type==='seeds')fx.target='seed-landing';}
      else layout.effects=layout.effects.filter(f=>f.type!=='seeds');
    }
    if(s.actionId==='mill'){
      need('mill-pivot');need('mill-handle');
      if(!provided['mill-outlet']||!provided['grain-bowl'])layout.effects=layout.effects.filter(f=>f.type!=='grain');
    }
    if(s.actionId==='dry-herbs'){
      need('herb-placement');const herb=layout.props.find(p=>p.id==='herb-bundle'),rest=provided['herb-resting'];
      if(herb&&rest&&s.cycle.phase>=.62){
        if(!cal.nativeHerbRest){const saved=s.cycle.time;try{s.cycle.setPhase(.72);const p=workSceneLayout(s.cycle,this.manifest,s.actionId,cal).props.find(v=>v.id==='herb-bundle');cal.nativeHerbRest=propPoint(p,[.48,.82]);}finally{s.cycle.setTime(saved);}}
        const target=local(s,rest),u=smooth01((s.cycle.phase-.62)/.10);
        herb.position={x:herb.position.x+(target.x-cal.nativeHerbRest.x)*u,y:herb.position.y+(target.y-cal.nativeHerbRest.y)*u};
      }
    }
  }
  measureContacts(station){
    const {s,cal}=this.layout(station),saved=s.cycle.time,nodes={},angles={};
    const add=(name,p,phase)=>{if(p&&finite(p.x)&&finite(p.y))nodes[name]={phase,local:copy(p),world:world(s,p)};};
    const sample=(q,fn)=>{s.cycle.setPhase(q);const raw=workSceneLayout(s.cycle,this.manifest,s.actionId,cal);fn(raw,q);};
    try{
      sample(0,(raw,q)=>{add('actor-start',s.cycle.actor,q);add('hand-start',s.cycle.hands.L.palm,q);
        const bucket=raw.props.find(p=>p.id==='bucket'),hidden=[...(s.hiddenPropIds||[]),...(s.sceneBinding?.hiddenPropIds||[])];if(bucket&&!hidden.includes('bucket'))add('source-bucket-bottom',propPoint(bucket,[.5,.98]),q);
        if(s.actionId==='mill'){add('mill-pivot',s.cycle.tool.pivot,q);add('mill-handle',s.cycle.hands.L.palm,q);}
      });
      if(s.actionId==='forge')sample(.53,(raw,q)=>{add('anvil-contact',raw.anchors['hammer-face'],q);const p=raw.props.find(v=>v.id==='hammer');angles.hammerFace=p.angle;});
      if(s.actionId==='water-flowers')sample(.62,(raw,q)=>add('prop-spout',raw.anchors['prop-spout'],q));
      if(s.actionId==='sow')sample(.62,(raw,q)=>add('seed-emitter',s.cycle.hands.L.palm,q));
      if(s.actionId==='dry-herbs'){
        const placed=s.cycle.nativeHerb?.releasePhase??(s.cycle.nativeHerb ? .76 : .62);
        sample(placed,(_raw,q)=>{const raw=this.layout(s).layout;add('herb-placement',propPoint(raw.props.find(p=>p.id==='herb-bundle'),[.48,.82]),q);});
        sample(s.cycle.nativeHerb ? .90 : .72,(_raw,q)=>{const raw=this.layout(s).layout,herb=raw.props.find(p=>p.id==='herb-bundle');add('herb-resting',propPoint(herb,[.48,.82]),q);angles.herb=herb.angle;});
      }
      if(s.actionId==='carry-water'&&![...(s.hiddenPropIds||[]),...(s.sceneBinding?.hiddenPropIds||[])].includes('bucket')){
        s.cycle.setTime(s.cycle.lowerEnd+.1);const raw=workSceneLayout(s.cycle,this.manifest,s.actionId,cal),bucket=raw.props.find(p=>p.id==='bucket');
        add('destination-bucket-bottom',propPoint(bucket,[.5,.98]),s.cycle.phase);add('actor-destination',s.cycle.actor,s.cycle.phase);
      }
    }finally{s.cycle.setTime(saved);}
    const binding=s.sceneBinding,native=binding?.anchors||{},errors=[],delta={};
    for(const [name,p]of Object.entries(nodes)){const target=native[name];if(target){delta[name]={x:p.world.x-target.x,y:p.world.y-target.y,distance:Math.hypot(p.world.x-target.x,p.world.y-target.y)};if(delta[name].distance>(binding.maxContactError??1))errors.push('contact-error:'+name);}}
    let herbSurface=null;
    if(s.actionId==='dry-herbs'&&binding?.surfacePolygon?.length){
      try{s.cycle.setPhase(s.cycle.nativeHerb ? .90 : .72);const {layout}=this.layout(s),herb=layout.props.find(p=>p.id==='herb-bundle'),image=this.images.get(herb.src),rect=herb.sourceRect;
        const c=document.createElement('canvas');c.width=48;c.height=48;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(image,...rect,0,0,48,48);const pixels=g.getImageData(0,0,48,48).data;let total=0,inside=0;
        for(let y=0;y<48;y++)for(let x=0;x<48;x++)if(pixels[(y*48+x)*4+3]>128){total++;if(polygonContains(world(s,propPoint(herb,[(x+.5)/48,(y+.5)/48])),binding.surfacePolygon))inside++;}
        herbSurface={opaqueSamples:total,samplesInside:inside,coverage:total?inside/total:0};if(inside<total)errors.push('released-herbs-outside-native-surface');
      }finally{s.cycle.setTime(saved);}
    }
    return {coordinateSpace:'game-world',nativeId:binding?.nativeId||null,action:s.actionId,nodes,angles,nativeAnchors:native,delta,herbSurface,errors,cycleTimePreserved:s.cycle.time===saved};
  }
  geometry(station){
    const {s,cal,layout}=this.layout(station),colliders=[],visual=[];
    for(const p of layout.props){
      visual.push(...corners(p).map(v=>world(s,v)));
      const regions=s.sceneBinding?.mode==='existing'?null:WORK_PROP_FOOTPRINTS[propSource(p)];if(!regions)continue;
      const footPoints=regions.flat().map(uv=>propPoint(p,uv)),footY=Math.max(...footPoints.map(v=>world(s,v).y));
      regions.forEach((region,i)=>colliders.push({id:s.id+':'+p.id+':foot:'+i,kind:'polygon',points:region.map(uv=>{const v=world(s,propPoint(p,uv));return[v.x,v.y];}),footY,sourceProp:p.id}));
    }
    const a=world(s,s.cycle.actor),r=s.footRadius??8;
    visual.push({x:a.x-49*s.scale,y:a.y-144*s.scale},{x:a.x+49*s.scale,y:a.y+7*s.scale});
    const groundPoints=colliders.flatMap(c=>c.points.map(([x,y])=>({x,y})));
    const transport=s.cycle.transport?{start:world(s,cal.samples[0].actor),end:world(s,(cal.destination||cal.samples[.9]).actor)}:null;
    return {coordinateSpace:'game-world',nativeId:s.sceneBinding?.nativeId||null,nativeCollisionReused:s.sceneBinding?.mode==='existing',actor:{id:s.id,x:a.x,y:a.y,radius:r,visible:isActorShown(s)},colliders,
      visualBounds:bounds(visual),groundRange:bounds(groundPoints),transportRange:transport};
  }
  render(stations,visible=null){
    if(stations.length>this.count)throw Error('Work station atlas capacity exceeded');
    const t=performance.now(),gl=this.gl;if(gl.isContextLost())throw Error('Work renderer context lost');
    gl.disable(gl.SCISSOR_TEST);this.renderer.clear();this.records.clear();let drawn=0;
    for(let i=0;i<stations.length;i++){
      const {s,cal,layout}=this.layout(stations[i]),shown=visible?visible[i]!==false:true;
      const x=i%this.columns*this.cellW,y=Math.floor(i/this.columns)*this.cellH;
      const record={s,cal,layout,index:i,cell:{x,y},visible:shown};this.records.set(s.id,record);
      if(!shown||!isActorShown(s)||(s.cycle.opacity??1)<=0)continue;
      gl.enable(gl.SCISSOR_TEST);gl.scissor(x,this.canvas.height-y-this.cellH,this.cellW,this.cellH);
      this.renderer.render(s.rig,s.cycle,{x:x+this.cellW/2,y:y+this.bottom,zoom:this.density,clear:false});drawn++;
    }
    gl.disable(gl.SCISSOR_TEST);this.metrics.renders++;this.metrics.visibleActors=drawn;this.metrics.maxRenderMs=Math.max(this.metrics.maxRenderMs,performance.now()-t);
    return this;
  }
  drawProp(g,p,s){
    const image=this.images.get(p.src);if(!image)return;
    const at=world(s,p.position),w=p.width*s.scale,h=p.height*s.scale,anchor=p.anchor;
    g.save();if(p.clipWorldPolygon?.length){g.beginPath();p.clipWorldPolygon.forEach((q,i)=>{const x=Array.isArray(q)?q[0]:q.x,y=Array.isArray(q)?q[1]:q.y;i?g.lineTo(x,y):g.moveTo(x,y);});g.closePath();g.clip();}
    g.translate(at.x,at.y);g.scale(1,p.squashY??1);g.rotate(p.angle||0);
    if(p.planeAngle){const c=p.planeCompression||.55;g.scale(1,c);g.rotate(p.planeAngle);g.scale(1,1/c);}
    g.scale(p.flipX?-1:1,1);if(p.clipUV){const r=p.clipUV;g.beginPath();g.rect((r[0]-anchor[0])*w,(r[1]-anchor[1])*h,r[2]*w,r[3]*h);g.clip();}
    g.globalAlpha*=p.opacity??1;
    if(p.sourceRect)g.drawImage(image,...p.sourceRect,-anchor[0]*w,-anchor[1]*h,w,h);else g.drawImage(image,-anchor[0]*w,-anchor[1]*h,w,h);
    if(p.waterLevel){g.save();g.beginPath();g.ellipse((.5-anchor[0])*w,(.425-anchor[1])*h,w*.365,h*.060,0,0,Math.PI*2);g.clip();g.fillStyle='rgba(58,86,80,.58)';g.fill();g.strokeStyle='rgba(183,208,187,.32)';g.lineWidth=.7*s.scale;g.beginPath();g.ellipse((.5-anchor[0])*w,(.425-anchor[1])*h,w*(.17+.035*Math.sin(s.cycle.time*3)),h*.022,0,0,Math.PI*2);g.stroke();g.restore();}
    g.restore();this.metrics.propDraws++;
  }
  drawEffects(g,record,effects){if(!isActive(record.s))return;if(drawNativeHerbEffects(g,record))return;if(!effects.length)return;drawWorkEffects(g,record.s.cycle,effects,p=>world(record.s,p),record.s.scale,record.layout.anchors);}
  attached(record){
    const {s,layout}=record;return layout.props.filter(p=>(p.attachment==='tool'||p.attachment?.startsWith('hand-'))&&
      !(s.actionId==='dry-herbs'&&(s.cycle.nativeHerb?!s.cycle.nativeHerb.held:s.cycle.phase>=.62))&&!(s.actionId==='carry-water'&&s.cycle.tool.objectState==='placed-at-destination'));
  }
  actorFootY(record){return record.s.actorFootY??world(record.s,record.s.cycle.actor).y;}
  drawActor(g,id){
    const record=this.records.get(id);if(!record?.visible||!isActorShown(record.s))return;
    const {s,cell}=record,cycle=s.cycle,tools=this.attached(record),actor=world(s,cycle.actor),effective=world(s,{x:cycle.actor.x+cycle.offset.x,y:cycle.actor.y+cycle.offset.y});
    if(s.shadow!==false&&(cycle.opacity??1)>0){g.save();g.globalAlpha*=.16*(cycle.opacity??1);g.fillStyle='#0a100e';g.beginPath();g.ellipse(actor.x,actor.y,12*s.scale,3.2*s.scale,0,0,Math.PI*2);g.fill();g.restore();}
    if(!s.hideProps)for(const p of tools.filter(p=>(p.layer||'back')==='back'))this.drawProp(g,p,s);
    g.save();g.globalAlpha*=cycle.opacity??1;g.drawImage(this.canvas,cell.x,cell.y,this.cellW,this.cellH,effective.x-this.cellW/(2*this.density)*s.scale,effective.y-this.bottom/this.density*s.scale,this.cellW/this.density*s.scale,this.cellH/this.density*s.scale);g.restore();this.metrics.actorDraws++;
    if(!s.hideProps){for(const p of tools.filter(p=>p.layer==='front'))this.drawProp(g,p,s);this.drawEffects(g,record,record.layout.effects.filter(f=>f.type!=='rope'&&(f.type!=='grain'||s.sceneBinding?.mode==='existing')));}
  }
  collect(g,{includeActors=true,includeProps=true}={}){
    const cast=[];
    for(const [id,record] of this.records){
      if(!record.visible)continue;const {s,layout}=record,attached=new Set(this.attached(record)),groups=new Map();
      if(includeProps&&!s.hideProps){
        for(const p of layout.props){if(attached.has(p))continue;let name=groupName(p);
          if(p.id==='herb-bundle')name='dry-rack';if(p.id==='bucket'&&s.actionId==='carry-water')name='dry-rack';
          if(!groups.has(name))groups.set(name,[]);groups.get(name).push(p);}
        if(s.sceneBinding?.mode==='existing'&&s.actionId==='draw-water'&&layout.effects.some(f=>f.type==='rope')&&!groups.has('well'))groups.set('well',[]);
        for(const [name,props] of groups){
          const base=props.find(p=>WORK_PROP_FOOTPRINTS[propSource(p)])||props[0],regions=base?WORK_PROP_FOOTPRINTS[propSource(base)]:null;
          const floor=s.sceneBinding?.mode==='existing'&&finite(s.sceneBinding.footY)?s.sceneBinding.footY:name==='well'&&s.existingWell?s.existingWell.footY:regions?Math.max(...regions.flat().map(uv=>world(s,propPoint(base,uv)).y)):this.actorFootY(record)-.01;
          // Stable support depth: held/placed contents inherit their station,
          // never the visual top edge of the water, table or high pulley.
          cast.push({id:id+':prop:'+name,kind:'work-prop',y:floor,draw:()=>{
            const back=props.filter(p=>p.layer!=='front'),front=props.filter(p=>p.layer==='front');
            for(const p of back)this.drawProp(g,p,s);
            if(name==='well')this.drawEffects(g,record,layout.effects.filter(f=>f.type==='rope'));
            if(name==='mill-base')this.drawEffects(g,record,layout.effects.filter(f=>f.type==='grain'));
            for(const p of front)this.drawProp(g,p,s);
          }});
        }
      }
      if(includeActors&&isActorShown(s))cast.push({id,kind:'npc',y:this.actorFootY(record),draw:()=>this.drawActor(g,id)});
    }
    return cast;
  }
  append(cast,g,options){cast.push(...this.collect(g,options));return cast;}
  releaseGPU(){for(const rig of [...this.renderer.cache.keys()])this.renderer.release(rig);}
  snapshot(){return {...this.metrics,residentViews:this.renderer.cache.size,maskStorage:'RGBA-full-resolution-R-owner-G-coverage',artTextureMaxEdge:1536,
    stations:[...this.records.values()].map(r=>({id:r.s.id,action:r.s.actionId,visible:r.visible,actorVisible:isActorShown(r.s),active:isActive(r.s),actorFootY:this.actorFootY(r),sceneBinding:r.layout.nativeBinding||null}))};}
}
