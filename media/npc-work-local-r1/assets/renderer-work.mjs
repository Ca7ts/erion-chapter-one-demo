// Local work preview only. Opaque ownership RGB stores optional cloth coverage in G; source artwork stays unchanged.
import {transform,p} from './core/math.mjs?v=a5e6bf48df7cbeb4';
export function validateRig(mesh,anchors,{exception=null,report=null}={}){
  if(anchors.manualJointCoordinates!==false)throw Error('Automatic skeleton validation failed');
  let unusedClavicleException=false;
  if(mesh.bindingValid!==true){
    const empty=report?.emptyDeformBones,counts=report?.boneInfluencedVertexCounts,source=mesh.source?.sha256;
    const onlyClavicle=Array.isArray(empty)&&empty.length>0&&empty.every(n=>/^Clavicle_[LR]$/.test(n));
    const required=['L','R'].flatMap(s=>['Arm_Upper_','Arm_Lower_','Hand_','Leg_Upper_','Leg_Lower_','Foot_'].map(n=>n+s));
    unusedClavicleException=exception?.type==='unused-clavicle-only'&&exception.rawBindingValid===false&&onlyClavicle&&JSON.stringify([...empty].sort())===JSON.stringify([...(exception.emptyBones||[])].sort())&&exception.sourceSHA256===source&&anchors.sourceSHA256===source&&report.sourceSHA256Before===source&&report.manualJointCoordinates===false&&report.manualWeightFallback===false&&report.operatorError===null&&report.operatorResult?.includes('FINISHED')&&report.unboundVertices===0&&report.invalidWeightVertices===0&&required.every(n=>counts?.[n]>0)&&Object.entries(counts||{}).every(([n,count])=>empty.includes(n)?count===0:count>0);
    if(!unusedClavicleException)throw Error('Automatic binding failed; no verified unused-clavicle-only exception');
  }
  if(mesh.bones.length>24)throw Error('Bone limit exceeded');
  for(let i=0;i<mesh.bones.length;i++)if(mesh.bones[i].parentIndex>=i)throw Error('Invalid hierarchy');
  for(const row of mesh.weights){const sum=row.reduce((s,w)=>s+w.weight,0);if(Math.abs(sum-1)>.002||row.some(w=>!Number.isFinite(w.weight)||w.weight<0||w.bone<0||w.bone>=mesh.bones.length))throw Error('Invalid vertex weights');}
  for(const side of ['L','R'])for(const part of ['hip','knee','ankle'])if(anchors.legs[side][part].length!==2||anchors.legs[side][part].some(n=>!Number.isFinite(n)))throw Error('Missing automatically detected leg');
  return {automatic:true,rawBindingValid:mesh.bindingValid,unusedClavicleException,visualAccepted:false};
}
function shader(gl,type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
export class ViewRenderer {
  constructor(canvas){this.canvas=canvas;const gl=this.gl=canvas.getContext('webgl',{alpha:true,antialias:false,premultipliedAlpha:true,preserveDrawingBuffer:true});if(!gl)throw Error('WebGL unavailable');
    const program=this.program=gl.createProgram();gl.attachShader(program,shader(gl,gl.VERTEX_SHADER,`precision highp float;attribute vec2 pos;attribute vec2 uv;attribute vec4 joints;attribute vec4 weights;attribute float owner;attribute float tile;uniform mat3 bones[24];uniform vec4 placement;uniform vec2 origin;uniform vec2 viewport;varying vec2 vUV;varying float vOwner;varying float vTile;void main(){vec3 p=vec3(pos,1.);vec3 q=(bones[int(joints.x)]*p)*weights.x+(bones[int(joints.y)]*p)*weights.y+(bones[int(joints.z)]*p)*weights.z+(bones[int(joints.w)]*p)*weights.w;vec2 px=(q.xy-origin)*placement.xy+placement.zw;gl_Position=vec4(px.x/viewport.x*2.-1.,1.-px.y/viewport.y*2.,0.,1.);vUV=uv;vOwner=owner;vTile=tile;}`));
    gl.attachShader(program,shader(gl,gl.FRAGMENT_SHADER,`precision mediump float;uniform sampler2D art;uniform sampler2D ownership;uniform float useOwnership;uniform float useClothCoverage;uniform float atlasEnabled;uniform float atlasColumns;uniform float atlasRows;varying vec2 vUV;varying float vOwner;varying float vTile;void main(){vec2 sampleUV=vUV;if(atlasEnabled>.5){float column=mod(vTile,atlasColumns);float row=floor(vTile/atlasColumns);sampleUV=vec2((vUV.x+column)/atlasColumns,(vUV.y+row)/atlasRows);}float coverage=1.;if(useOwnership>.5){vec4 semantic=texture2D(ownership,sampleUV);float owner=floor(semantic.r*255.+.5);if(abs(owner-vOwner)>.25)discard;if(useClothCoverage>.5)coverage=semantic.g;}gl_FragColor=texture2D(art,sampleUV)*coverage;}`));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    this.u=Object.fromEntries(['bones','placement','origin','viewport','art','ownership','useOwnership','useClothCoverage','atlasEnabled','atlasColumns','atlasRows'].map(k=>[k,gl.getUniformLocation(program,k)]));this.cache=new Map();this.maxResidentViews=5;gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  }
  texture(image,unit){const gl=this.gl,t=gl.createTexture();gl.activeTexture(unit);gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,unit===gl.TEXTURE0);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,unit===gl.TEXTURE0?gl.LINEAR:gl.NEAREST);for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);return t;}
  release(rig){const item=this.cache.get(rig);if(!item)return;const gl=this.gl;gl.deleteBuffer(item.vb);for(const b of Object.values(item.buffers))gl.deleteBuffer(b.ib);gl.deleteTexture(item.texture);if(item.ownership)gl.deleteTexture(item.ownership);this.cache.delete(rig);}
  item(rig){if(this.cache.has(rig)){const item=this.cache.get(rig);this.cache.delete(rig);this.cache.set(rig,item);return item;}const gl=this.gl,m=rig.mesh,n=m.positions.length/3,H=m.source.height;if(n>=65536)throw Error('Index limit exceeded');const data=new Float32Array(n*14),owners=m.pixelOwnership?.vertices;
    for(let i=0;i<n;i++){const weights=[...m.weights[i]].sort((a,b)=>b.weight-a.weight).slice(0,4),sum=weights.reduce((s,w)=>s+w.weight,0);data.set([m.positions[i*3]*H,(1-m.positions[i*3+1])*H,m.uvs[i*2],m.uvs[i*2+1]],i*14);const owner=owners?.[i]||0;data[i*14+12]=m.atlas?.extraOwners?.[String(owner)]?.sampleOwner??owner;data[i*14+13]=owner===(m.atlas?.underpaintOwner??9)?1:(m.atlas?.extraOwners?.[String(owner)]?.tile??0);for(let j=0;j<4;j++){data[i*14+4+j]=weights[j]?.bone||0;data[i*14+8+j]=(weights[j]?.weight||0)/sum;}}
    const vb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
    // Reorder existing triangles only; no limb images are cut or generated.
    // Shared joints remain shared. This is a diagnostic self-depth candidate,
    // not proof that absent/occluded source pixels have been reconstructed.
    const groups={legL:[],legR:[],armL:[],armR:[],body:[],underpaint:[]};for(let i=0;i<m.indices.length;i+=3){const ids=m.indices.slice(i,i+3),own=owners?.[ids[0]]||0,sum={legL:0,legR:0,armL:0,armR:0};
      for(const v of ids)for(const w of m.weights[v]){const name=m.bones[w.bone].name;for(const s of ['L','R']){if(name==='Foot_'+s||name==='Leg_Lower_'+s||name==='Leg_Upper_'+s)sum['leg'+s]+=w.weight;if(name==='Arm_Upper_'+s||name==='Arm_Lower_'+s||name==='Hand_'+s)sum['arm'+s]+=w.weight;}}
      let group=own===0&&rig.owner0Mode==='body'?'body':own===9?'underpaint':own===2?'armR':own===3?'armL':own===4||own===6||own===10?'legR':own===5||own===7||own===11?'legL':own===1||own===8?'body':sum.armL>2.1?'armL':sum.armR>2.1?'armR':sum.legL>1.65?'legL':sum.legR>1.65?'legR':'body';
      const specified=m.atlas?.extraOwners?.[String(own)]?.group;
      if(specified){if(!Object.hasOwn(groups,specified))throw Error('Unknown material depth group: '+specified);group=specified;}
      groups[group].push(...ids);}
    const buffers={};for(const [key,indices] of Object.entries(groups)){const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);buffers[key]={ib,count:indices.length};}
    const item={vb,data,buffers,texture:this.texture(rig.atlasImage||rig.image,gl.TEXTURE0),ownership:rig.ownershipImage?this.texture(rig.ownershipImage,gl.TEXTURE1):null};while(this.cache.size>=this.maxResidentViews)this.release(this.cache.keys().next().value);this.cache.set(rig,item);return item;
  }
  render(rig,gait,{x=this.canvas.width*.5,y=this.canvas.height*.86,zoom=2.6,clear=true,cameraRoot=null}={}){
    const gl=this.gl;if(clear){gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);}gl.viewport(0,0,this.canvas.width,this.canvas.height);gl.useProgram(this.program);const item=this.item(rig),pose=gait.pose;gl.bindBuffer(gl.ARRAY_BUFFER,item.vb);
    for(const[name,size,offset]of[['pos',2,0],['uv',2,8],['joints',4,16],['weights',4,32],['owner',1,48],['tile',1,52]]){const loc=gl.getAttribLocation(this.program,name);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,56,offset);}
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,item.texture);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,item.ownership||item.texture);gl.uniform1i(this.u.art,0);gl.uniform1i(this.u.ownership,1);gl.uniform1f(this.u.useOwnership,item.ownership?1:0);gl.uniform1f(this.u.useClothCoverage,rig.entry?.clothCoverageChannel==='g'?1:0);gl.uniform1f(this.u.atlasEnabled,rig.atlasImage?1:0);gl.uniform1f(this.u.atlasColumns,rig.mesh.atlas?.columns||2);gl.uniform1f(this.u.atlasRows,rig.mesh.atlas?.rows||1);
    // Follow the effective image/root calibration after a view pivot. Tracking
    // actor.x/y alone let successive support-contact alignments accumulate as
    // an on-screen drift until the character was cropped out of the preview.
    const effective={x:gait.actor.x+gait.offset.x,y:gait.actor.y+gait.offset.y},camera=cameraRoot||effective;
    gl.uniform2f(this.u.viewport,this.canvas.width,this.canvas.height);gl.uniform2f(this.u.origin,pose.origin.x,pose.origin.y);const scale=gait.scale*zoom;gl.uniform4f(this.u.placement,scale*pose.flip,scale,x+(effective.x-camera.x)*zoom,y+(effective.y-camera.y)*zoom);gl.uniformMatrix3fv(this.u.bones,false,pose.matrices);
    const nearLeg=rig.selfDepth?.nearLeg||'R',farLeg=nearLeg==='L'?'R':'L',nearArm=rig.selfDepth?.nearArm||'R',farArm=nearArm==='L'?'R':'L';
    // Mirroring does not swap anatomical material ownership. Hip source depth
    // stays stable; an advancing foot must not flip the entire thigh's layer.
    for(const key of ['leg'+farLeg,'arm'+farArm,'leg'+nearLeg,'underpaint','body','arm'+nearArm]){const b=item.buffers[key];gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b.ib);gl.drawElements(gl.TRIANGLES,b.count,gl.UNSIGNED_SHORT,0);}
  }
  clear(){const gl=this.gl;gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);}
}
export function deformPoint(rig,pose,index){const H=rig.mesh.source.height,source={x:rig.mesh.positions[index*3]*H,y:(1-rig.mesh.positions[index*3+1])*H},weights=[...rig.mesh.weights[index]].sort((a,b)=>b.weight-a.weight).slice(0,4),sum=weights.reduce((s,w)=>s+w.weight,0);let x=0,y=0;for(const w of weights){const q=transform(pose.matrices.subarray(w.bone*9,w.bone*9+9),source);x+=q.x*w.weight/sum;y+=q.y*w.weight/sum;}return {x,y};}

