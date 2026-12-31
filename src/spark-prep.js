// Evaluate alternatives before reserving a single gem. A candidate is a species, never a roster UID.
function sparkOwned(s,id){
  let match=null;
  s.mons.forEach(([n,l,r,h,p],ix)=>{
    if(n!==id||!h)return;
    if(!match||match.rank<r||match.rank===r&&match.level<l)match={id,index:ix,rank:r,level:l,place:p};
  });
  return match;
}
function sparkRequest(id){
  if(exAllowed(id,true,true))return id;
  const base=DB.mon[id]?.[1];
  return DB.mon[id]?.[4]==='mega'&&exAllowed(base,true,true)?base:null;
}
function sparkCompare(s,id,now,reserved=new Set()){
  const target=sparkRequest(id),same=sparkOwned(s,id),base=target&&target!==id?sparkOwned(s,target):null;
  const view=!same&&!base&&target?exTarget(s,target,true,now):null;
  const canTrade=view&&!view.lockTarget&&s.trade&&!s.trade.split;
  const options=canTrade?view.offers.filter(o=>!o.locked&&o.demand>=2&&!reserved.has(o.unit.ix)):[];
  const egg=canTrade&&view.eggs.find(o=>!o.locked&&o.demand>=2&&!o.unit.eggDup&&!o.unit.busy);
  const spare=options.find(o=>o.keep<2);
  const direct=spare||options.find(o=>!egg||o.unit.ix!==egg.unit.ix);
  const own=view?.grow.find(o=>o.path.every(e=>!s.mons.some(m=>m[3]&&m[0]===e[0])));
  return {id,target,same,base,view,direct,egg,own};
}
function sparkAlt(p,s){
  if(p.shiny)return '';
  const owned=sparkOwned(s,p.id),target=sparkRequest(p.id);
  const move=owned?'已有闪光 '+PC_RANK[owned.rank]+' · 查看':p.id===132?'野外和双百变怪孵蛋':target?'先查闪光'+cn(target)+'的交换成本':'查看闪光获取限制';
  return '<div><button class="link" data-shine="'+p.id+'">'+esc(move)+' →</button></div>';
}
function openSparkPath(id){
  if(!snap||!DB.mon[id])return;
  const select=(p,k)=>{show(p);$(k).scrollIntoView?.({block:'center'})};
  if(id===132)return select('nursery','dittoGuide');
  if(sparkOwned(snap,id)){
    $('rankSearch').value=String(id);$('rankShiny').checked=true;$('rankFilter').value='';
    if(sparkOwned(snap,id).rank===5){
      $('mquery').value=cn(id);$('pick').value='shiny';return select('box','roster');
    }
    return select('budget','rankSearch');
  }
  const target=sparkRequest(id);
  if(target){ep.active=false;exUI.shiny=true;exChoose(target);select('exchange','exSummary');return}
  note(cn(id)+'不开放指定异色交换。'+locationInfo(id)+'。先核对捕获条件，保留宝石。');
  if(DB.mon[id]?.[4]==='mega'||!HUNT_IDS.includes(id))return;
  show('boss');$('bossType').value='shiny';$('bossType').dispatchEvent(new Event('change'));
  if([...$('huntTarget').options].some(o=>+o.value===id)){
    $('huntTarget').value=String(id);$('huntTarget').dispatchEvent(new Event('change'));
  }
  $('boss').scrollIntoView?.({block:'start'});
}
function sparkPrepTargets(s,group){
  const rows=new Map();
  for(const foe of group)huntTips(foe).forEach((id,k)=>{
    if(!DB.mon[id])return;
    if(!rows.has(id))rows.set(id,{id,who:[],best:k});
    const o=rows.get(id);
    o.who.push(foe);o.best=Math.min(k,o.best);
  });
  return [...rows.values()].map(o=>{
    const mon=sparkOwned(s,o.id),needed=mon?.rank!==5;
    const path=sparkRequest(o.id),via=path&&path!==o.id?sparkOwned(s,path):null;
    // Count distinct matchups before using the client's display order as a tie break.
    const score=100*o.who.length+(mon?50:via?15:path===o.id?30:path?17:0)+(mon?.rank||0)*2-o.best;
    return {...o,mon,needed,path,via,score};
  }).sort((a,b)=>b.score-a.score||a.id-b.id);
}
function sparkMiniCost(id,rank,stock,fuse){
  const g=PC_RARITY[DB.mon[id]?.[3]],types=PC_FACTS.species[id]?.[0]||[];
  if(!types.length||g==null||rank===5)return '';
  const n=stock?types.reduce((sum,t)=>sum+gemSupply(stock,t,g,fuse),0):null;
  const cost=goal=>{const need=(goal*(goal+1)-rank*(rank+1))/2;
    return PC_RANK[goal]+'需 '+need+(n==null?'':n<need?'，缺 '+(need-n):'，够用')};
  return GRADES[g]+types.map(t=>TYPES[t]).join(' / ')+' · '+(rank<4?cost(4)+' · ':'')+cost(5);
}
function renderSparkPrep(s,stock){
  const section=$('shinePrep');
  section.hidden=!s||typeof huntSchedule!=='function'||typeof huntTips!=='function';
  if(section.hidden)return;
  const now=Date.now(),manual=+val('sparkGroup'),cal=huntSchedule(now,s.hunts);
  const group=manual?huntRaidGroup(manual):cal.bosses;
  if(!group?.length){
    put('sparkMatch',empty('当前没有可核实的周二轮换，请在右侧选择一组对手。'));put('sparkSteps','');return;
  }
  const all=sparkPrepTargets(s,group);
  const ready=all.filter(o=>o.mon&&o.mon.rank===5&&o.mon.level>=100);
  const todo=all.filter(o=>o.needed||o.mon?.level<100);
  const nowLabel=(!manual&&cal.week?cal.week+' · ':'')+group.map(cn).join(' / ');
  put('sparkMatch','<p><b>'+esc(nowLabel)+'</b>　按新版推荐名单比较，按覆盖首领数、现有闪光和换入条件排序。不同形态要单独核对 Mega 位。</p>'+
    (ready.length?'<p class="muted">已有五阶满级闪光　'+esc(ready.map(o=>cn(o.id)).join('、'))+'</p>':''));
  // Optional alternatives outside the official twelve. Only show individuals in the imported roster.
  const substitutes=group.includes(71502)?[[452,'Y · 适合用少见毒和恶，给花岩怪留稀有宝石'],[376,'Y · 龙王蝎练级时可先顶替'],[64602,'X · 使用已有的满级打手'],[382,'X · Ⅴ阶时可替换焰白']]:[];
  const extras=substitutes.flatMap(([id,role])=>{
    const m=sparkOwned(s,id);
    if(!m)return [];
    const text=sparkMiniCost(id,m.rank,stock,$('allowFuse').checked);
    const act=m.rank<5&&!pcQueue.some(p=>p.index===m.index)?'<button class="link" data-act="max" data-idx="'+m.index+'">试算到Ⅴ阶</button>':'';
    return ['<div class="v20line"><strong>'+esc(tagMon(s.mons[m.index]))+'</strong><span>'+esc(role)+'</span><span>'+esc(text)+'</span>'+act+'</div>'];
  });
  const wanted=todo.filter(o=>!o.mon&&!o.via&&o.path);
  const keep=todo.filter(o=>o.mon);
  const chosen=[...new Set([...wanted.slice(0,2),...keep.slice(0,3),...todo])].slice(0,6).sort((a,b)=>b.score-a.score);
  const offerText=o=>[cn(o.start),...o.path.map(e=>cn(e[0]))].join(' → ')+ ' · '+exValue(o.score)+' · '+EX_DEMAND[o.demand];
  const reserved=new Set(pcQueue.map(x=>x.index));
  const tile=o=>{
    const {id,mon,via,path,who}=o;
    let label='',detail='',action='',cost='';
    if(mon){
      const hold=rankInfo(s,mon.index)?.blocked;
      label='已有闪光 · '+PC_RANK[mon.rank]+' Lv.'+mon.level;
      detail=(hold?hold+'占用。':'')+(mon.level<100?'先练至 100 级。':'')+(mon.rank===5?'不用再投宝石。':'比较下一阶和五阶预算。');
      if(s.training?.[mon.index]?.untyped)detail='回游戏先为阿尔宙斯选择属性。';
      else if(mon.rank<5&&!pcQueue.some(q=>q.index===mon.index))action='<button data-act="max" data-idx="'+mon.index+'">试算到Ⅴ阶</button>';
    }else if(via){
      label='已有★'+cn(path);
      detail='先核对对应闪光 Mega 石和同队 Mega 位，不急着进化。';
    }else if(path){
      const {own,view,direct,egg}=sparkCompare(s,id,now,reserved);
      if(!own&&direct)reserved.add(direct.unit.ix);
      if(!own&&egg&&(!direct||direct.keep===2))reserved.add(egg.unit.ix);
      label=(direct?'先换★':'目标★')+cn(path)+' · '+exValue(view.price);
      if(!own&&egg&&(!direct||direct.keep===2))label='先孵再换★'+cn(path)+' · '+exValue(view.price);
      if(own){label='已有可进化的闪光';detail=[cn(own.start),...own.path.map(e=>cn(e[0]))].join(' → ');}
      else if(view.lockTarget||!s.trade||s.trade.split)detail='先确认任务资格、地区联通与收藏。';
      else{
        if(egg&&(!direct||direct.keep===2))detail='★'+cn(egg.unit.id)+'孵出★'+offerText(egg)+'。';
        if(direct)detail+=(direct.keep===2?'现货仅此一只，换前确认　':'同系有余量　')+'★'+offerText(direct)+'。';
        else if(!egg)detail='现有筹码无合适的中高需求路线，先看同系和图鉴。';
      }
      if(id!==path)detail+=' 另需同色 Mega 石。';
      action='<button class="link" data-shine="'+id+'">看交换与进化 →</button>';
    }else{
      label='不能指定交换';detail='先保留材料。'+locationInfo(id);
      if(HUNT_IDS.includes(id))action='<button class="link" data-shine="'+id+'">核对捕获 →</button>';
    }
    if(mon||path===id)cost=sparkMiniCost(id,mon?.rank||0,stock,$('allowFuse').checked);
    const whoLabel=who.length>1?who.length+' 个首领共用':cn(who[0]);
    return '<div class="v20tile"><small>'+esc(whoLabel)+'</small><b>★'+esc(cn(id))+'</b><strong>'+esc(label)+'</strong><p>'+esc(detail)+'</p><small>'+esc(cost)+'</small>'+action+'</div>';
  };
  put('sparkSteps',chosen.map(tile).join('')||empty('推荐名单里的闪光都已五阶满级。'));
  if(extras.length)$('sparkSteps').insertAdjacentHTML('beforeend','<div class="v20extra"><h3>超梦备选 · 你已有的闪光</h3><small>以下是推荐名单之外的替补思路，上场前核对占用和游戏内胜率。</small>'+extras.join('')+'</div>');
}
