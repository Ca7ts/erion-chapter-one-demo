import {WORK_PROFILES as motionProfiles,createWorkCycle as makeCycle} from './work-motion.mjs?v=a5e6bf48df7cbeb4';
import {loadWorkCandidate} from './candidate-runtime.mjs?v=a5e6bf48df7cbeb4';
const scope={
 'draw-water':'單手短程拉繩試作；交替長程拉繩尚未完成。握持候選與袖口、側腰仍待視覺審查。',
 'carry-water':'單手握提把、起提與移送試作；握把貼合與行走負重感仍待審查。展示重置不作倒退走路。',
 'water-flowers':'低位傾壺與回正試作；新增握持候選尚未驗收，側腰露底修補也須確認。',
 'forge':'只載入原工坊鐵匠專屬候選。雙手握槌、站位與砧面接觸仍待逐段審查。',
 'mill':'小行程推磨連動試作，未完成繞磨行走。工具接點與原畫遮擋仍須視覺審查。',
 'sow':'從已持種開始，未接觸地面種子袋或碗；未做蹲身取種／分指／完整開掌。',
 'dry-herbs':'單手拿取草藥束、送往曬架並放置試作；捆束、掛繩和分指整理尚未完成。手指及衣料接縫待審。'
};
export const WORK_PROFILES=motionProfiles.map(p=>({...p,limitation:scope[p.id]||p.limitation}));

// Work prototypes use their own reviewed-in-isolation candidates. A missing
// closed-hand or dedicated blacksmith candidate never falls back to a passerby.
export async function loadWorkRig(profileOrId){
 const profile=typeof profileOrId==='string'?WORK_PROFILES.find(p=>p.id===profileOrId):profileOrId;
 if(!profile)throw Error('找不到指定工作。');
 try{const rig=await loadWorkCandidate(profile.role,profile.candidateName||'grip-r1');
  if(profile.requiresDedicatedRig&&rig.r16Role!=='blacksmith')throw Error('打鐵只能使用原工坊鐵匠專屬素材。');
  return {...rig,workProfile:profile.id,workAssetStatus:'candidate-awaiting-visual-review',workAnatomyAccepted:false};
 }catch(error){throw new Error((profile.role==='blacksmith'?'原工坊鐵匠專屬骨架':'同一人物的握持候選骨架')+'尚未可用；未載入替代人物。'+error.message);}
}
export function createWorkCycle(rig,actionId,options={}){
 const profile=WORK_PROFILES.find(p=>p.id===actionId);if(!profile)throw Error('Unknown work action');
 const cycle=makeCycle(rig,profile,options),baseSnapshot=cycle.snapshot.bind(cycle);
 cycle.snapshot=()=>({...baseSnapshot(),assetStatus:rig.workAssetStatus,workCandidate:rig.workCandidate,gripArtworkStatus:'候選待審',visualAccepted:false,gameIntegrated:false});
 return cycle;
}
