// A fast offline shortlist, not a battle simulator. No game calls, timers or dispatch actions.
const MINE_TYPES={galleries:['normal','bug','flying'],flooded:['water','grass','electric'],
  volcanic:['fire','rock','ground'],crystal:['ice','psychic','steel'],dark:['ghost','dark','poison'],ancient:['dragon','fighting','fairy']};
function tripWaves(m){
  if(!m?.slots?.length||m.remaining==null)return [];
  const n=m.slots.length,parts=[],free=m.slots.filter(x=>x.status==='idle').length;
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
function mineProfile(m,key,s,ix,loan,shinyRates){
  const [id,lv,rank,shiny]=m,meta=DB.mon[id],facts=PC_FACTS.species[id];
  if(!meta||!facts||!lv||rank==null||rank>5||lv>100)return null;
  const [types,base,learn,single]=facts;
  const training=loan?null:s.training?.[ix];
  const mult=(1+((shiny&&!loan)?shinyRates[meta[2]]||0:0))*1.15**rank;
  const [hp,atk,def,spa,spd,spe]=base.map((v,k)=>{
    const stat=PC_STATS[k-1],taste=k===0?1:training?.down===stat?0.8:1+tastePct(training?.up[stat])/100;
    return (Math.floor(2*v*lv/100)+(k?5:lv+10))*mult*taste;
  });
  const attacks={};
  for(let j=0;j<learn.length;j+=2){
    if(learn[j]>lv)continue;
    const move=PC_MOVE_LIST[learn[j+1]];
    if(training?.off.includes(move))continue;
    const [,type,phys,weight]=PC_FACTS.moves[move];
    const power=weight*(phys?atk:spa)*(types.includes(type)?1.5:1);
    attacks[type]=Math.max(attacks[type]||0,power);
  }
  if(!Object.keys(attacks).length)return null;
  const power={};
  for(const target of Object.keys(TYPES)){
    let best=0;
    for(const [type,raw] of Object.entries(attacks))best=Math.max(best,raw*(PC_FACTS.chart[type]?.[target]??1));
    const incoming=types.reduce((v,t)=>v*(PC_FACTS.chart[target]?.[t]??1),1);
    const bulk=Math.sqrt(hp*(def+spd)/2);
    power[target]=Math.sqrt(best*bulk/(.7+incoming))*(1+Math.min(.14,spe/3000));
  }
  return {key,id,rank,shiny,lv,ix,loan,power,ident:meta[4]==='mega'?'mega':single?'single'+single:id+'/'+shiny,
    label:(loan?'借 #'+(loan.no||'?')+' ':'')+(shiny?'★':'')+cn(id)+' '+(rank?PC_RANK[rank]:'')+' Lv.'+lv};
}
function mineCompatible(team,x){
  return team.every(m=>m.key!==x.key&&m.ident!==x.ident&&!(m.loan&&x.loan)&&
    ![[643,64602],[644,64601]].some(([a,b])=>m.id===a&&x.id===b||m.id===b&&x.id===a));
}
function proposeMines(s,{hold=true,borrow=true,reserve=true,protect=[],now=Date.now()}={}){
  const m=s?.mines,empty={picks:[],reserved:[],reason:''};
  if(!m||!m.slots.length||m.remaining==null)return {...empty,reason:'没有完整的坑位和剩余次数。'};
  if(m.resetAt&&now>=m.resetAt)return {...empty,reason:'已经跨日，重新读取后再排队。'};
  if(!m.remaining)return {...empty,reason:'今天的次数已经用完。'};
  const bays=m.slots.filter(x=>x.status==='idle'&&MINE_TYPES[x.theme]).sort((a,b)=>a.index-b.index);
  if(!bays.length)return {...empty,reason:'没有可派的空闲坑，等收回后重新读取。'};
  const active=m.slots.some(x=>x.status!=='idle');
  const blocked=new Map();
  for(const row of m.used)blocked.set(mineMemberKey(row),(blocked.get(mineMemberKey(row))||0)+1);
  const rates=getDex(s).rs.map((r,i)=>Math.min(.2,.02*Math.floor(10*r.shiny/DB.limits[i])));
  const candidates=[];
  for(let i=0;i<s.mons.length;i++){
    const row=s.mons[i],pos=row[4],signature=mineMemberKey(row.slice(0,4));
    if(blocked.get(signature)){blocked.set(signature,blocked.get(signature)-1);continue}
    if(pos<0||hold&&pos>0||protect.includes(i)||s.training?.[i]?.factory)continue;
    const x=mineProfile(row,'m'+i,s,i,null,rates);if(x)candidates.push(x);
  }
  if(borrow)for(const [i,f] of (m.friends||[]).entries()){
    if(f.state!=='ready'||!f.no)continue;
    const x=mineProfile([f.id,f.level,f.rank,f.shiny],'f'+i,s,null,f,rates);if(x)candidates.push(x);
  }
  const reserved=[],used=new Set(),chosen=new Map();
  const normal=bays.find(b=>b.theme==='galleries');
  // Save this proven three-member combination for a possible later normal gallery.
  if(reserve&&(normal||m.remaining>bays.length)){
    const core=[72481,64602,376].map(id=>candidates.filter(x=>x.id===id&&x.lv===100&&x.rank>=4&&
      (id===376?!!x.loan:!x.loan)).sort((a,b)=>b.rank-a.rank||b.shiny-a.shiny)[0]);
    if(normal&&core.every(Boolean)){
      chosen.set(normal.index,core);for(const x of core)used.add(x.key);
    }else if(!normal){
      for(const x of core)if(x){reserved.push(x);used.add(x.key)}
    }
  }
  const ready=bays.slice().sort((a,b)=>Number(b.theme==='galleries')-Number(a.theme==='galleries')).slice(0,m.remaining);
  // Pick one member for each slot on each pass, improving the least-covered matchups.
  const available=candidates.filter(x=>!used.has(x.key));
  const own=available.filter(x=>!x.loan).length;
  const capacity=chosen.size+Math.min(Math.floor(available.length/3),Math.floor(own/2));
  const groups=ready.slice(0,capacity).map(b=>({b,team:chosen.get(b.index)||[]}));
  for(let round=0;round<3;round++)for(const {b,team} of groups){
    if(team.length>round)continue;
    const enemies=MINE_TYPES[b.theme];
    const best=enemies.map(t=>Math.max(0,...team.map(x=>x.power[t])));
    let pick,top=-1;
    for(const x of candidates){
      if(used.has(x.key)||!mineCompatible(team,x))continue;
      const score=enemies.reduce((a,t,j)=>a+x.power[t]+.85*Math.max(0,x.power[t]-best[j]),0)*
        (x.loan?1.03+(x.loan.bonus||0)/250:1);
      if(score>top){top=score;pick=x}
    }
    if(pick){team.push(pick);used.add(pick.key)}
  }
  const picks=groups.filter(x=>x.team.length===3).map(({b,team})=>({index:b.index,theme:b.theme,team}));
  // Chronological dispatch does not change members. For four clear bays, plan the
  // short, lower-index expeditions first to keep later rotations easy to follow.
  picks.sort((a,b)=>a.index-b.index);
  if(!active&&picks.length===4){
    const order=[2,1,4,3];picks.sort((a,b)=>order.indexOf(a.index)-order.indexOf(b.index));
  }
  const reason=picks.length<ready.length?'部分坑位凑不齐队伍。可减少预留精灵，或打开好友借宠页再提取。':'';
  return {picks,reserved,reason};
}
function mineDraftLines(s,plan){
  const m=s?.mines;
  if(!m)return [];
  if(m.resetAt&&Date.now()>=m.resetAt)return ['已跨日，请重新读取矿坑。'];
  const lines=[['剩余批次 '+(tripWaves(m).join('＋')||'—'),collectTime(m,Date.now())].filter(Boolean).join(' · ')];
  if(plan.reason)lines.push(plan.reason);
  if(plan.reserved.length)lines.push('留给普通坑 · '+plan.reserved.map(x=>x.label).join(' / '));
  for(const p of plan.picks)lines.push(p.index+'号 '+mineName(p.theme)+' · '+p.team.map(x=>x.label).join(' / '));
  if(plan.picks.length)lines.push('仅为本轮候选，按属性、有效招式、耐久和占用筛选，未模拟终层。');
  return lines;
}
