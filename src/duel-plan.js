// The public build uses only projected rows and game facts. No save object goes into the simulator.
const DUEL_STAGE={0:'普通捕获',1:'精英Ⅰ',2:'精英Ⅱ',3:'精英Ⅲ',4:'精英Ⅳ',5:'精英Ⅴ',6:'闪光捕获',7:'传说 Mega / 原始首捕'};
const duelStageKey=n=>({0:'normal',6:'chroma',7:'capture'})[n]||String(n);
function duelRates(s){
  const ids=new Set((s.spark||[]).map(id=>DB.mon[id]?.[1]??id));
  return PC_DUEL_DATA.dex.map(list=>list.length ? .02*Math.floor(10*list.filter(id=>ids.has(id)).length/list.length):0);
}
function duelRoster(s,o){
  const rates=duelRates(s),self=[],loans=[],away=[],m=s.mines;
  const reset=!!(m?.resetAt&&m.resetAt<=(o.now??Date.now()));
  const allowed=(id,level,rank)=>!!(DB.mon[id]&&PC_FACTS.species[id]&&level>0&&level<=100&&rank!=null&&rank<=5);
  // Arceus earns a bonus for each different max-rank form owned, across colors.
  const plates=new Set(s.mons.filter(([id,,rank])=>DB.mon[id]?.[1]===493&&rank===5).map(([id])=>id));
  const unique=new Map();
  for(const [i,[id,level,rank,star,place]] of s.mons.entries()){
    if(!allowed(id,level,rank)||place===-3||s.training?.[i]?.untyped)continue;
    const tr=s.training?.[i],busy=place===-2?'地下通道':place===-1?'培育屋':tr?.factory?'糖果工厂':'';
    const x={id,level,rank,shiny:!!star,key:'m'+i,index:i,loan:null,busy,bonus:star?rates[DB.mon[id][2]]||0:0,
      taste:tr?.down?{h:tr.down,up:tr.up}:null,ban:tr?.off||[]};
    if(DB.mon[id][1]===493)x.formBonus=plates.size>=18 ? .2 : plates.size*.01;
    if(o.stars&&!x.shiny)continue;
    if(busy&&!o.release){away.push(x);continue}
    self.push(x);
  }
  for(const [i,f] of (m?.friends||[]).entries()){
    if(reset||f.state!=='ready'||!f.no||f.left===0||!allowed(f.id,f.level,f.rank)||o.stars&&!f.shiny||
       duelLegend(f.id)||o.exclude?.has('f'+i))continue;
    const tr=f.taste||null,known=f.sb!=null;
    const x={id:f.id,level:f.level,rank:f.rank,shiny:!!f.shiny,key:'f'+i,index:i,loan:f.no,busy:'',
      bonus:f.shiny?(known?f.sb:o.sb??0)/100:0,unknownBonus:!!f.shiny&&!known,
      taste:tr,assumedTaste:!tr&&!!o.flavor,ban:[]};
    if(x.assumedTaste)x.taste={h:o.flavor==='atk'?'spa':'atk',up:{[o.flavor]:25}};
    const k=JSON.stringify([x.id,x.level,x.rank,x.shiny,x.bonus,x.taste,x.unknownBonus,x.assumedTaste]);
    if(unique.has(k)){
      const alt=unique.get(k);
      (alt.equivalent??=[]).push(x.loan);
      continue;
    }
    unique.set(k,x);loans.push(x);
  }
  return {self,away,loans,rates,reset,read:Array.isArray(m?.friends),partial:!!m?.partial};
}
function duelLegend(id){
  const meta=DB.mon[id];
  return !!meta&&(['legendary','mythical','supreme'].includes(meta[3])||['mythical','legendary'].includes(meta[4]));
}
function duelFits(team,x,stage){
  const mon=x.mon,meta=DB.mon[mon.id],single=PC_FACTS.species[mon.id][3];
  for(const y of team){
    const b=y.mon;
    if(b.key===mon.key||mon.loan&&b.loan)return false;
    if(meta[4]==='mega'&&DB.mon[b.id][4]==='mega')return false;
    if(mon.id===b.id&&(stage||mon.shiny===b.shiny))return false;
    if(single&&single===PC_FACTS.species[b.id][3])return false;
    if(stage&&duelLegend(mon.id)&&duelLegend(b.id))return false;
    if(PC_DUEL_DATA.apart.some(([n,v])=>n===mon.id&&v.includes(b.id)||n===b.id&&v.includes(mon.id)))return false;
  }
  return true;
}
const duelTeamKey=team=>team.map(x=>x.mon.key).sort().join('.');
function duelShortlist(xs,tips,size){
  const byScore=xs.slice().sort((a,b)=>b.score-a.score);
  // Let lower-damage control moves and matchup specialists compete for a spot.
  const selected=new Set([...byScore.slice(0,size),...byScore.filter(x=>tips.includes(x.mon.id)).slice(0,12),
    ...byScore.filter(x=>x.status?.length).slice(0,6),...byScore.filter(x=>x.mon.rank===5).slice(0,6)]);
  return byScore.filter(x=>selected.has(x));
}
function duelGreedy(pool,stage,forced=[]){
  const team=[];
  for(const x of forced)if(duelFits(team,x,stage))team.push(x);else return null;
  for(const x of pool){if(team.length===6)break;if(duelFits(team,x,stage))team.push(x)}
  return team.length===6?team:null;
}
function duelCompare(a,b){
  // When all trials lose, prefer the team that got closest to victory.
  return b.wins/b.runs-a.wins/a.runs||(a.left-b.left)||a.turns/a.runs-b.turns/b.runs;
}
function duelBound(w,n){
  const p=w/n,f=1.96**2/n,center=(p+f/2)/(1+f),half=1.96*Math.sqrt(p*(1-p)/n+f/(4*n))/(1+f);
  return [Math.max(0,center-half),Math.min(1,center+half)];
}
// Search and final evaluation use independent streams. Full comparisons are one-for-one interventions.
async function duelSearch(s,o,progress=()=>{},alive=()=>true){
  const {id,stage}=o,boss=PC_DUEL_DATA.bosses[id];
  if(!boss?.stages[duelStageKey(stage)])throw Error('这个首领或阶段暂不支持单体战斗模拟。');
  const runs=[300,1000,3000].includes(o.runs)?o.runs:1000;
  const seed=(id*217+stage*751+7919)>>>0;
  let mark=Date.now(),screened=0;
  async function pause(label,percent,force=false){
    if(!alive())throw Error('已停止');
    if(!force&&Date.now()-mark<36)return;
    progress(label,percent);
    await new Promise(done=>setTimeout(done,0));
    mark=Date.now();if(!alive())throw Error('已停止');
  }
  const prepare=mon=>duelPrepare(mon,id,stage);
  const simulate=(team,n,offset)=>({...duelSimulate(team,id,stage,n,seed+offset),team});
  const roster=duelRoster(s,o);
  const tips=[...new Set([...(boss.tips||[]),...huntTips(id)])];
  await pause('读取队员、口味和招式',3,true);
  const raw=[],borrow=[];
  for(const [i,mon] of [...roster.self,...roster.loans].entries()){
    const p=prepare(mon);
    if(p&&Number.isFinite(p.score))(mon.loan?borrow:raw).push(p);
    if(!(i%36))await pause('初筛可上场的精灵',6);
  }
  const own=duelShortlist(raw,tips,23),friends=duelShortlist(borrow,tips,16);
  const evaluateSide=async loan=>{
    const label=loan?'借一只':'全自有',lo=loan?35:9;
    if(loan&&!friends.length)return null;
    const starters=new Map(),pool=own;
    const add=t=>{if(t)starters.set(duelTeamKey(t),t)};
    const mount=(f,list=pool,secondary=null)=>add(duelGreedy(list,stage,[f,secondary].filter(Boolean)));
    const byTip=pool.slice().sort((a,b)=>+tips.includes(b.mon.id)-Number(tips.includes(a.mon.id)));
    for(const f of loan?friends:[null]){
      mount(f);mount(f,byTip);
      if(!loan||friends.indexOf(f)<4)for(const x of pool.slice(0,17))mount(f,pool,x);
    }
    if(!starters.size)return null;
    const samples=new Map();
    async function screen(teams,percent){
      for(const team of teams){
        const key=duelTeamKey(team);if(samples.has(key))continue;
        const sim=simulate(team,24,7);
        samples.set(key,sim);screened++;
        if(!(screened%12))await pause('挑选'+label+'阵容 · 已试 '+screened+' 队',percent);
      }
      return [...samples.values()].sort(duelCompare);
    }
    let top=await screen(starters.values(),lo);
    const rounds=top[0].wins<12?2:1;
    for(let round=0;round<rounds;round++){
      const swaps=new Map();
      for(const t of top.slice(0,3))for(let i=0;i<6;i++){
        const rest=t.team.filter((_,j)=>j!==i);
        for(const x of t.team[i].mon.loan?friends:pool){
          if(!duelFits(rest,x,stage))continue;
          const team=t.team.slice();team[i]=x;swaps.set(duelTeamKey(team),team);
        }
      }
      top=await screen(swaps.values(),lo+10);
    }
    const finalists=[];
    for(const row of top.slice(0,12)){
      finalists.push(simulate(row.team,Math.min(220,Math.max(90,runs/6|0)),109));
      await pause('复赛 · '+label,lo+16);
    }
    const ranked=finalists.sort(duelCompare),winner=ranked[0].team;
    const chosen=simulate(winner,runs,32371);
    const other=ranked.find(t=>!loan||t.team.find(x=>x.mon.loan).mon.key!==winner.find(x=>x.mon.loan).mon.key);
    return {...chosen,altern:other?simulate(other.team,Math.min(300,runs),32371):null,checked:samples.size};
  };
  const self=await evaluateSide(false),loan=await evaluateSide(true);
  const best=(o.focus==='self'?self:o.focus==='loan'?loan:null)||[self,loan].filter(Boolean).sort(duelCompare)[0];
  const out={id,stage,roster,self,loan,best,upgrades:[],screened};
  if(!best)return out;
  await pause('比较满级、升阶、口味及闪光交换',65,true);
  // Grow only shiny prospects. Ignore the current borrower's power as a training target.
  const growth=[],owned=new Set(s.mons.filter(m=>m[3]).map(m=>m[0]));
  const pool=[...roster.self,...roster.away].filter(m=>m.shiny);
  if(o.trade)for(const n of tips){
    if(owned.has(n)||!PC_FACTS.species[n]||!DB.mon[n]||!exAllowed(n,true,true)||exQuest(s,n,true)||duelLegend(n)||DB.mon[n][4]==='mega')continue;
    pool.push({id:n,level:5,rank:0,shiny:true,key:'t'+n,index:-1,loan:null,trade:true,bonus:roster.rates[DB.mon[n][2]]||0,taste:null,ban:[]});
  }
  const inTeam=new Set(best.team.map(x=>x.mon.key));
  const prospects=[];
  for(const [i,mon] of pool.entries()){
    const canRank=!PC_FACTS.species[mon.id][4]&&!s.training?.[mon.index]?.untyped;
    const x=prepare({...mon,level:100,rank:canRank?5:mon.rank});
    if(x)prospects.push({x,mon});
    if(i%28===0)await pause('筛选闪光培养对象',68);
  }
  const ranked=prospects.sort((a,b)=>b.x.score-a.x.score);
  const focus=ranked.filter(({mon},i)=>i<13||inTeam.has(mon.key)||tips.includes(mon.id)||mon.trade);
  for(const {mon,x} of focus){
    const existing=best.team.findIndex(a=>a.mon.key===mon.key);
    const targets=[];
    if(mon.level!==100&&!mon.trade)targets.push({level:100,rank:mon.rank,kind:'满级'});
    if(mon.rank<5&&!PC_FACTS.species[mon.id][4]&&!s.training?.[mon.index]?.untyped){
      if(mon.rank<4)targets.push({level:100,rank:mon.rank+1,kind:'下一阶'});
      targets.push({level:100,rank:5,kind:'五阶'});
    }
    if(existing>=0&&mon.level>=75){
      for(const stat of ['atk','spa','spd','def']){
        if(mon.taste?.h===stat||mon.taste?.up?.[stat]===25)continue;
        targets.push({level:mon.level,rank:mon.rank,kind:'口味',stat,taste:{h:mon.taste?.h||(stat==='atk'?'spa':'atk'),up:{[stat]:25}}});
      }
    }
    for(const goal of targets){
      if(mon.trade&&goal.rank<5)continue;
      const upgraded=goal.rank===5&&goal.kind==='五阶'?x:prepare({...mon,...goal});
      if(!upgraded)continue;
      const options=[];
      for(let pos=0;pos<6;pos++){
        if(existing>=0&&pos!==existing||best.team[pos].mon.loan)continue;
        if(!duelFits(best.team.filter((_,j)=>j!==pos),upgraded,stage))continue;
        options.push(pos);
      }
      options.sort((a,b)=>best.team[a].score-best.team[b].score);
      for(const pos of options.slice(0,2)){
        const team=best.team.slice();team[pos]=upgraded;
        growth.push({...simulate(team,42,413),mon,goal,pos});
      }
    }
    await pause('逐只对照培养前后的胜率',77);
  }
  const checked=[];
  const candidates=new Map();
  for(const v of growth.sort(duelCompare)){
    const key=[v.mon.key,v.goal.kind,v.goal.stat].join('/');
    if(!candidates.has(key))candidates.set(key,v);
    if(candidates.size===22)break;
  }
  for(const v of candidates.values()){
    checked.push({...v,...simulate(v.team,runs,32371)});
    await pause('复核培养收益',92);
  }
  const base=best.wins/best.runs,seen=new Set();
  for(const v of checked.sort(duelCompare)){
    const delta=v.wins/v.runs-base;
    if(seen.has(v.mon.id)||delta<=0)continue;
    seen.add(v.mon.id);
    const cost=v.goal.rank>v.mon.rank?rankBudget(v.mon.trade?{...s,mons:[[v.mon.id,5,0,1,0]],training:{}}:s,
      [{index:v.mon.trade?0:v.mon.index,goal:v.goal.rank}],true).result[0]:null;
    out.upgrades.push({...v,delta,cost,old:best.team[v.pos].mon});
    if(out.upgrades.length>=5)break;
  }
  if(typeof duelFuture==='function'&&base<.98)
    out.future=await duelFuture({s,o,best,ranked,focus,growth,checked,prepare,simulate,pause,runs,base});
  await pause('完成',100,true);return out;
}
