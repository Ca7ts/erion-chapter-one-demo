// Local review policy. The clock sets intent; existing animation and navigation
// finish the work and carry out the trip. No save, item or appearance changes.
export const ROUTINES=Object.freeze({
 courier:{name:'提水信使',wake:6,close:18.75,day:'汲水、送水',night:'送完水、放回水桶後回屋'},
 herbalist:{name:'草藥採集者',wake:6.25,close:18.1,day:'澆花、播種、曬草藥',night:'完成整輪澆水、播種與整理後回屋'},
 stoneworker:{name:'推磨工',wake:7,close:18.5,day:'原磨盤工作',night:'放下推柄後回屋'},
 merchant:{name:'行旅商人',wake:8,close:19.25,day:'沿原街道巡行',night:'回西巷客房休息'},
 guard:{name:'巡邏守衛',wake:6,close:20,day:'村內巡邏',night:'側門與入口夜巡'},
 leon:{name:'鐵匠利昂',wake:7,close:19,day:'工坊打鐵',night:'收鎚休息、留店待客'},
 'resident-0':{name:'運貨村民',wake:6.5,close:18.25,day:'搬運與往返',night:'回原休憩點歇息'},
 'resident-1':{name:'汲水婦人',wake:6.25,close:18.5,day:'村內工作',night:'回原休憩點歇息'},
 'resident-2':{name:'石匠',wake:7.25,close:19,day:'工作與交談',night:'回原休憩點歇息'}
});
export function normalizeHour(hour){const value=Number(hour);if(!Number.isFinite(value))return 12;return ((value%24)+24)%24;}
export function isRestTime(role,hour){const p=ROUTINES[role];if(!p||role==='guard')return false;hour=normalizeHour(hour);return hour<p.wake||hour>=p.close;}
export function clockHour(){return window.DayNightCycle?.state().hour??12;}
export function isNightPatrol(hour){hour=normalizeHour(hour);return hour<6||hour>=20;}
export class VillageDaySchedule{
 constructor({base,getJobs,getHomes,getSmith,getEnv}){
  Object.assign(this,{base,getJobs,getHomes,getSmith,getEnv});this.legacy=new WeakMap();this.guard=null;this.guardMode=null;this.smithRest=false;this.smithPending=false;
  this.elapsed=0;this.events=[];this.lastPositions=new Map();this.metrics={updates:0,maxStepNative:0,unexpectedJumps:0};
 }
 note(role,state){this.events.push({at:this.elapsed,hour:clockHour(),role,state});if(this.events.length>80)this.events.shift();}
 refresh(dt){
  this.elapsed+=dt;this.metrics.updates++;const hour=clockHour();
  for(const j of this.getJobs()){j.sleepRequested=isRestTime(j.role,hour);}
  const a=this.base.world?.actors.find(a=>a.role==='guard');
  if(a){if(this.guard!==a){this.guard=a;this.guardInterests=a.interests.map(p=>({...p}));this.guardMode=null;}
   const mode=isNightPatrol(hour)?'night':'day';if(mode!==this.guardMode){this.guardMode=mode;
    const gate=this.guardInterests.filter(p=>['guard-0','guard-2','guard-3'].includes(p.id));a.interests=(mode==='night'&&gate.length>=2?gate:this.guardInterests).map(p=>({...p}));this.note('guard',mode==='night'?'夜巡':'日間巡邏');
    // Keep the current safe segment; subsequent routes use the new patrol set.
   }
  }
  this.smithPending=isRestTime('leon',hour);
  // Legacy residents retain their original rigs and legal work/rest nodes.
  const engine=window.ChapterLiving?.area==='village'?window.ChapterLiving.engine:null;
  if(engine)for(const id of ['resident-0','resident-1','resident-2','leon']){
   const n=engine.actors.get(id);if(!n)continue;let record=this.legacy.get(n);
   if(!record){record={schedule:n.schedule,mode:'day'};this.legacy.set(n,record);}
   const desired=isRestTime(id,hour)?'rest':'day';if(desired===record.mode)continue;
   // A held conversation, walking segment or working stroke must finish first.
   if(n.ready||n.moving||n.phase==='travel'||n.phase==='work'&&n.phaseTime<n.duration)continue;
   n.schedule=desired==='rest'?[['look',7,'rest'],['notes',5,'rest'],['stretch',3,'rest']]:record.schedule;
   n.stage=0;n.phase='jitter';n.phaseTime=0;n.wait=.8+['resident-0','resident-1','resident-2','leon'].indexOf(id)*.35;n.plan=null;n.route=[];
   record.mode=desired;this.note(id,desired==='rest'?'收工前往休憩點':'恢復日間工作');
  }
 }
 updateSmith(previous,next,duration){
  if(!this.smithPending&&this.smithRest){this.smithRest=false;this.note('leon','開始打鐵');return 0;}
  if(this.smithPending&&!this.smithRest&&Math.floor(next/duration)>Math.floor(previous/duration)){this.smithRest=true;this.note('leon','完成收鎚、店內休息');}
  return this.smithRest?duration-1e-5:next;
 }
 observe(dt){
  for(const j of this.getJobs()){
   const a=j.actor,old=this.lastPositions.get(a.id);if(old){const step=Math.hypot(a.x-old.x,a.y-old.y);this.metrics.maxStepNative=Math.max(this.metrics.maxStepNative,step);if(step>Math.max(2,(a.baseSpeed||a.speed||50)*dt+1))this.metrics.unexpectedJumps++;}
   this.lastPositions.set(a.id,{x:a.x,y:a.y});
  }
 }
 snapshot(){
  const h=clockHour(),jobs=this.getJobs(),homes=this.getHomes(),phases={queue:'在門側等候',approach:'沿路回屋',opening:'開門',enter:'進屋',closing:'關門',inside:'屋內休息','opening-out':'開門出發',exit:'走出住屋','closing-out':'關門後上工'};
  const actors=Object.entries(ROUTINES).map(([role,p])=>{
   const j=jobs.find(j=>j.role===role),n=window.ChapterLiving?.state(role);let activity;
   if(j){const actions={'draw-water':'汲水','water-flowers':'澆水','sow':'補播種子','dry-herbs':'整理曬草藥','mill':'推磨'};const action=actions[j.station.actionId]||'工作';
    activity=j.home?phases[j.home.phase]||j.home.phase:j.ambient?'沿街巡行，抵達終點後回屋':j.mode==='carry'?'送水 → 歸桶 → 解繩':j.mode==='walk'?'沿路前往'+action:j.mode==='rest'?action+'收尾':action+'：'+(j.station.cycle?.stage||'進行中');
    if(!j.home&&(j.sleepRequested||j.goHomeRequested))activity+='（整輪完成後回屋）';
    if(j.home?.phase==='inside'&&j.round?.nextDeparture!=null){const m=Math.round((j.round.nextDeparture%24)*60);activity+='；下次 '+String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')+' 出門';}
   }
   else if(role==='guard')activity=this.guardMode==='night'?'入口夜巡':'村內巡邏';
   else if(role==='leon')activity=this.smithRest?'店內休息／可待客':this.smithPending?'完成本次收鎚':'打鐵中';
   else activity=n?.moving?(isRestTime(role,h)?'走向原休憩點':'沿原路行走'):this.legacy.get(n)?.mode==='rest'?'原休憩點歇息':'工作／交談';
   return {role,...p,restExpected:isRestTime(role,h),activity,phase:j?.home?.phase||j?.mode||n?.phase||'patrol',hidden:!!j?.home?.hidden,position:j?{x:j.actor.x,y:j.actor.y}:n?{x:n.x/.56,y:n.y/.56}:role==='guard'&&this.guard?{x:this.guard.x,y:this.guard.y}:null};
  });
  return {hour:h,area:this.getEnv()?.area,actors,metrics:{...this.metrics},homes:homes?.snapshot(),events:this.events.slice(-40),localOnly:true};
 }
}
