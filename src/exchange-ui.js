const exUI={shiny:true,want:369,view:null,limits:{},choices:''};
const exUsable=()=>snap&&!snap.history?snap:null;
const exFmtId=id=>'#'+String(DB.mon[id]?.[1]||id).padStart(3,'0');
const exNeed=d=>'<span class="pill exD'+d+(d===1?' amber':'')+'">'+EX_DEMAND[d]+'</span>';
const exNames=(row,star)=>[row.start,...row.path.map(e=>e[0])].map((i,k)=>esc(exStamp(i,star&&k===0))).join(' → ');
const exStage=row=>row.path.map(e=>e[1]).join(' → ');
const exStrip=x=>x.replace(/[#★\s]/g,'').replace(/^0+(?=\d)/,'');
function exMatch(id,q){
  return !q||cn(id).includes(q)||String(id)===q||String(DB.mon[id]?.[1])===q;
}
function exFilterTargets(){
  const s=exUsable(),q=exStrip(val('exQuery')),tier=val('exTier'),shiny=exUI.shiny;
  const dex=new Set((shiny?s?.spark:s?.dex)||[]);
  $('exMissing').disabled=!s;
  const missing=s&&$('exMissing').checked;
  const ids=Object.keys(PC_EXCHANGE.shiny).map(Number).filter(id=>exAllowed(id,shiny,true)&&
    (tier===''||exGrade(id)===+tier)&&(!missing||!dex.has(id))&&exMatch(id,q));
  ids.sort((a,b)=>(cn(b)===q)-(cn(a)===q)||(String(b)===q)-(String(a)===q)||DB.mon[a][1]-DB.mon[b][1]||a-b);
  const prev=exUI.want,select=$('exTarget');
  if(!ids.includes(prev)||q&&ids.length&&(q===cn(ids[0])||String(ids[0])===q))exUI.want=ids[0]||0;
  const key=ids.join(',')+':'+shiny;
  if(key!==exUI.choices){
    exUI.choices=key;
    select.innerHTML=ids.length?ids.map(id=>'<option value="'+id+'">'+esc(exFmtId(id)+' '+cn(id)+' · '+EX_GRADES[exGrade(id)])+'</option>').join(''):'<option value="0">没有可指定的目标</option>';
  }
  select.value=String(exUI.want);select.disabled=!ids.length;
}
function exShortcuts(ids,caption){
  return '<small>'+esc(caption)+'</small>'+ids.map(id=>'<button data-ex-target="'+id+'" aria-pressed="'+(id===exUI.want)+'">'+esc(cn(id))+'</button>').join('');
}
function exForecast(s,first){
  if(!s)return '';
  const p=s.eggPlan;
  if(!s.nursery)return '<p class="muted">旧摘要无法区分辅助与寄放。请用 2.1 重新提取后再试排亲本。</p>';
  if(!s.nursery.supports.some(h=>s.parents[h.slot]?.[0]===132))return '<div class="exCall exWarn">想孵指定家族，百变怪放辅助位，对应亲本放寄放位。</div>';
  if(!exUI.shiny)return '<p class="muted">按同色普通亲本推荐。实际孵出的颜色以游戏为准。</p>';
  const ix=p?.rows?.findIndex(r=>r[2]>0&&s.parents[r[0]]?.[1])??-1;
  if(ix<0)return '<p class="muted">'+(p?.rows?.length?'当前预测范围内没有已命中的异色亲本蛋。':'未读到逐颗预测，仍可根据现有亲本选择家族。')+'</p>';
  const [slot,baby,mode]=p.rows[ix],total=p.laid+p.waiting+ix+1;
  const before=ix-(s.nursery.twins.includes(ix+1)?1:0);
  const task=nurseryFeed(s,ix+1).find(o=>o.targets.includes(ix+1));
  const berry=mode===2?'自然命中，不必喂果':p.queued>ix?'已有果效覆盖':s.nursery.autoBerry?'核对谢米自动喂果':(p.stock!=null&&p.stock<task.count?'缺靛莓果，':'')+'在第 '+(before+1)+' 颗生成前喂 '+task.count+' 颗靛莓果';
  const parked=first&&s.parents.findIndex(([id,star],i)=>id===first.unit.id&&star&&!s.nursery.supports.some(h=>h.slot===i));
  const switchTip=first&&first.unit.id!==s.parents[slot][0]&&baby!==17201?
    '如果要孵'+cn(first.unit.root)+'，'+(before?'等前 '+before+' 颗新蛋生成后，':'')+'在这窝生成前'+
    (parked>=0?'把第 '+guestNumber(s,parked)+' 格和第 '+guestNumber(s,slot)+' 格对调':'将第 '+guestNumber(s,slot)+' 格换成★'+cn(first.unit.id))+
    '。保持有效亲本数量不变，换后再提取核对。':'';
  return '<div class="exCall"><b>预计第 '+(ix+1)+' 颗新蛋 · 累计第 '+total+' 颗</b>　'+esc(berry)+
    '<small>按摘要中的排列，第 '+guestNumber(s,slot)+' 格 ★'+esc(cn(s.parents[slot][0]))+' → '+esc(cn(baby))+'。'+esc(switchTip)+'以游戏孵化结果为准。</small></div>';
}
function exLeaders(s,star,now,compact=false){
  const groups=exGeneralEggs(s,star,now);
  const cards=[2,1,0].map(i=>{
    const rows=groups[i],block=({unit:u,score})=>'<div class="exBlock"><div><strong>'+esc(exStamp(u.root,star))+'</strong><small>'+esc(cn(u.id))+' 作亲本'+
      (u.busy?' · '+esc(u.busy):'')+(u.eggDup?' · 防转经验':'')+'</small></div><b>'+exValue(score)+'</b></div>';
    return '<div class="exCol"><strong>'+EX_GRADES[i]+' · '+rows.length+' 个家族</strong>'+
      (rows.length?rows.slice(0,3).map(block).join(''):'<p class="muted">暂无合适亲本</p>')+
      (!compact&&rows.length>3?'<details class="exDetails"><summary>其余 '+(rows.length-3)+' 个家族</summary>'+rows.slice(3).map(block).join('')+'</details>':'')+'</div>';
  }).join('');
  return '<div class="line"><h2>'+(star?'异色':'普通色')+'亲本推荐</h2>'+(compact?'<span class="options"><button class="link" data-ep-go="finder">按目标挑选</button><button class="link" data-ep-go="missing">补闪光亲本 →</button></span>':'<small>按孵出的初始形态评分排序</small>')+
    '</div><div class="exCols">'+cards+'</div><p class="muted">粗体是预计孵出的精灵，下面是你持有的亲本。亲本的等级和阶数不会提高子代估值。'+
    (star?'异色亲本并非每颗蛋都出闪，分数按孵出异色计算。':'')+'同色同形态已有存量时，先确认家族容量。</p>';
}
function renderEggPicks(){
  const s=exUsable();$('exNursery').hidden=!s;
  put('exNursery',s?exLeaders(s,true,Date.now(),true):'');
}
function exChoose(id){
  exUI.want=id;$('exQuery').value='';$('exTier').value='';$('exMissing').checked=false;
  $('exRoute').value='all';$('exFindOwn').value='';renderExchange();
}
function exCell(r,alternative=false){
  const u=r.unit,star=exUI.shiny,source=(r.egg?'亲本 ':'')+exStamp(u.id,star);
  const keep=u.copies>1?'同色同形态 '+u.copies+' 只':u.family>1?'同系另有存量':'同系仅此一只';
  const sub=r.egg?[u.busy,u.eggDup?'已有同色子代，防转经验':'',...r.issues].filter(Boolean).join(' · ')||'可作亲本':
    ['Lv.'+u.l,keep,...r.issues].join(' · ');
  const path=exNames(r,false);
  const how=r.path.length?exStage(r)+(r.path.every(e=>!e[3]&&!e[4]&&e[2]&&e[1]==='Lv.'+e[2]&&e[2]<=(r.egg?5:u.l))?' · 等级已够':''):
    r.egg?'孵出后直接换':'直接换';
  let extra='';
  if(r.path.length){
    extra=r.prior===null?'进化前不同档或不可换':'直接换为「'+EX_DEMAND[r.prior]+'」';
  }else if(!alternative&&r.other?.some(x=>x.path.length)){
    extra=r.other.some(x=>x.demand>r.demand)?'有更高需求的进化路线':r.other.some(x=>x.score>r.score)?'进化后需求不升档':'进化不加分';
  }else if(!r.egg&&u.iv!=null)extra='已计个体值';
  const lead=alternative?'其他路线':source;
  const number=r.path.length?'<small>原 '+exValue(r.original)+'</small>':'';
  return '<div class="exGrid"><div><strong>'+esc(lead)+'</strong><small>'+esc(alternative?r.issues.join(' · '):sub)+'</small></div>'+
    '<div><b>'+path+'</b><small>'+esc(how)+'</small></div><div><span class="exScore">'+exValue(r.score)+'</span>'+number+'</div>'+
    '<div>'+exNeed(r.demand)+'<small>'+esc(extra)+'</small>'+
    (r.egg&&star&&!r.locked&&snap?.eggPlan?.rows?.some(x=>x[2]>0&&snap.parents[x[0]]?.[1])?'<button class="link exPickParent" data-ex-parent="'+u.ix+'">查看放哪格</button>':'')+'</div></div>';
}
function exTable(key,list,initial=5){
  const limit=exUI.limits[key]||initial;
  return '<div class="exGrid exHead"><span>'+(list[0]?.egg?'你持有的亲本':'现有个体')+'</span><span>送出形态与条件</span><span>送出评分</span><span>指定交换需求</span></div>'+
    '<div class="exRows">'+list.slice(0,limit).map(r=>'<div class="exRow">'+exCell(r)+
      (r.other?.length?'<details><summary>比较另 '+r.other.length+' 条路线</summary>'+r.other.map(x=>exCell(x,true)).join('')+'</details>':'')+
      '</div>').join('')+'</div>'+(limit<list.length?'<button class="exMore" data-ex-more="'+key+'">再看 '+Math.min(20,list.length-limit)+' 条 · 共 '+list.length+' 条</button>':'');
}
function exShowOffers(){
  const v=exUI.view;if(!v)return;
  const q=exStrip(val('exFindOwn')),mode=val('exRoute');
  const list=[];
  for(const r of v.offers){
    const choices=[r,...r.other].filter(x=>(mode==='all'||mode==='direct'&&!x.path.length||mode==='evolve'&&x.path.length||
      mode==='spare'&&x.unit.copies>1)&&(exMatch(x.start,q)||exMatch(x.id,q)));
    if(choices.length)list.push({...choices[0],other:choices.slice(1)});
  }
  list.sort((a,b)=>exOrder(a,b,val('exSort')));
  const safe=list.filter(r=>r.demand>0&&!r.locked),guard=list.filter(r=>r.locked),zero=list.filter(r=>!r.demand&&!r.locked);
  $('exCount').textContent=safe.length+' 个候选 · '+guard.length+' 个已保护或待确认';
  const first=safe[0];
  let text='';
  if(first){
    const own=first.keep===2?'这是同系最后一只。想保留它，可以改走下方孵蛋路线。':
      first.keep===1?'同系还有其他形态。送出后不会撤销图鉴登记。':'持有同色同形态的重复个体，优先考虑这一只。';
    const path=first.path.length?'先进化再交换，条件为 '+esc(exStage(first))+'。':'可以直接交换。';
    text='<div class="exCall'+(first.keep===2?' exWarn':'')+'"><b>'+exNames(first,v.shiny)+'　⇄　'+esc(exStamp(v.want,v.shiny))+
      '</b><small>'+path+own+'</small></div>';
  }
  const egg=v.self[0]||v.eggs.find(r=>!r.locked);
  if(v.lockTarget)text='<div class="exCall exWarn">目标任务资格未确认，以下只比较评分。</div>';
  if(v.grow.length&&!v.have){
    const r=v.grow[0];
    text='<div class="exCall"><b>现有精灵可以进化成目标</b><small>'+exNames(r,v.shiny)+' · '+esc(exStage(r))+'。可以省下交换次数，先确认是否要保留原形态。</small></div>'+text;
  }
  if(egg)text+='<button class="exAlt" id="exSeeEgg">'+(v.self.length?'可以自己孵':'想保留原有精灵？')+'　'+
    esc(exStamp(egg.unit.id,v.shiny))+' 作亲本 → '+exNames(egg,false)+(egg.egg?'　'+exNeed(egg.demand):'')+'　<span>看孵蛋方案 ↓</span></button>';
  put('exBest',text);
  put('exOffers',first?exTable('ready',safe):empty(q||mode!=='all'?'没有符合筛选的可用个体。试试放宽筛选，或查看下方保留列表。':
    '目前没有未保护且有需求的个体。可以看下方的孵蛋方案。'));
  for(const [group,label,target,rows,caption] of [['exProtected','exGuardLabel','exLocked',guard,'已保护或条件待确认'],['exWeak','exWeakLabel','exZero',zero,'无人需要的路线']]){
    $(group).hidden=!rows.length;$(label).textContent=caption+' · '+rows.length;
    put(target,rows.length?exTable(target,rows):'');
  }
}
function exShowHatch(){
  const v=exUI.view;if(!v)return;
  const own=v.self[0],lead=v.eggs.find(x=>!x.locked);
  let out='';
  if(own){
    out='<div class="exCall"><b>你能自己孵出这个家族</b><small>用'+esc(exStamp(own.unit.id,v.shiny))+'作亲本，'+exNames(own,v.shiny)+
      (own.path.length?'（'+esc(exStage(own))+'）':'')+'。能省下交换次数和手续费。'+(own.unit.busy?'当前在'+esc(own.unit.busy)+'。':'')+'</small></div>';
  }
  if(v.shiny)out+=exForecast(snap,own||lead);
  put('exOpportunity',out);
  put('exHatches',v.eggs.length?exTable('eggs',v.eggs,3):empty(own?'没有其他有需求的亲本路线。':'当前没有能孵出合适交换筹码的同色亲本。'));
}
function renderExchange(){
  if(renderParentPicks())return;
  const s=exUsable(),star=exUI.shiny,now=Date.now();
  $('exStar').setAttribute('aria-pressed',String(star));$('exPlain').setAttribute('aria-pressed',String(!star));
  exFilterTargets();
  const id=exUI.want;
  const quick=[369,530,287,704,228];
  put('exQuick',exShortcuts(quick,'快速选择'));
  const on=!!(s&&id);
  for(const k of ['exHatch','exList'])$(k).hidden=!on;
  $('exLeaders').hidden=!s;
  if(s)put('exLeaders',exLeaders(s,star,now));
  exUI.limits={};exUI.view=on?exTarget(s,id,star,now,val('exSort')):null;
  if(!id){
    const ditto=star&&['132','百变怪'].includes(exStrip(val('exQuery')));
    put('exSummary',ditto?'<div class="exCall"><b>★百变怪不开放异色交换</b><small>可挂关都 05 / 09，或用一只百变怪当辅助、另一只当亲本。</small><button class="link" data-jump="nursery">去培育屋试算 →</button></div>':empty('没有匹配的可指定目标。试试其他名称、编号或稀有度。传说、Mega 等不可交换的形态已排除。'));
    put('exFamily','');$('exNotice').textContent='';return;
  }
  const v=exUI.view,grade=exGrade(id),price=exScore(id,star,now);
  const label=v?(v.have?'已持有 '+v.have+' 只':v.registered?'已登记 · 未持有':'未登记'):'尚未导入摘要';
  put('exSummary','<div class="exGoal"><div><small>'+exFmtId(id)+' · '+REG[DB.mon[id][2]]+' · '+EX_GRADES[grade]+'</small><strong>'+
    esc(exStamp(id,star))+'</strong></div><div><small>目标评分</small><b>'+exValue(price)+'</b></div><div><small>'+label+
    '</small><b>'+(star?'异色':'普通色')+'同档</b></div></div>'+
    (v?.warnings||[]).map(w=>'<div class="exCall exWarn">'+esc(w)+'</div>').join(''));
  const family=Object.keys(PC_EXCHANGE.shiny).map(Number).filter(i=>exRoot(i)===exRoot(id)&&exAllowed(i,star,true));
  put('exFamily',family.length>1?exShortcuts(family,'同系比价'):'');
  $('exNotice').textContent=!s?'可先查询目标评分。导入游戏摘要后，按你实际持有的精灵比较交换与孵蛋路线。':
    (star?'卡洛斯热度 ×'+exValue(exKalos(now))+'，按今天计算。':'普通色按独立规则估值。')+
    (s.trade?' 已读取收藏和占用情况。':' 旧摘要按中性个体值估算，可能漏掉收藏。用 2.1 书签重新提取可补全。');
  if(!on)return;
  exShowOffers();exShowHatch();
}
function setupExchange(){
  setupParentPicks();
  for(const k of ['exStar','exPlain'])$(k).onclick=()=>{exUI.shiny=k==='exStar';renderExchange()};
  $('exQuery').oninput=renderExchange;
  for(const k of ['exTier','exMissing','exSort'])$(k).onchange=renderExchange;
  $('exTarget').onchange=()=>{exUI.want=Number(val('exTarget'));$('exQuery').value='';renderExchange()};
  for(const k of ['exRoute','exFindOwn'])$(k).oninput=()=>{exUI.limits={};exShowOffers()};
  $('exchange').addEventListener('click',e=>{
    const b=e.target.closest?.('button');if(!b)return;
    if(b.dataset.exTarget)exChoose(Number(b.dataset.exTarget));
    if(b.dataset.exParent){
      const pick=exUI.view?.eggs.find(r=>r.unit.ix===+b.dataset.exParent);
      if(pick){
        put('exOpportunity','<div class="exShort"><strong>试排亲本 · '+esc(exStamp(pick.unit.id,true))+'</strong><button id="exResetEgg">回到推荐</button></div>'+exForecast(snap,pick));
        $('exHatch').scrollIntoView?.({block:'start'});
      }
    }
    if(b.id==='exResetEgg')exShowHatch();
    if(b.closest('#exSeeEgg'))$('exHatch').scrollIntoView?.({block:'start'});
    const key=b.dataset.exMore;
    if(key){exUI.limits[key]=(exUI.limits[key]||(key==='eggs'?3:5))+20;
      if(key==='eggs')exShowHatch();else exShowOffers()}
  });
}
