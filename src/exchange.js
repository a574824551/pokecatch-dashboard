// Local estimates for specified trades. All roster references are indices in a sanitized summary.
const EX_GRADES=['常见','少见','稀有'], EX_DEMAND=['无人需要','需求低','有需求','需求高'];
const exGrade=id=>['common','uncommon','rare'].indexOf(DB.mon[id]?.[3]);
const exRoot=id=>PC_ROOTS[id]??id;
const exStamp=(id,shiny)=>(shiny?'★':'')+cn(id);
const exValue=(n)=>Number.isFinite(n)?n.toFixed(2):'—';
function exKalos(now){
  const day=Math.max(0,Math.floor((now-Date.parse(PC_EXCHANGE.kalosSince))/86400000));
  return 1+2*Math.pow(.5,day/18);
}
function exScore(id,shiny,now,iv=null){
  const base=(shiny?PC_EXCHANGE.shiny:PC_EXCHANGE.normal)[id];
  if(!(base>0))return 0;
  return base*(shiny&&DB.mon[id]?.[2]===5?exKalos(now):1)*
    (Number.isInteger(iv)&&iv>=0&&iv<=186 ? .9+.2*(iv/186):1);
}
function exRating(give,want,shiny){
  if(!(give>0&&want>0))return 0;
  const ratio=give/want;
  if(shiny)return ratio>=2.5?3:ratio>=.8?2:ratio>=.45?1:0;
  const wait=8*Math.pow(want/give,2.5);
  return wait<=5?3:wait<=20?2:wait<=60?1:0;
}
function exAllowed(id,shiny,request=false){
  const d=PC_EXCHANGE;
  return exGrade(id)>=0&&!d.blocked.includes(id)&&(!request||!d.noRequest.includes(id))&&
    (!shiny||!d.noShiny.includes(id))&&!!(shiny?d.shiny:d.normal)[id];
}
function exQuest(s,id,shiny){
  if(!PC_EXCHANGE.quest.includes(id))return '';
  if(!s?.trade)return '任务资格待确认';
  if((shiny?s.trade.quest:s.trade.solo)?.includes(id))return '';
  return shiny?'需解锁异色任务':'普通色受任务限制';
}
const exPathsCache=new Map();
function exPaths(id){
  if(exPathsCache.has(id))return exPathsCache.get(id);
  const routes=[];
  function visit(k,path){
    routes.push({id:k,path});
    if(path.length===4)return;
    for(const edge of PC_EXCHANGE.evo[k]||[]){
      const to=edge[0];
      if(!DB.mon[to]||to===id||path.some(e=>e[0]===to)||PC_EXCHANGE.blocked.includes(to))continue;
      visit(to,path.concat([edge]));
    }
  }
  visit(id,[]);exPathsCache.set(id,routes);
  return routes;
}
function exRoster(s,shiny){
  const units=[],counts=new Map(),family=new Map(),all=new Set(),fav=new Set(s.trade?.fav),noEgg=new Set(s.trade?.noEgg);
  for(const [ix,[id,l,r,h,p]] of s.mons.entries()){
    if(!DB.mon[id])continue;
    all.add(id);
    if(!!h!==shiny)continue;
    const root=exRoot(id);
    counts.set(id,(counts.get(id)||0)+1);family.set(root,(family.get(root)||0)+1);
    const trained=s.training?.[ix],blocked=s.trade?.blocked?.[ix];
    const busy=p===-1?'培育屋':p===-2?'挖矿中':p===-3?'寄存中':p>0?'队伍第 '+p+' 位':trained?.factory?'糖果工厂':'';
    const guards=[busy,fav.has(ix)&&'收藏',r>0&&('已升'+PC_RANK[r]+'阶'),trained?.down&&'已调口味',
      trained?.off?.length&&'已调招式',blocked==='last'&&'最后一名队员',blocked==='quest'&&'任务限制'].filter(Boolean);
    units.push({ix,id,l:l||0,r,p,root,guards,busy,fav:fav.has(ix),iv:s.trade?.iv?.[ix]??null,noEgg:noEgg.has(ix)});
  }
  for(const u of units){
    u.copies=counts.get(u.id);u.family=family.get(u.root);
    u.keep=u.copies>1?0:u.family>1?1:2;
  }
  return {units,counts,family,all};
}
function exRouteCost(path,level){
  let item=0,lvl=level;
  for(const [,text,min,key,party] of path){
    lvl=Math.max(lvl,min||0);
    item+=key?16:party?7:!min&&text?5:0;
  }
  return item+lvl-level+path.length*3;
}
// Keep effort and loss separate from demand. Neither is a client success probability.
function exOrder(a,b,sort='value'){
  const best=sort==='score';
  // An extra demand tier can justify a free evolution, but never losing a spare.
  const risk=x=>x.keep*20+Math.min(9,x.effort/4)+Math.min(6,x.unit.l/16)-(x.demand===3?1.5:0);
  return (a.locked-b.locked)||((a.demand===0)-(b.demand===0))||
    (best?b.score-a.score:((a.demand===1)-(b.demand===1))||risk(a)-risk(b)||b.demand-a.demand)||
    b.score-a.score||a.unit.ix-b.unit.ix||a.id-b.id;
}
function exRoutes(ctx,u,egg=false){
  const {s,shiny,want,grade,now,price,roster}=ctx;
  const start=egg?u.root:u.id,level=egg?5:u.l,iv=egg?null:u.iv;
  const original=exScore(start,shiny,now,iv),scoreHere=exGrade(start)===grade&&start!==want&&exAllowed(start,shiny);
  const choices=[];
  for(const {id,path} of exPaths(start)){
    if(!egg&&u.r>0&&path.length)continue;
    if(exGrade(id)!==grade||(want!=null&&DB.mon[id][1]===DB.mon[want][1])||!exAllowed(id,shiny))continue;
    const score=exScore(id,shiny,now,iv),demand=exRating(score,price,shiny);
    const quest=exQuest(s,id,shiny),issues=egg?[]:u.guards.slice();
    if(quest)issues.push(quest);
    const conflict=path.some(e=>roster.counts.has(e[0]));
    if(conflict)issues.push('进化形已持有，先确认容量');
    if(path.some(e=>e[4]&&!roster.all.has(e[4])))issues.push('缺少同行精灵');
    const effort=exRouteCost(path,level);
    const prior=scoreHere?exRating(original,price,shiny):null;
    choices.push({id,start,unit:u,path,score,demand,prior,original,issues,locked:!!issues.length,
      keep:egg?0:u.keep,effort,egg});
  }
  return choices;
}
function exParents(s,shiny,roster=exRoster(s,shiny)){
  const roots=new Map();
  const helpers=new Set((s.nursery?.supports||[]).map(h=>s.parents[h.slot]).filter(Boolean).map(([id,star])=>id+'/'+star));
  for(const u of roster.units){
    if(u.p===-1&&helpers.has(u.id+'/'+Number(shiny)))continue;
    if(u.noEgg||u.id===132||PC_NO_EGG.has(u.id)||PC_EXCHANGE.noEgg.includes(u.id)||
       !DB.mon[u.root]||exGrade(u.root)<0||u.p===-3)continue;
    if(PC_EXCHANGE.questEgg?.includes(u.id)&&!s.trade?.eggQuest?.includes(u.id)&&u.p!==-1)continue;
    const old=roots.get(u.root);
    const weight=v=>v.p===-1?0:!v.busy?1:v.p>0?2:3;
    if(!old||weight(u)<weight(old)||weight(u)===weight(old)&&u.r<old.r)roots.set(u.root,u);
  }
  return [...roots.values()].map(u=>({...u,eggDup:roster.counts.has(u.root)}));
}
function exEggOrder(a,b){
  const cost=x=>(x.unit.eggDup?3:0)+(x.unit.busy&&x.unit.p!==-1?1:0);
  return a.locked-b.locked||b.demand-a.demand||cost(a)-cost(b)||a.effort-b.effort||b.score-a.score||a.unit.id-b.unit.id;
}
function exGeneralEggs(s,shiny=true,now=Date.now()){
  const roster=exRoster(s,shiny),parents=exParents(s,shiny,roster);
  return EX_GRADES.map((_,i)=>parents.filter(u=>exGrade(u.root)===i&&exAllowed(u.root,shiny)&&!exQuest(s,u.root,shiny))
    .map(unit=>({unit,score:exScore(unit.root,shiny,now)})).sort((a,b)=>b.score-a.score||a.unit.id-b.unit.id));
}
function exTarget(s,want,shiny=true,now=Date.now(),sort='value'){
  if(!exAllowed(want,shiny,true))return null;
  const roster=exRoster(s,shiny),grade=exGrade(want),price=exScore(want,shiny,now);
  const ctx={s,want,shiny,now,grade,roster,price},offers=[],eggs=[],self=[],grow=[];
  const warnings=[],link=(PC_EXCHANGE.evo[want]||[]).find(e=>e[3]==='link-cable');
  const targetQuest=exQuest(s,want,shiny);
  if(targetQuest)warnings.push(targetQuest+'，先核对游戏内可选范围。');
  if(s.trade?.split)warnings.push('地区尚未联通，只能在当前一侧的范围内交换。');
  if(roster.counts.has(want)||link&&roster.counts.has(link[0]))warnings.push('已持有同色目标或接收后的形态，先核对预览，避免转为家族经验。');
  if(link)warnings.push('交换收到后可能自动进化成'+cn(link[0])+'，以接收预览为准。');
  for(const u of roster.units){
    if(!u.r&&!u.guards.length&&u.id!==want){
      const own=exPaths(u.id).find(x=>x.id===want);
      if(own)grow.push({unit:u,start:u.id,...own});
    }
    if(!exAllowed(u.id,shiny)||DB.mon[u.id][1]===DB.mon[want][1])continue;
    const paths=exRoutes(ctx,u).sort((a,b)=>exOrder(a,b,sort));
    if(paths.length)offers.push({...paths[0],other:paths.slice(1)});
  }
  for(const u of exParents(s,shiny,roster)){
    const own=exPaths(u.root).find(x=>x.id===want);
    if(own){self.push({unit:u,start:u.root,path:own.path,id:want});continue}
    const best=exRoutes(ctx,u,true).filter(x=>x.demand).sort(exEggOrder)[0];
    if(best)eggs.push(best);
  }
  offers.sort((a,b)=>exOrder(a,b,sort));eggs.sort(exEggOrder);
  return {want,price,shiny,grade,now,offers,eggs,self,grow,warnings,registered:(shiny?s.spark:s.dex).includes(want),
    have:roster.counts.get(want)||0,owned:roster.units.length,lockTarget:!!targetQuest};
}
