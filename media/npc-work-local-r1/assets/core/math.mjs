export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const smooth=t=>{t=clamp(t,0,1);return t*t*t*(t*(t*6-15)+10);};
export const vec=(x,y,z=0)=>({x,y,z}),add=(a,b)=>vec(a.x+b.x,a.y+b.y,(a.z||0)+(b.z||0)),sub=(a,b)=>vec(a.x-b.x,a.y-b.y,(a.z||0)-(b.z||0)),mul=(a,k)=>vec(a.x*k,a.y*k,(a.z||0)*k),dot=(a,b)=>a.x*b.x+a.y*b.y+(a.z||0)*(b.z||0),length=a=>Math.hypot(a.x,a.y,a.z||0),unit=a=>mul(a,1/(length(a)||1));
export const cross=(a,b)=>vec(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
export const p=a=>vec(a[0],a[1]);
export const identity=()=>[1,0,0,0,1,0,0,0,1];
export function translate(dx,dy){return [1,0,0,0,1,0,dx,dy,1];}
export function rigidAt(origin,target,angle){const c=Math.cos(angle),s=Math.sin(angle);return [c,s,0,-s,c,0,target.x-c*origin.x+s*origin.y,target.y-s*origin.x-c*origin.y,1];}
export function transform(m,a){return vec(m[0]*a.x+m[3]*a.y+m[6],m[1]*a.x+m[4]*a.y+m[7]);}
export function segmentMatrix(a,b,c,d){
  const ab=sub(b,a),cd=sub(d,c),l=Math.hypot(ab.x,ab.y),n=Math.hypot(cd.x,cd.y);
  if(l<1e-6||n<1e-6)throw Error('Degenerate projected bone');
  const u=vec(ab.x/l,ab.y/l),v=vec(-u.y,u.x),w=vec(cd.x/n,cd.y/n),q=vec(-w.y,w.x),s=n/l;
  const m=[w.x*s*u.x+q.x*v.x,w.y*s*u.x+q.y*v.x,0,w.x*s*u.y+q.x*v.y,w.y*s*u.y+q.y*v.y,0,0,0,1];
  m[6]=c.x-m[0]*a.x-m[3]*a.y;m[7]=c.y-m[1]*a.x-m[4]*a.y;return m;
}
export function rotate3(v,axis,angle){const n=unit(axis),c=Math.cos(angle),s=Math.sin(angle);return add(add(mul(v,c),mul(cross(n,v),s)),mul(n,dot(n,v)*(1-c)));}
export function solveIK(hip,target,l1,l2,pole){
  const delta=sub(target,hip),distance=length(delta),d=clamp(distance,Math.abs(l1-l2)+1e-5,l1+l2-1e-5),axis=unit(delta);
  let direction=sub(pole,mul(axis,dot(pole,axis)));if(length(direction)<1e-6)direction=cross(axis,vec(0,0,1));
  const along=(l1*l1-l2*l2+d*d)/(2*d),height=Math.sqrt(Math.max(0,l1*l1-along*along)),knee=add(add(hip,mul(axis,along)),mul(unit(direction),height));
  return {hip,knee,ankle:add(hip,mul(axis,d)),error:Math.abs(distance-d),bend:Math.acos(clamp((d*d-l1*l1-l2*l2)/(2*l1*l2),-1,1))*180/Math.PI};
}
