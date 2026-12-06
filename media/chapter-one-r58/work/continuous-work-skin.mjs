import {GameWorkSkin} from '../../npc-work-local-r1/game-work-skin.mjs';
// Keep the same tool, the same contact and the same mesh. Released objects are
// station-owned; walking away must not remove them with the character sprite.
export class ContinuousWorkSkin extends GameWorkSkin{
 layout(station){const result=super.layout(station),{s,cal,layout}=result;
  if(s.actionId==='water-flowers')for(const p of layout.props)if(p.id==='ewer'&&(!s.actorVisible||s.cycle.phase>=.99999)){p.position={...cal.samples[0].tool.position};p.angle=0;p.attachment='fixed';p.nativeResting=true;p.opacity=1;layout.nativeBinding={...layout.nativeBinding,restingSurface:'original-herb-bed-stone-cap',nativeSupport:[2329.883,555.540]};}
  return result;
 }
}
