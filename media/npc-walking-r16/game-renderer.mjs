import {ViewRenderer} from './assets/renderer.mjs?v=9e74623a0a36e0e3';

class GameViewRenderer extends ViewRenderer {
  texture(image,unit){
    const gl=this.gl,mask=unit===gl.TEXTURE1,max=gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const sourceW=image.naturalWidth||image.width,sourceH=image.naturalHeight||image.height;
    if(sourceW>max||sourceH>max)throw Error('NPC source texture exceeds GPU limit');
    const texture=gl.createTexture();gl.activeTexture(unit);gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!mask);
    if(mask){
      // The shader reads only R. Retain every ownership pixel exactly while
      // avoiding four bytes per texel for a categorical one-channel mask.
      const canvas=document.createElement('canvas');canvas.width=sourceW;canvas.height=sourceH;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
      const rgba=ctx.getImageData(0,0,sourceW,sourceH).data,red=new Uint8Array(sourceW*sourceH);
      for(let i=0;i<red.length;i++)red[i]=rgba[i*4];
      gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,sourceW,sourceH,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,red);
      canvas.width=canvas.height=1;
    }else{
      // Runtime texture LOD only, not an asset rewrite. A map NPC is 75 world
      // pixels tall; this keeps up to 1536 px per texture for close camera zoom.
      // The full source and mesh stay byte-for-byte available in the bundle.
      const ratio=Math.min(1,1536/Math.max(sourceW,sourceH));
      if(ratio<1){const canvas=document.createElement('canvas');canvas.width=Math.round(sourceW*ratio);canvas.height=Math.round(sourceH*ratio);
        const ctx=canvas.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,canvas.width,canvas.height);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);canvas.width=canvas.height=1;
      }else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    }
    for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,mask?gl.NEAREST:gl.LINEAR);
    for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
    return texture;
  }
}

// One WebGL context feeds five independent depth-sorted Canvas2D sprites.
// No review UI is mounted into the game. The original world footline is kept.
export class GameSkin {
  constructor(count=5){
    this.cellW=256; this.cellH=384; this.bottom=330; this.density=2;
    this.canvas=document.createElement('canvas');
    this.canvas.width=this.cellW*count; this.canvas.height=this.cellH;
    this.renderer=new GameViewRenderer(this.canvas);
    this.renderer.maxResidentViews=5;
    this.gl=this.renderer.gl; this.lastVisible=[];
    this.metrics={renders:0,visibleDraws:0,perActorDraws:Array(count).fill(0),maxRenderMs:0,contextLosses:0};
    this.canvas.addEventListener('webglcontextlost',()=>{this.metrics.contextLosses++;});
  }
  render(gaits,visible){
    const started=performance.now(),r=this.renderer,gl=r.gl;
    if(gl.isContextLost())throw Error('NPC WebGL context lost');
    gl.disable(gl.SCISSOR_TEST);r.clear();
    this.lastVisible=visible.slice();
    for(let i=0;i<gaits.length;i++){
      if(!visible[i])continue;
      const gait=gaits[i],cycle=gait.rendererGait||gait.cycle;
      // Scissor is a safety boundary between atlas cells, never an art crop:
      // the padded cell includes the full stride and source body silhouette.
      gl.enable(gl.SCISSOR_TEST);gl.scissor(i*this.cellW,0,this.cellW,this.cellH);
      r.render(gait.rig,cycle,{x:i*this.cellW+this.cellW/2,y:this.bottom,
        zoom:this.density,clear:false});
      this.metrics.visibleDraws++;this.metrics.perActorDraws[i]++;
    }
    gl.disable(gl.SCISSOR_TEST);
    this.metrics.renders++;this.metrics.maxRenderMs=Math.max(this.metrics.maxRenderMs,performance.now()-started);
  }
  draw(g,index,x,y){
    g.drawImage(this.canvas,index*this.cellW,0,this.cellW,this.cellH,
      x-this.cellW/(2*this.density),y-this.bottom/this.density,
      this.cellW/this.density,this.cellH/this.density);
  }
  releaseGPU(){for(const rig of [...this.renderer.cache.keys()])this.renderer.release(rig);}
  snapshot(){return {...this.metrics,residentViews:this.renderer.cache.size,
    maxTextureSize:this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE),artTextureMaxEdge:1536,maskStorage:'LUMINANCE-full-resolution',visible:this.lastVisible};}
}
