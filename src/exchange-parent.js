// Evaluate every missing shiny family against the same set of unregistered targets.
// Changes in the projected date affect BOTH sides of each future trade.
const EX_PARENT_DAYS=[0,18,36,null];
const exParentTimes=now=>EX_PARENT_DAYS.map(days=>days===null?null:now+days*86400000);
function exParentPlan(s,now=Date.now(),merge=false){
  const roster=exRoster(s,true),parents=exParents(s,true,roster);
  const num=i=>DB.mon[i]?.[1]??i,key=i=>merge?num(i):i;
  const stamped=new Set([...s.spark,...roster.counts.keys()].map(key));
  const species=Object.keys(PC_EXCHANGE.shiny).map(Number).filter(i=>exAllowed(i,true,true)&&!exQuest(s,i,true));
  const missing=EX_GRADES.map((_,g)=>species.filter(i=>exGrade(i)===g&&!stamped.has(key(i))));
  const pools=missing.map(xs=>[...new Map(xs.map(i=>[key(i),i])).values()]);
  const times=exParentTimes(now);
  const prices=times.map(t=>new Map());
  const price=(i,k)=>{
    const cache=prices[k];
    if(!cache.has(i))cache.set(i,times[k]===null?PC_EXCHANGE.shiny[i]:exScore(i,true,times[k]));
    return cache.get(i);
  };
  const byTier=exGeneralEggs(s,true,now);
  const base=byTier.map((items,g)=>times.map((t,k)=>{
    const best=items.map(x=>x.unit.root).sort((a,b)=>price(b,k)-price(a,k));
    const ids=new Set();
    for(const id of missing[g]){
      const first=best.find(i=>num(i)!==num(id));
      if(first&&exRating(price(first,k),price(id,k),true)===3)ids.add(key(id));
    }
    return {ids,leader:best[0]||0};
  }));
  // Materialize eligible give paths only once. A change of target only changes the
  // demand and the same-number check. Preserve the single-target protection rules.
  const list=(units,egg)=>EX_GRADES.map((_,grade)=>{
    const ctx={s,shiny:true,want:null,grade,now,price:1,roster};
    return units.flatMap(u=>exRoutes(ctx,u,egg)).filter(x=>!x.locked);
  });
  const gifts=list(roster.units.filter(u=>!u.guards.length&&exAllowed(u.id,true)),false);
  const hatch=list(parents,true);
  function pick(id,viaEgg){
    const want=price(id,0),choices=(viaEgg?hatch:gifts)[exGrade(id)];
    let best=null;
    for(const r of choices){
      if(num(r.id)===num(id)||num(r.start)===num(id))continue;
      const demand=exRating(r.score,want,true);
      if(!demand)continue;
      const o={...r,demand,prior:r.prior===null?null:exRating(r.original,want,true)};
      if(!best||(viaEgg?exEggOrder(o,best):exOrder(o,best))<0)best=o;
    }
    return best;
  }
  const families=new Map();
  for(const id of species){
    // Some forms received in a trade evolve immediately. Quote the requested
    // form, determine breeding eligibility from the form that actually arrives.
    const arrival=PC_EXCHANGE.evo[id]?.find(e=>e[3]==='link-cable')?.[0]||id;
    const root=exRoot(arrival),grade=exGrade(root);
    if(roster.family.has(root)||grade<0||!exAllowed(root,true)||exQuest(s,root,true))continue;
    if(PC_NO_EGG.has(arrival)||PC_EXCHANGE.noEgg.includes(arrival)||
       PC_EXCHANGE.questEgg.includes(arrival)&&!s.trade?.eggQuest?.includes(arrival))continue;
    if(!families.has(root))families.set(root,[]);
    const source=pick(id,false),altEgg=pick(id,true);
    const demand=Math.max(source?.demand||0,altEgg?.demand||0);
    const direct=source?.demand||0;
    families.get(root).push({parent:id,arrival,source,altEgg,demand,direct,price:price(id,0),tier:exGrade(id)});
  }
  const rows=[];
  for(const [root,options] of families){
    const grade=exGrade(root);
    // Prefer an obtainable evolved parent over taking up the hatchling's own slot.
    // Within comparable demand, save the scarcer daily trade allowance.
    const priority=x=>x.demand>=2?0:x.demand?1:2;
    options.sort((a,b)=>priority(a)-priority(b)||(a.arrival===root)-(b.arrival===root)||
      (a.direct<2)-(b.direct<2)||a.tier-b.tier||b.demand-a.demand||a.price-b.price||a.parent-b.parent);
    const first=options[0];
    const stats=times.map((t,k)=>{
      const score=price(root,k),existing=base[grade][k].ids;
      const hit=new Map();
      for(const id of missing[grade]){
        if(num(root)!==num(id)&&exRating(score,price(id,k),true)===3&&!hit.has(key(id)))hit.set(key(id),id);
      }
      const targets=[...hit.values()],extra=targets.filter(id=>!existing.has(key(id)));
      return {score,high:targets.length,total:pools[grade].length,gain:extra.length,targets,extra,
        after:targets.filter(id=>key(id)!==key(first.arrival)&&key(id)!==key(first.parent)).length};
    });
    rows.push({root,grade,options,...first,stats});
  }
  const plan={rows,pools,base,times,merge,owned:roster.family.size,now};
  rows.sort(exParentOrder(0,'gain'));
  return plan;
}
function exParentOrder(k,mode='gain'){
  const future=row=>mode==='gain'&&k<3?Math.max(...row.stats.slice(k+1).map(t=>t.gain/Math.max(1,t.total))):0;
  return (a,b)=>{
    const x=a.stats[k],y=b.stats[k],diff=mode==='high'?y.high-x.high:
      (y.gain/Math.max(1,y.total)-x.gain/Math.max(1,x.total));
    return (!a.demand)-(!b.demand)||diff||future(b)-future(a)||y.high-x.high||b.stats[2].high-a.stats[2].high||
      (a.direct<2)-(b.direct<2)||y.score-x.score||a.price-b.price||a.root-b.root;
  };
}
