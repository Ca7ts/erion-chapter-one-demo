/* Reuse the painted shelter, original dialog, existing supplies/prices and save model. */
window.MineRestArea=(()=>{'use strict';
 const area='mine',node='camp',S=.56,labels={herb:'止血藥草',ether:'清泉水囊'};
 const $=id=>document.getElementById(id);let installed=false,busy=false,lastResult=null;
 function install(){if(installed)return;installed=true;
  const map=REGION_MAPS.areas.mine,d=ChapterExpansion.data(area),pick=d.picks.camp,at=ChapterExpansion.point(area,d.points.camp);
  const ink=new Path2D();ink.addPath(new Path2D(pick.path),new DOMMatrix().scale(S));
  let site=map.sites.find(s=>s.node===node);if(!site){site={node};map.sites.push(site);}
  Object.assign(site,{name:'礦工休息補給區',kind:'object',safe:true,body:'舊棚下備有乾糧、清水與礦工共用的休息長凳。',
   hits:[{ink,polygon:pick.box?[[pick.box[0],pick.box[1]],[pick.box[2],pick.box[1]],[pick.box[2],pick.box[3]],[pick.box[0],pick.box[3]]].map(p=>p.map(v=>v*S)):[],fillRule:'evenodd',approach:at,label:[338*S,1300*S],name:'礦工休息補給區'}]});
  delete site.play;delete site.effect;map.nodes.camp=at;
 }
 const game=()=>window.ChapterRuntime?.game;
 const near=()=>{const g=game(),p=g?.hooks.player(),q=REGION_MAPS.areas.mine.nodes.camp;return g?.hooks.area()===area&&!g.combat.active&&p&&Math.hypot(p.x-q[0],p.y-q[1])<155;};
 function el(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
 function button(text,fn,disabled=false){const b=el('button',undefined,'talk-choice');b.append(el('span',text,'talk-label'));b.disabled=disabled;b.onclick=()=>{if(!busy&&near())fn();};return b;}
 // Restore existing nested objects in place so story/character references remain valid.
 function restore(target,source){for(const key of Object.keys(target))if(!Object.hasOwn(source,key))delete target[key];for(const[key,value]of Object.entries(source)){if(value&&typeof value==='object'){const same=target[key]&&typeof target[key]==='object'&&Array.isArray(target[key])===Array.isArray(value);if(!same)target[key]=Array.isArray(value)?[]:{};restore(target[key],value);if(Array.isArray(value))target[key].length=value.length;}else target[key]=value;}}
 function commit(change){if(busy||!near())return false;busy=true;const g=game(),s=g.state,before=JSON.parse(JSON.stringify(s));
  try{change(s);ExplorationLedger.capture(s);ChapterContinuity.saveFirst(REGION_ADVENTURE.key,s);}
  catch(e){restore(s,before);lastResult={error:e.name==='ChapterSaveConflict'?'其他分頁更新了存檔，這次沒有結算。請重新整理後繼續。':'未能保存，這次恢復或交易沒有結算。請保留此頁後重試。'};return false;}
  finally{busy=false;}
  window.RpgHUD?.updateHud();g.hooks.rebuild();return true;
 }
 function rest(){const s=game().state,was={hp:s.hp,mp:s.mp};
  if(commit(s=>{s.hp=s.maxHp;s.mp=s.maxMp;s.grace=Math.max(s.grace||0,300);s.distance=0;})){
   lastResult={type:'rest',hp:s.hp-was.hp,mp:s.mp-was.mp};ChapterOneAudio?.play('U02',.65,'ui');game().hooks.toast('休整完成：生命 +'+lastResult.hp+'、精神 +'+lastResult.mp+'。');
  }show();
 }
 function buy(key){const s=game().state,price=Economy.prices[key];if(!Number.isFinite(price)||s.economy.balance<price)return show();
  if(commit(s=>{if(!Economy.buy(s,key,1))throw Error('無法購買');})){
   lastResult={type:'purchase',item:key,price};ChapterOneAudio?.play('U02',.65,'ui');game().hooks.toast('已獲得 '+labels[key]+' ×1，支付 '+price+' 德拉克馬。');
  }show();
 }
 function show(){if(!near())return;const g=game(),s=g.state,dialog=$('info');g.hooks.stop();delete dialog.dataset.dialogueUi;delete dialog.dataset.requiredDecision;
  dialog.dataset.restUi='compact-r1';
  if(!dialog._restUiCleanup){dialog.addEventListener('close',()=>{delete dialog.dataset.restUi;});dialog._restUiCleanup=true;}
  $('info-category').textContent='沉水礦坑 · 安全休整';$('info-title').textContent='礦工休息補給區';const body=$('info-body');body.replaceChildren();$('info-actions').replaceChildren();
  body.append(el('p','免費休息與飲水；隨身補給沿用村莊售價。','mr-lead'));
  const restBox=el('section',undefined,'mr-rest'),vitals=el('div',undefined,'mr-vitals');
  restBox.setAttribute('aria-label','休息與飲水');
  for(const [label,value,max] of [['生命',s.hp,s.maxHp],['精神',s.mp,s.maxMp]]){const row=el('p');row.append(el('span',label),el('strong',value+' / '+max));vitals.append(row);}
  const full=s.hp>=s.maxHp&&s.mp>=s.maxMp,restButton=button(full?'已恢復滿值':'免費休息',rest,full);restButton.className='mr-rest-button';restButton.setAttribute('aria-label',full?'生命與精神已滿':'休息與飲水 · 免費補滿');
  restBox.append(vitals,restButton);body.append(restBox);
  if(lastResult){const r=lastResult;const p=el('p',r.error|| (r.type==='rest'?'休整完成：生命 +'+r.hp+'、精神 +'+r.mp+'，免費。':labels[r.item]+' ×1 已收入行囊，支付 '+r.price+' 德拉克馬。'),'mr-result');p.setAttribute('role',r.error?'alert':'status');body.append(p);}
  const heading=el('div',undefined,'mr-supply-heading'),wallet=el('span',undefined,'mr-wallet');wallet.setAttribute('aria-label','持有 '+s.economy.balance+' 德拉克馬');wallet.append(ItemIcons.node('drachma'),el('span',s.economy.balance+' 德拉克馬'));heading.append(el('strong','隨身補給'),wallet);body.append(heading);
  const list=el('div',undefined,'mr-supply-list');
  for(const key of Object.keys(labels)){
   const item=el('section',undefined,'mr-item'),icon=el('div',undefined,'mr-item-icon'),info=el('div',undefined,'mr-item-info'),price=Economy.prices[key];
   icon.append(ItemIcons.node(key));info.append(el('h3',labels[key]),el('p',key==='herb'?'使用：生命 +85':'使用：精神 +14'),el('small','持有 '+(s.items[key]||0)));
   const purchase=button('購買 ×1 · '+price,()=>buy(key),s.economy.balance<price);purchase.className='mr-purchase';purchase.setAttribute('aria-label','購買 '+labels[key]+' ×1');purchase.title='單價 '+price+' 德拉克馬'+(purchase.disabled?' · 金額不足':'');
   item.append(icon,info,purchase);list.append(item);
  }body.append(list);
  $('info-actions').append(button('整理行囊',()=>{dialog.close();g.bag();}),button('繼續探索',()=>dialog.close()));
  dialog.dataset.mineRest=JSON.stringify({hp:s.hp,maxHp:s.maxHp,mp:s.mp,maxMp:s.maxMp,balance:s.economy.balance,items:{herb:s.items.herb||0,ether:s.items.ether||0},result:lastResult});
  if(!dialog.open)dialog.showModal();
 }
 function open(){lastResult=null;show();}
 function actors(cast,g,key){if(key!==area)return;cast.push({y:1515*S,draw(){
  // Follow the painted shelter's front beam/table plane, rising toward screen right.
  g.save();g.scale(S,S);g.translate(338,1312);g.transform(1,-.48,0,1,0,0);
  g.strokeStyle='#6b4d2b';g.lineWidth=4;for(const x of[-61,61]){g.beginPath();g.moveTo(x,-68);g.lineTo(x,-21);g.stroke();}
  const p=new Path2D('M-81 -22 L81 -22 85 -16 85 17 79 23 -79 23 -85 17 -85 -16Z');g.shadowColor='#20150cb3';g.shadowBlur=3;g.shadowOffsetY=3;const c=g.createLinearGradient(0,-22,0,23);c.addColorStop(0,'#514431');c.addColorStop(1,'#29251d');g.fillStyle=c;g.fill(p);g.shadowColor='transparent';g.lineWidth=2;g.strokeStyle='#cbb077';g.stroke(p);g.textAlign='center';g.textBaseline='middle';g.font='bold 27px serif';g.fillStyle='#fff0bf';g.fillText('休息補給',0,1);g.restore();
 }});}
 return{install,open,actors,near,diagnostics:()=>({installed,busy,lastResult,approach:window.REGION_MAPS?.areas.mine.nodes.camp})};
})();
