// Screen ground coordinates: +X right, +Y down. A mirror is only used for
// the matching opposite diagonal/side drawing, never as a replacement back.
export const SECTORS = Object.freeze([
  {id:'E', angle:0, view:'side', mirror:1, x:1,y:0},
  {id:'SE',angle:45,view:'front-diagonal',mirror:1,x:Math.SQRT1_2,y:Math.SQRT1_2},
  {id:'S', angle:90,view:'front',mirror:1,x:0,y:1},
  {id:'SW',angle:135,view:'front-diagonal',mirror:-1,x:-Math.SQRT1_2,y:Math.SQRT1_2},
  {id:'W', angle:180,view:'side',mirror:-1,x:-1,y:0},
  {id:'NW',angle:225,view:'back-diagonal',mirror:-1,x:-Math.SQRT1_2,y:-Math.SQRT1_2},
  {id:'N', angle:270,view:'back',mirror:1,x:0,y:-1},
  {id:'NE',angle:315,view:'back-diagonal',mirror:1,x:Math.SQRT1_2,y:-Math.SQRT1_2},
]);
export function sectorById(id){const value=SECTORS.find(s=>s.id===String(id).toUpperCase());if(!value)throw Error('Unknown direction '+id);return value;}
export function sectorForVector(x,y,previous=null,{hysteresisDegrees=4,minimumSpeed=2.5}={}){
  if(!Number.isFinite(x)||!Number.isFinite(y))throw Error('Non-finite direction');
  if(Math.hypot(x,y)<minimumSpeed)return previous?sectorById(previous.id||previous):null;
  const angle=(Math.atan2(y,x)*180/Math.PI+360)%360;
  if(previous){const p=sectorById(previous.id||previous),distance=Math.abs(((angle-p.angle+540)%360)-180);if(distance<=22.5+hysteresisDegrees)return p;}
  return SECTORS[Math.round(angle/45)%8];
}
export function resolveView(role,sector){
  const s=typeof sector==='string'?sectorById(sector):sector,entry=role?.views?.[s.view];
  const reason=!entry?'missing-view':!entry.ready?'automatic-rig-blocked':null;
  return {sector:s,entry,ready:!reason,reason,mirror:s.mirror*(entry?.sourceFacingX===-1?-1:1),
    visualAccepted:entry?.visualAcceptance===true};
}
