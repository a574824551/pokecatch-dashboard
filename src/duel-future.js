// Compare two training projects against exactly the same four other party
// members. Keep a loan in its original slot and never train a borrowed copy.
async function duelFuture({s,o,best,ranked,focus,growth,checked,prepare,simulate,pause,runs,base}){
  if(!best||best.team.length!==6||base>=.98)return null;
  const team=best.team,stage=o.stage;
  const slots=team.flatMap((p,i)=>p.mon.loan?[]:[i]);
  const active=new Map(team.map((p,i)=>[p.mon.key,i]));
  const prior=new Map();
  for(const line of [...checked,...growth]){
    const key=line.mon.key;
    const v=prior.get(key);
    if(!v||line.runs>v.runs||line.runs===v.runs&&line.wins>v.wins)prior.set(key,line);
  }
  const unique=new Map();
  for(const {mon,x} of [...focus,...ranked.slice(0,18)]){
    if(mon.loan||!mon.shiny||unique.has(mon.key)||mon.trade&&!o.trade)continue;
    const own=active.get(mon.key),positions=own==null?slots:[own];
    const rank=PC_FACTS.species[mon.id][4]||s.training?.[mon.index]?.untyped?mon.rank:5;
    const growing=mon.level<100||mon.rank<rank;
    // A filtered moveset may hide a strong candidate. Compare it with all
    // moves enabled and carry that requirement through to the displayed plan.
    const variants=[];
    for(const reopen of mon.ban?.length?[false,true]:[false]){
      const prep=reopen||rank!==5?prepare({...mon,level:100,rank,ban:reopen?[]:mon.ban}):x;
      if(!prep)continue;
      const kind=mon.rank<rank?'五阶':mon.level<100?'满级':'口味';
      const full={rank,level:100,kind,...(reopen?{ban:[],reopen:true}:{})};
      if(growing||reopen)variants.push({goal:full,p:prep});
      const attack=PC_FACTS.moves[prep.bestMove]?.[2]?'atk':'spa';
      // Feeding the second stat reduces the first. Never retain both at 25.
      for(const stat of ['atk','spa','spd','def']){
        if(mon.taste?.h===stat||mon.taste?.up?.[stat]===25)continue;
        const h=mon.taste?.h||((stat==='atk'||stat!=='spa'&&attack==='atk')?'spa':'atk');
        const goal={...full,stat,taste:{h,up:{[stat]:25}}};
        const p=prepare({...mon,...goal});
        if(p)variants.push({goal,p});
      }
    }
    if(!variants.length)continue;
    variants.sort((a,b)=>b.p.score-a.p.score);
    const strength=variants[0].p.score;
    const openings=positions.filter(i=>duelFits(team.filter((_,j)=>i!==j),variants[0].p,stage));
    if(!openings.length&&!positions.some(i=>slots.some(j=>i!==j&&
        duelFits(team.filter((_,k)=>k!==i&&k!==j),variants[0].p,stage))))continue;
    const history=prior.get(mon.key);
    const previous=history?(history.wins-history.runs*base)/(history.runs+30):0;
    unique.set(mon.key,{mon,positions,openings,variants,strength,previous});
  }
  if(unique.size<2)return null;
  const pool=[...unique.values()].sort((a,b)=>b.strength-a.strength);
  const top=pool[0].strength||1;
  const shortlist=pool.sort((a,b)=>b.strength-a.strength+top*(b.previous-a.previous)).slice(0,16);
  // Reuse the single-project results as a prior. The short trials below are
  // only for comparing placements and taste variants, never the reported rate.
  const trial=(t,n,offset)=>simulate(t,n,offset);
  for(const c of shortlist){
    const picks=new Set(c.variants.slice(0,2));
    const defense=c.variants.find(v=>v.goal.stat==='spd'||v.goal.stat==='def');
    const offense=c.variants.find(v=>v.goal.stat==='atk'||v.goal.stat==='spa');
    if(defense)picks.add(defense);
    if(offense)picks.add(offense);
    // Mixed attackers may benefit more from the secondary stat, in particular
    // when a status doubles the power of a move such as Hex mid-fight.
    if(offense){
      const other=c.variants.find(v=>v.goal.stat===(offense.goal.stat==='atk'?'spa':'atk'));
      if(other&&other.p.score>=.73*offense.p.score)picks.add(other);
    }
    for(const v of picks){
      v.at=new Map();v.single=c.openings.length?0:base*.93;
      for(const i of c.openings){
        const t=team.slice();t[i]=v.p;
        const result=trial(t,14,12073);
        const priorScore=(v.p.score-team[i].score)/top;
        const grade=result.wins/result.runs+.12*priorScore-.00025*result.turns/result.runs;
        v.at.set(i,grade);
        v.single=Math.max(v.single,grade);
      }
    }
    c.options=[...picks].sort((a,b)=>b.single-a.single).slice(0,2);
    c.value=c.options[0].single+.23*c.strength/top+.35*c.previous;
    await pause('比较两只一起培养的候选',94);
  }
  const leaders=shortlist.sort((a,b)=>b.value-a.value).slice(0,9);
  const candidates=[];
  for(let a=0;a<leaders.length;a++){
    const left=leaders[a];
    for(const right of leaders.slice(a+1)){
      if(!duelFits([left.options[0].p],right.options[0].p,stage))continue;
      const pairs=[];
      for(const u of left.options)for(const v of right.options){
        const assignments=[];
        for(const i of left.positions)for(const j of right.positions){
          if(i===j)continue;
          const fixed=team.filter((_,k)=>k!==i&&k!==j);
          if(!duelFits(fixed,u.p,stage)||!duelFits(fixed,v.p,stage))continue;
          // Roles may compete for the same weakest incumbent. Re-evaluate both
          // departures as a pair, retaining each member's original identity.
          const weight=(u.at.get(i)??base)+(v.at.get(j)??base);
          assignments.push({i,j,weight});
        }
        assignments.sort((x,y)=>y.weight-x.weight);
        const seen=new Set();
        for(const {i,j} of assignments){
          const key=Math.min(i,j)*6+Math.max(i,j);
          if(seen.has(key))continue;
          seen.add(key);
          const t=team.slice();t[i]=u.p;t[j]=v.p;
          const changes=[{mon:left.mon,goal:u.goal,old:team[i].mon},{mon:right.mon,goal:v.goal,old:team[j].mon}];
          pairs.push({...trial(t,20,15491),changes});
          if(seen.size>=(a===0?3:a<3?2:1))break;
        }
      }
      candidates.push(...pairs.sort(duelCompare).slice(0,a<2?4:2));
    }
    await pause('比较两只一起培养后的胜率',96);
  }
  if(!candidates.length)return null;
  // The reported estimate is a fresh, full-length simulation. Its random
  // stream matches the current team's final estimate, not the search streams.
  const refine=async(list,count,n,offset,percent)=>{
    const rows=[];
    for(const v of list.sort(duelCompare).slice(0,count)){
      rows.push({...trial(v.team,n,offset),changes:v.changes});
      if(rows.length%4===0)await pause('复核两只一起培养的收益',percent);
    }
    return rows;
  };
  const finalists=await refine(candidates,28,76,21761,97);
  const [winner]=(await refine(finalists,7,225,28571,98)).sort(duelCompare);
  const result=trial(winner.team,runs,32371),rate=result.wins/runs,delta=rate-base;
  // Suppress marginal changes in a pair of noisy samples.
  const noise=Math.sqrt((base*(1-base)+rate*(1-rate))/runs);
  if(delta<Math.max(.012,1.5*noise)||checked.some(x=>x.wins/x.runs>=rate))return null;
  return {...result,delta,changes:winner.changes};
}
