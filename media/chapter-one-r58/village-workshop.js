/* Approved first-chapter resource commission. Existing currencies/items and main story. */
window.VillageWorkshop=(()=>{
 'use strict';
 const costs={ore:2,wood:1},rewards={coins:24,items:{herb:1,ether:1}},receipt='village-supply-route-r4';
 const $=id=>document.getElementById(id),names={ore:'礦石',wood:'月桂木',herb:'止血藥草',ether:'清泉水囊'};
 let legacy=null,context=null,saveError='',busy=false;
 const game=()=>window.ChapterRuntime?.game;
 function job(){const s=game()?.state;if(!s)return null;
  if(!s.villageWorkshop)s.villageWorkshop={version:1,stage:legacy?.gate?'legacy-open':legacy?.brace?.every(Boolean)?'prepared':'available',paid:false,rewardReceipt:null,legacyOpening:!!legacy?.gate};
  return s.villageWorkshop;
 }
 function bind(old,ctx){legacy=old;if(ctx?.rebuild)context=ctx;return job();}
 function commit(change){if(busy||!game())return false;busy=true;const g=game(),s=g.state;
  const before={items:{...s.items},economy:JSON.parse(JSON.stringify(s.economy)),villageWorkshop:JSON.parse(JSON.stringify(job())),exploration:s.exploration&&JSON.parse(JSON.stringify(s.exploration))};
  try{change(s,job());window.ExplorationLedger?.capture(s);ChapterContinuity.saveFirst(REGION_ADVENTURE.key,s);saveError='';return true;}
  catch(e){s.items=before.items;s.economy=before.economy;s.villageWorkshop=before.villageWorkshop;if(before.exploration)s.exploration=before.exploration;saveError='這次進度未能保存，材料與補給均未結算。請保留此頁並稍後重試。';return false;}
  finally{busy=false;}
 }
 const isOpen=()=>['complete','legacy-open'].includes(job()?.stage);
 const shouldOpen=()=>isOpen()||job()?.stage==='opening';
 function emit(s){(context?.toast||game()?.hooks.toast)?.(s);}
 function redraw(){(context?.rebuild||game()?.hooks.rebuild)?.();}
 function paragraph(value){const p=document.createElement('p');p.textContent=value;$('info-body').append(p);return p;}
 function action(label,id,run,disabled=false){const b=document.createElement('button');b.dataset.workshopAction=id;b.textContent=label;b.disabled=disabled;b.onclick=()=>{if(busy)return;run();};$('info-actions').prepend(b);return b;}
 function rewardLine(){paragraph('完成報酬：德拉克馬 ×24、止血藥草 ×1、清泉水囊 ×1。另開通南側運料門，直接銜接既有的塌方礦口。');}
 function materialLine(){const s=game().state,p=document.createElement('p');p.className='reward-items';for(const [key,n]of Object.entries(costs)){const span=document.createElement('span');span.className='item-quality common';if(window.ItemIcons)span.append(ItemIcons.node(key));span.append(document.createTextNode(names[key]+' '+(s.items[key]||0)+'／'+n+'　'));p.append(span);}$('info-body').append(p);}
 function title(){delete $('info').dataset.dialogueUi;$('info-category').textContent='工坊委託';$('info-title').textContent='打通運礦側門';$('info-body').replaceChildren();$('info-actions').replaceChildren();action('稍後再來','close',()=>$('info').close());}
 function error(){if(saveError){const p=paragraph(saveError);p.setAttribute('role','alert');}}
 function atTable(ctx){context=ctx;title();const j=job();
  if(j.stage==='complete'){paragraph('側門已修復，補給已收入行囊。從村南兩根石柱之間的運料門，可直接前往塌方礦口；這條路線會永久保留。');paragraph('已領取：德拉克馬 ×24、止血藥草 ×1、清泉水囊 ×1。');return;}
  if(j.stage==='legacy-open'){paragraph('你先前已修好這道側門，原有進度保留。工坊備妥的補給尚未領取；門外現在已接上通往塌方礦口的路線。');rewardLine();action('領取修繕補給','legacy-claim',()=>{if(finish()){atTable(context);emit('委託完成，修繕補給已收好：德拉克馬 ×24、止血藥草 ×1、清泉水囊 ×1。');}else atTable(context);});error();return;}
  paragraph('側門的門軸鬆脫、橫撐斷裂，工坊往礦口運料得繞回西側村口。利昂需要礦石補打鉸釘，再用月桂木換掉橫撐。');
  if(['available','accepted'].includes(j.stage))paragraph('所需材料：礦石 ×2、月桂木 ×1。接下委託不扣料，備料交付時才扣除。');
  rewardLine();
  if(j.stage==='available'){paragraph('這是可選委託；原本的村口仍可正常通行。接下委託不會扣除材料。');action('接下委託','accept',()=>{if(job().stage!=='available')return atTable(context);if(commit((s,j)=>{j.stage='accepted';}))emit('新目標：收集礦石 ×2、月桂木 ×1，帶到工坊配料台。');atTable(context);});}
  else if(j.stage==='accepted'){materialLine();paragraph('礦石可在已開放的礦區取得；月桂木可從月桂林地的枯根取得。林地尚未開放時，先繼續既有主線，委託會保留。');paragraph('交付時扣除礦石 ×2、月桂木 ×1；完成前可以離開，不會損失材料。');const enough=Object.entries(costs).every(([k,n])=>(game().state.items[k]||0)>=n);action(enough?'交付材料，備妥門軸與橫撐':'材料不足，暫不能交付','prepare',()=>{if(job().stage!=='accepted')return atTable(context);if(!Object.entries(costs).every(([k,n])=>(game().state.items[k]||0)>=n))return atTable(context);if(commit((s,j)=>{for(const[k,n]of Object.entries(costs))s.items[k]-=n;j.stage='prepared';j.paid=true;}))emit('門軸與橫撐已備妥。到村南兩根石柱間的側門，完成安裝後領取補給。');atTable(context);},!enough);}
  else{paragraph(j.stage==='opening'?'側門正在開啟。等門扇讓開通路後，會結算補給並開放礦口路線。':'門軸與橫撐已備妥，不會再次扣料。請到村南兩根石柱之間，裝回門軸並推開側門。');}
  error();
 }
 function atGate(ctx){context=ctx;title();const j=job();
  if(j.stage==='legacy-open'||j.stage==='complete')return atTable(ctx);
  paragraph('這道運料門接往塌方礦口。修復後可從工坊一側直接出村，省去繞回西側村口的路。');rewardLine();
  if(j.stage==='prepared'){paragraph('門軸與橫撐已備妥。完成安裝、推開兩扇門後，補給會收入行囊。');action('裝回門軸並推開側門','open',()=>{if(job().stage!=='prepared')return atGate(context);if(commit((s,j)=>{j.stage='opening';})){$('info').close();context.stop();emit('門軸已固定，正在推開運料側門。');}else atGate(context);});}
  else if(j.stage==='opening'){paragraph('門已修好，正在開啟；稍候便可通行。');if(saveError)action('重試結算補給','retry',()=>{opened();atGate(context);});}
  else{paragraph(j.stage==='available'?'先到工坊外的配料台查看委託、材料與報酬。':'先將礦石 ×2、月桂木 ×1 交到工坊外的配料台，備妥修繕工料。');}
  error();
 }
 function finish(){const j=job();if(j.stage==='complete')return true;if(!['opening','legacy-open'].includes(j.stage))return false;
  const ok=commit((s,j)=>{if(!j.rewardReceipt){s.economy.balance+=rewards.coins;s.economy.earned+=rewards.coins;for(const[k,n]of Object.entries(rewards.items))s.items[k]=(s.items[k]||0)+n;j.rewardReceipt={id:receipt,coins:rewards.coins,items:{...rewards.items}};}j.stage='complete';});
  if(ok)redraw();return ok;
 }
 function opened(){if(job()?.stage!=='opening')return false;if(finish()){emit('委託完成，南側礦路已開通。獲得德拉克馬 ×24、止血藥草 ×1、清泉水囊 ×1。');return true;}emit(saveError);return false;}
 function route(){return{node:'supply-route',name:'運料近路 · 塌方礦口',kind:'exit',to:'entrance',position:{x:736*1.12,y:984*1.12},hits:[{polygon:[[693,957],[780,957],[780,992],[693,992]].map(p=>p.map(n=>n*1.12)),approach:[736*1.12,982*1.12],label:[736*1.12,973*1.12],name:'運料近路 · 塌方礦口'}]};}
 return{bind,isOpen,shouldOpen,atTable,atGate,opened,route,diagnostics:()=>({job:job()&&JSON.parse(JSON.stringify(job())),costs,rewards,saveError})};
})();
