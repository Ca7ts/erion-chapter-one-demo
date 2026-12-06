// Finite, ordered work circuits. This policy cannot move an actor or a prop.
// Every new round is released by VillageHomes only after walking out its door.
import {normalizeHour,isRestTime} from './village-day-schedule.mjs';
export const DEPARTURES=Object.freeze({courier:[6,10,14,17],herbalist:[6.25,10.25,14.25],stoneworker:[7,11,15],merchant:[8,13,16]});
export const ACTION_LABELS=Object.freeze({'draw-water':'汲水','carry-water':'提水、送水、歸桶與解繩','water-flowers':'澆水','sow':'補播種子','dry-herbs':'翻鬆、攤放並整理草藥','mill':'推磨、回柄','trade':'街道巡行'});
export function nextDeparture(role,absoluteHour,minRest=1){
 const times=DEPARTURES[role]||[8],limit=absoluteHour+minRest,day=Math.floor(limit/24);
 for(const t of times){const candidate=day*24+t;if(candidate>=limit-1e-8)return candidate;}
 return (day+1)*24+times[0];
}
export class WorkRounds{
 constructor(getHour){this.getHour=getHour;this.hour=normalizeHour(getHour());this.absoluteHour=this.hour;this.elapsed=0;this.events=[];this.metrics={departures:0,completedRounds:0,completedStages:0,wrongDoorExits:0};}
 update(dt){const h=normalizeHour(this.getHour()),delta=h-this.hour;this.absoluteHour+=delta<-.00001?delta+24:Math.max(0,delta);this.hour=h;this.elapsed+=dt;}
 note(j,event,extra={}){this.events.push({at:this.elapsed,hour:this.hour,role:j.role,round:j.round?.id||0,event,...extra});if(this.events.length>320)this.events.shift();}
 initialize(j){j.round={id:0,active:false,complete:false,completed:[],stage:null,startedAt:0,nextDeparture:isRestTime(j.role,this.hour)?nextDeparture(j.role,this.absoluteHour,0):this.absoluteHour,lastEnteredDoor:null};}
 start(j){const old=j.round; j.round={...old,id:old.id+1,active:true,complete:false,completed:[],stage:j.sequence[0]||'trade',startedAt:this.elapsed,nextDeparture:null};j.goHomeRequested=false;this.metrics.departures++;this.note(j,'round-start');}
 stageComplete(j,action){const r=j.round;if(!r?.active||r.stage!==action)throw Error('Work sequence mismatch: '+j.role+' / '+action);
  r.completed.push(action);this.metrics.completedStages++;this.note(j,'stage-complete',{action});
  const sequence=j.ambient?['trade']:j.sequence,index=sequence.indexOf(action),next=sequence[index+1]||null;r.stage=next;
  if(!next){r.active=false;r.complete=true;this.metrics.completedRounds++;this.note(j,'round-complete',{actions:[...r.completed]});}return next;
 }
 onHomePhase(j,phase,door){const r=j.round;if(!r)return;
  if(phase==='inside'){r.lastEnteredDoor=door;r.nextDeparture=nextDeparture(j.role,this.absoluteHour);this.note(j,'entered-home',{door,nextDeparture:r.nextDeparture});}
  if(phase==='opening-out'){
   if(r.lastEnteredDoor&&r.lastEnteredDoor!==door){this.metrics.wrongDoorExits++;throw Error('NPC must leave the house it entered');}
   this.note(j,'door-opening-for-departure',{door});
  }
  if(phase==='work-return')this.note(j,'left-home',{door});
 }
 shouldStayInside(j){return isRestTime(j.role,this.hour)||j.round?.nextDeparture==null||this.absoluteHour+1e-8<j.round.nextDeparture;}
 requestDeparture(j){if(j?.home?.phase!=='inside'||isRestTime(j.role,this.hour))return false;j.round.nextDeparture=this.absoluteHour;this.note(j,'review-request-departure',{door:j.home.door});return true;}
 snapshot(jobs){return{absoluteHour:this.absoluteHour,metrics:{...this.metrics},jobs:jobs.map(j=>({role:j.role,mode:j.mode,action:j.station.actionId,stage:j.station.cycle?.stage||null,home:j.home?.door||null,homePhase:j.home?.phase||null,hidden:!!j.home?.hidden,requested:!!j.goHomeRequested,round:j.round?structuredClone(j.round):null})),events:this.events.slice(-180)};}
}
