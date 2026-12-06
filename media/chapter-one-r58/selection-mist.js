/* Local review: selection paint only. No game state, collision or actor changes. */
window.SelectionMist=(()=>{
 'use strict';
 const opacity=.5;
 function layer(cache,key,w,h){const c=cache[key]??=document.createElement('canvas');if(c.width!==w)c.width=w;if(c.height!==h)c.height=h;return c;}
 function clear(c){const g=c.getContext('2d');g.resetTransform();g.globalAlpha=1;g.globalCompositeOperation='source-over';g.filter='none';g.clearRect(0,0,c.width,c.height);return g;}
 function draw(ctx,b,paint,color,cache={},dynamic=false){
  if(!b||![b.x,b.y,b.w,b.h].every(Number.isFinite)||b.w<=0||b.h<=0)return false;
  const resolution=Math.min(2,1536/Math.max(b.w+12,b.h+12)),pad=6;
  const w=Math.max(1,Math.ceil((b.w+pad*2)*resolution)),h=Math.max(1,Math.ceil((b.h+pad*2)*resolution));
  const key=[b.x,b.y,b.w,b.h,color,resolution].join(':');
  if(dynamic||cache.key!==key){
   const mask=layer(cache,'mask',w,h),m=clear(mask);m.scale(resolution,resolution);m.translate(pad-b.x,pad-b.y);paint(m);
   m.resetTransform();m.globalCompositeOperation='source-in';m.fillStyle=color;m.fillRect(0,0,w,h);
   // Erode the same painted alpha. Hollow areas remain hollow; no bounding box
   // is drawn and no rounded substitute contour is introduced.
   const inner=layer(cache,'inner',w,h),g=clear(inner);g.drawImage(mask,0,0);g.globalCompositeOperation='destination-in';
   const r=1.7*resolution;
   for(let n=0;n<8;n++){const a=n*Math.PI/4;g.drawImage(mask,Math.cos(a)*r,Math.sin(a)*r);}
   const rim=layer(cache,'rim',w,h),rg=clear(rim);rg.drawImage(mask,0,0);rg.globalCompositeOperation='destination-out';rg.drawImage(inner,0,0);
   const soft=layer(cache,'soft',w,h),sg=clear(soft);sg.filter=`blur(${1.1*resolution}px)`;sg.drawImage(rim,0,0);sg.filter='none';sg.globalCompositeOperation='destination-in';sg.drawImage(mask,0,0);
   const out=layer(cache,'out',w,h),og=clear(out);og.globalAlpha=.14;og.drawImage(mask,0,0);og.globalAlpha=1;og.drawImage(soft,0,0);
   cache.key=key;
  }
  // Composite the complete effect once: overlapping glow passes can never
  // accumulate beyond the requested 50% opacity.
  ctx.save();ctx.globalAlpha*=opacity;ctx.drawImage(cache.out,b.x-pad,b.y-pad,w/resolution,h/resolution);ctx.restore();return true;
 }
 return{draw,opacity,revision:'silhouette-mist-r1'};
})();
