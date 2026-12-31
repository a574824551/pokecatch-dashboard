// One joint plan for the visible round. Never submit anything to the game.
const MINE_TYPES=Object.fromEntries(Object.entries(PC_PITS.themes).map(([k,v])=>[k,v.types]));
function tripWaves(m,preview=false){
  if(!m?.slots?.length||m.remaining==null)return [];
  const n=m.slots.length,parts=[],free=preview?n:m.slots.filter(x=>x.status==='idle').length;
  let left=m.remaining;
  if(free&&left){parts.push(Math.min(free,left));left-=parts[0]}
  while(left>0){parts.push(Math.min(left,n));left-=n}
  return parts;
}
function collectTime(m,now){
  if(!m)return '';
  if(m.resetAt&&now>=m.resetAt)return '已跨日，请重新读取';
  const active=m.slots.filter(x=>x.status==='active');
  if(!active.length)return m.slots.some(x=>x.status==='ready')?'在外队伍都可领取':'';
  if(active.some(x=>x.end==null))return '归来时间未读全';
  const last=Math.max(...active.map(x=>x.end));
  return last<=now?'已过预计齐收时间，请重读':'预计 '+stamp(last)+' 齐收 · 约 '+Math.ceil((last-now)/60000)+' 分钟后';
}
const mineMemberKey=m=>m.join('/');
function mineProfile(m,key,s,ix,loan,shinyRates,godBonus=0){
  const [id,lv,rank,shiny]=m,meta=DB.mon[id],facts=PC_FACTS.species[id];
  if(!meta||!facts||!lv||rank==null||rank>5||lv>100)return null;
  const [types,base,learn,single]=facts;
  const training=loan?null:s.training?.[ix];
  const mult=(1+(shiny?(loan?0.1:shinyRates[meta[2]]||0):0))*(1+godBonus)*1.15**rank;
  const [hp,atk,def,spa,spd,spe]=base.map((v,k)=>{
    const stat=PC_STATS[k-1],w=(training?.up?.[stat]||0)/25;
    const taste=k===0?1:training?.down===stat ? .8 : 1+.2*w*(1.6-.6*w);
    return Math.floor((Math.floor(2*v*lv/100)+(k?5:lv+10))*mult*taste);
  });
  const stats=[hp,atk,def,spa,spd,spe],moves=pitMoves(types,learn,stats,lv,training?.off);
  if(!moves.length)return null;
  const maxHp=hp*Math.min(2.5,1+.015*lv)*1.1;
  const bulk=Math.sqrt(maxHp*(def+spd)/2);
  const power={};
  for(const target of Object.keys(TYPES)){
    let best=0;
    for(const {type,force,hit} of moves)best=Math.max(best,force*hit*(PC_FACTS.chart[type]?.[target]??1));
    const incoming=types.reduce((v,t)=>v*(PC_FACTS.chart[target]?.[t]??1),1);
    power[target]=Math.sqrt(best*bulk/(.7+incoming))*(1+Math.min(.14,spe/3000))*1.04**(lv-100);
  }
  return {key,id,rank,shiny,lv,ix,loan,power,stats,types,maxHp,moves,match:new Map(),ident:meta[4]==='mega'?'mega':single?'single'+single:id+'/'+shiny,
    label:(loan?'借 #'+(loan.no||'?')+' ':'')+(shiny?'★':'')+cn(id)+' '+(rank?PC_RANK[rank]:'')+' Lv.'+lv};
}
function mineCompatible(team,x){
  return team.every(m=>m.key!==x.key&&m.ident!==x.ident&&!(m.loan&&x.loan)&&
    ![[643,64602],[644,64601]].some(([a,b])=>m.id===a&&x.id===b||m.id===b&&x.id===a));
}
function mineRoster(s,{hold,protect,borrow,exclude}){
  const m=s.mines,blocked=new Map(),spent=new Set(m.usedIndices||[]);
  if(!m.usedIndices)for(const row of m.used||[])blocked.set(mineMemberKey(row),(blocked.get(mineMemberKey(row))||0)+1);
  // Arceus can change to other owned forms of its color while exploring.
  // It consumes that color's single daily use. Count each rank-V form once.
  const god=row=>DB.mon[row[0]]?.[1]===493,colors=new Set((m.used||[]).filter(god).map(row=>+!!row[3]));
  const forms=new Set(),faces=new Map();
  s.mons.forEach((row,i)=>{
    if(!god(row))return;
    if(row[2]===5&&row[4]!==-3)forms.add(row[0]);
    if(spent.has(i)||row[4]===-2||hold&&row[4]>0||protect.includes(i)||exclude.has('m'+i))colors.add(+!!row[3]);
  });
  const godBonus=forms.size>=18 ? .2 : forms.size*.01;
  const rates=getDex(s).rs.map((r,i)=>Math.min(.2,.02*Math.floor(10*r.shiny/DB.limits[i])));
  const candidates=[];
  for(let i=0;i<s.mons.length;i++){
    const row=s.mons[i],pos=row[4],signature=mineMemberKey(row.slice(0,4));
    if(blocked.get(signature)){blocked.set(signature,blocked.get(signature)-1);continue}
    if(god(row)&&colors.has(+!!row[3])||s.training?.[i]?.untyped||spent.has(i)||pos<0||hold&&pos>0||protect.includes(i)||s.training?.[i]?.factory||exclude.has('m'+i))continue;
    const x=mineProfile(row,'m'+i,s,i,null,rates,god(row)?godBonus:0);
    if(!x)continue;
    if(!god(row)){candidates.push(x);continue}
    const color=+!!x.shiny;
    if(!faces.has(color))faces.set(color,[]);
    faces.get(color).push(x);
  }
  for(const list of faces.values()){
    list.sort((a,b)=>b.lv-a.lv||b.rank-a.rank);
    const [main,...other]=list;
    if(other.length){
      main.faces=other;
      for(const type in main.power)main.power[type]=Math.max(...list.map(x=>x.power[type]));
      main.label+='（同色共 '+list.length+' 形态）';
    }
    candidates.push(main);
  }
  const limits=new Map(),taken=new Map();
  for(const f of m.friends||[]){
    if(f.left!=null)limits.set(f.no,Math.min(limits.get(f.no)??3,f.left));
    if(f.state==='busy'||f.state==='used')taken.set(f.no,(taken.get(f.no)||0)+1);
  }
  if(borrow)for(const [i,f] of (m.friends||[]).entries()){
    const left=limits.get(f.no)??Math.max(0,3-(taken.get(f.no)||0));
    if(f.state!=='ready'||!f.no||!left||exclude.has('f'+i)||PC_RARITY[DB.mon[f.id]?.[3]]>=3)continue;
    const x=mineProfile([f.id,f.level,f.rank,f.shiny],'f'+i,s,null,{...f,left},rates);if(x)candidates.push(x);
  }
  return candidates;
}
// Screen individual candidates, then score complete triples against specific dual
// types. Keep alternatives that still work when earlier pits use the top picks.
function pitTriples(pool,roster,goal){
  const ignoreLoan=goal==='geodes'||goal==='depth';
  const affinity=x=>pool.types.reduce((a,t)=>a+x.power[t],0)*(ignoreLoan?1:1+(x.loan?.bonus||0)/250);
  const ranked=roster.map(x=>({x,score:affinity(x)})).sort((a,b)=>b.score-a.score);
  const chosen=[];
  for(const loan of [false,true]){
    const group=ranked.filter(t=>!!t.x.loan===loan);
    const head=new Set(group.slice(0,loan?10:18));
    for(const t of pool.types)for(const u of group.slice().sort((a,b)=>b.x.power[t]-a.x.power[t]).slice(0,2))head.add(u);
    // Include alternatives if an entire shortlist is Mega or a repeated form.
    const ids=new Set([...head].map(t=>t.x.ident));
    for(const u of group)if(ids.size<12&&!ids.has(u.x.ident)){head.add(u);ids.add(u.x.ident)}
    chosen.push(...Array.from(head,t=>t.x));
  }
  const ids=pool.guard.concat(Array.from({length:16},(_,k)=>pool.wild[Math.floor(k*pool.wild.length/16)]));
  const vectors=chosen.map(x=>ids.map(id=>Math.log1p(pitMatch(x,id).quality)));
  const rows=[];
  for(let a=0;a<chosen.length&&!chosen[a].loan;a++)for(let b=a+1;b<chosen.length&&!chosen[b].loan;b++){
    const pair=[chosen[a],chosen[b]];if(!mineCompatible([pair[0]],pair[1]))continue;
    for(let c=b+1;c<chosen.length;c++){
      const third=chosen[c];if(!mineCompatible(pair,third))continue;
      let sum=0,worst=Infinity;
      for(let i=0;i<ids.length;i++){
        const x=vectors[a][i],y=vectors[b][i],z=vectors[c][i],best=Math.max(x,y,z);
        const v=.63*best+.37*(x+y+z)-.12*Math.min(x,y,z);
        sum+=v*(i<pool.guard.length?2:1);worst=Math.min(worst,v);
      }
      const score=(sum+6*worst)*(1+(third.loan?.bonus||0)/(ignoreLoan?Infinity:goal==='shards'?100:300));
      rows.push({team:[...pair,third],score});
    }
  }
  rows.sort((a,b)=>b.score-a.score);
  return rows;
}
function pitShortlist(rows){
  const shortlist=new Set(rows.slice(0,7)),seen=new Set(),blocked=new Set();
  let plain=0;
  for(const row of rows){
    if(!row.team[2].loan&&plain++<3)shortlist.add(row);
    if(shortlist.size<26&&row.team.some(x=>!seen.has(x.key))){
      shortlist.add(row);for(const x of row.team)seen.add(x.key);
    }
    if(blocked.size<15&&row.team.every(x=>!blocked.has(x.key))){
      shortlist.add(row);for(const x of row.team)blocked.add(x.key);
    }
  }
  return shortlist;
}
function pitUtility(e,goal){
  if(goal==='depth')return e.depth+.18*e.lo+20*e.p300+9*e.p250+5*e.p200;
  // Optimize direct drops of supreme geodes. Lower tiers only break ties.
  if(goal==='geodes')return e.geodes[4]+e.geodes[3]*1e-4+e.geodes[2]*1e-6;
  if(goal==='shards')return e.shards;
  if(goal==='speed')return e.shards*60/e.minutes;
  return e.shards*.55+e.depth*.22+e.lo*.05+5*e.p250+8*e.p300-.09*e.minutes;
}
function pitEvaluate(row,pool,starts,goal,runs){
  // Estimate every unlocked start via shared observed endpoints. Re-sample at
  // the chosen start so displayed outcomes never count floors skipped by the team.
  const base=starts.at(-1),initial=starts.includes(100)?100:starts.includes(50)?50:base;
  let e=pitEstimate(row.team,pool,initial,runs);
  if(starts.length>1&&e.lo<initial+3)return pitEvaluate(row,pool,[1],goal,runs);
  let best=e.start,top=pitUtility(e,goal);
  const bonus=row.team.find(x=>x.loan)?.loan.bonus||0;
  for(const start of starts){
    if(start===initial||start>e.lo||goal==='depth'&&start>initial)continue;
    const wall=PIT_WALL[PIT_STARTS.indexOf(start)];
    const delta=(PIT_WALL[PIT_STARTS.indexOf(initial)]-wall)*Math.max(0,Math.min(250,e.depth)-initial);
    const minutes=Math.max(1,e.minutes-((start-initial)*(wall+12)+delta)/60);
    const score=pitUtility({...e,start,minutes,...pitLoot(start,e.depth,bonus,pool.supreme)},goal);
    if(score>top){best=start;top=score}
  }
  if(best!==initial)e=pitEstimate(row.team,pool,best,runs);
  return {...row,...e,score:pitUtility(e,goal),loan:row.team.find(x=>x.loan)?.loan};
}
function pitCanAdd(team,used,counts){
  return team.every(x=>!used.has(x.key)&&(!x.loan||(counts.get(x.loan.no)||0)<x.loan.left));
}
function pitAdd(team,used,counts,sign){
  for(const x of team){
    if(sign>0)used.add(x.key);else used.delete(x.key);
    if(x.loan)counts.set(x.loan.no,(counts.get(x.loan.no)||0)+sign);
  }
}
// Branch-and-bound over all known pit subsets and their shortlisted lineups.
// A legal complete team always beats a vacancy, including on very short rosters.
function pitJoint(groups,n,goal){
  const used=new Set(),counts=new Map(),chosen=[];
  let best=[],high=-Infinity;
  const bound=(i,left)=>groups.slice(i).map(g=>g.choices[0]?.score??0).sort((a,b)=>b-a).slice(0,left).reduce((a,b)=>a+b,0);
  const bounds=groups.map((_,i)=>Array.from({length:n+1},(_,k)=>bound(i,k)));
  function visit(i,score,slow,shards){
    if(i===groups.length||chosen.length===n){
      // The round is opened together. A fast, weak team sitting idle for
      // the other three must not inflate the apparent yield per hour.
      const value=goal==='speed'?shards*60/Math.max(1,slow):score-(goal==='balanced' ? .12*slow : 0);
      if(chosen.length>best.length||chosen.length===best.length&&value>high){high=value;best=chosen.slice()}
      return;
    }
    if(chosen.length+groups.length-i<best.length)return;
    if(best.length===n&&score+bounds[i][n-chosen.length]<=high)return;
    for(const row of groups[i].choices){
      if(!pitCanAdd(row.team,used,counts))continue;
      pitAdd(row.team,used,counts,1);chosen.push(row);
      visit(i+1,score+row.score,Math.max(slow,row.minutes),shards+(row.shards||0));
      chosen.pop();pitAdd(row.team,used,counts,-1);
    }
    if(!groups[i].locked)visit(i+1,score,slow,shards);
  }
  visit(0,0,0,0);return best;
}
function proposeMines(s,{hold=true,borrow=true,reserve=true,protect=[],now=Date.now(),exclude=[],preview=false,goal='balanced',start=0,manual={}}={}){
  const m=s?.mines,empty={picks:[],reserved:[],reason:'',preview,goal};
  if(!m||!m.slots.length||m.remaining==null)return {...empty,reason:'没有完整的坑位和剩余次数。'};
  if(m.resetAt&&now>=m.resetAt)return {...empty,reason:'已经跨日，重新读取后再排队。'};
  if(!m.remaining)return {...empty,reason:'今天的次数已经用完。'};
  const idle=m.slots.filter(x=>x.status==='idle'||preview&&['ready','active'].includes(x.status))
    .map(x=>x.status==='idle'?x:{...x,theme:x.next});
  const bays=idle.map(x=>!x.theme&&Object.hasOwn(MINE_TYPES,manual[x.index])?
    {...x,theme:manual[x.index],manual:true}:x).filter(x=>Object.hasOwn(MINE_TYPES,x.theme)).sort((a,b)=>a.index-b.index);
  if(!idle.length)return {...empty,reason:'没有空闲坑。可以勾选预排，收回后再核对。'};
  if(!bays.length)return {...empty,reason:'未读到坑型。请用 1.6 版重新提取，或在上面按游戏画面手动补选。'};
  const warnings=[],starts=pitStarts(s),n=Math.min(m.remaining,bays.length);
  if(start&&!starts.includes(start))return {...empty,reason:'这个起层尚未解锁或摘要未记录，请改成自动推荐。'};
  if(preview&&idle.some(x=>x.status!=='idle'))warnings.push('预排含尚未收回的坑，领取后请重新确认坑型和可借名单。');
  if(bays.some(x=>x.manual))warnings.push('部分坑型为手动补选，仅用于本次试算。');
  if(idle.length>bays.length)warnings.push('跳过未读到主题的 '+idle.filter(x=>!bays.some(b=>b.index===x.index)).map(x=>x.index).join('、')+' 号坑，请用 1.6 版重新提取。');
  const candidates=mineRoster(s,{hold,borrow,protect,exclude:new Set(exclude)});
  const normal=bays.find(b=>b.theme==='galleries'),reserved=[];
  const core=reserve&&(normal||m.remaining>bays.length)?[72481,64602,376].map(id=>
    candidates.filter(x=>x.id===id&&x.lv===100&&x.rank>=4&&(id===376?!!x.loan:!x.loan))
      .sort((a,b)=>b.rank-a.rank||b.shiny-a.shiny)[0]):[];
  const lock=normal&&core.length===3&&core.every(Boolean);
  if(!normal)reserved.push(...core.filter(Boolean));
  const available=candidates.filter(x=>!reserved.includes(x)&&!(lock&&core.includes(x)));
  const groups=bays.map(b=>{
    const pool=pitPool(b.theme,s),locked=lock&&normal===b;
    const rows=locked?[{team:core}]:pitTriples(pool,available,goal);
    return {b,pool,locked,rows,short:pitShortlist(rows)};
  });
  groups.sort((a,b)=>Number(b.locked)-Number(a.locked));
  // Seed multiple fully disjoint allocations, including alternatives for limited loans.
  for(let j=0;j<groups.length;j++){
    const used=new Set(),counts=new Map();
    if(lock)pitAdd(core,used,counts,1);
    for(let k=0;k<groups.length;k++){
      const g=groups[(j+k)%groups.length];if(g.locked)continue;
      const candidate=g.rows.find(r=>pitCanAdd(r.team,used,counts));
      if(candidate){g.short.add(candidate);pitAdd(candidate.team,used,counts,1)}
    }
  }
  for(const g of groups){
    g.choices=[...g.short].map(r=>({...g.b,...pitEvaluate(r,g.pool,start?[start]:starts,goal,20)})).sort((a,b)=>b.score-a.score);
  }
  let first=pitJoint(groups,n,goal);
  // Compare equally sampled finalists. Keep a feasible complete assignment
  // through every stage, plus the closest teams without shared individuals.
  for(const runs of [60,160]){
    for(const g of groups){
      const top=new Set([...g.choices.slice(0,runs===60?9:3),...first.filter(r=>r.index===g.b.index)]);
      const used=new Set(),counts=new Map();
      for(const r of first)if(r.index!==g.b.index)pitAdd(r.team,used,counts,1);
      for(const r of g.choices.filter(r=>pitCanAdd(r.team,used,counts)).slice(0,runs===60?5:2))top.add(r);
      g.choices=[...top].map(r=>pitEvaluate(r,g.pool,start?[start]:starts,goal,runs))
        .sort((a,b)=>b.score-a.score);
    }
    first=pitJoint(groups,n,goal);
  }
  const picks=first.sort((a,b)=>b.minutes-a.minutes||a.index-b.index);
  if(picks.length<n)warnings.push('部分坑位凑不齐队伍。可减少预留精灵，或打开好友借宠页再提取。');
  const minutes=Math.max(0,...picks.map(p=>p.minutes));
  const wait=preview?Math.max(0,...m.slots.filter(x=>x.status==='active'&&x.end).map(x=>x.end-now)):0;
  if(minutes&&m.resetAt&&now+wait+minutes*60000>=m.resetAt)warnings.push('预计齐收会跨日。若还有剩余次数，注意在刷新前派完。');
  const geodes=Array.from({length:5},(_,i)=>picks.reduce((a,x)=>a+x.geodes[i],0));
  const rareCandy=picks.reduce((a,x)=>a+x.rareCandy,0);
  return {picks,reserved,geodes,rareCandy,reason:warnings.join(' '),goal,preview,minutes,
    skipped:bays.filter(b=>!picks.some(p=>p.index===b.index)),shards:picks.reduce((a,x)=>a+x.shards,0)};
}
function pitSummary(p){
  return p.start+' 层起 · 平均 '+p.depth+' 层 · 约 '+p.minutes+' 分钟 · 碎片约 '+Math.round(p.shards)+' · 至尊晶洞约 '+p.geodes[4].toFixed(2);
}
function mineDraftLines(s,plan){
  const m=s?.mines;if(!m)return [];
  if(m.resetAt&&Date.now()>=m.resetAt)return ['已跨日，请重新读取矿坑。'];
  const lines=[['剩余批次 '+(tripWaves(m,plan.preview).join('＋')||'—'),collectTime(m,Date.now())].filter(Boolean).join(' · ')];
  if(plan.reason)lines.push(plan.reason);
  if(plan.reserved.length)lines.push('留给普通坑 · '+plan.reserved.map(x=>x.label).join(' / '));
  for(const p of plan.picks)lines.push(p.index+'号 '+mineName(p.theme)+' · '+p.team.map(x=>x.label).join(' / ')+' ｜ '+pitSummary(p));
  if(plan.picks.length)lines.push('本地估算 · 最慢一队约 '+plan.minutes+' 分钟 · 合计约 '+Math.round(plan.shards)+' 碎片，按耗时从长到短手动派出。');
  return lines;
}
