// Species comparison uses neutral IVs. Only the column for owned specimens uses
// observed IV totals. Ignore account history if the roster is unavailable.
function exScoreRows(s,shiny=true,now=Date.now()){
  const roster=s?exRoster(s,shiny):null,stamped=new Set((shiny?s?.spark:s?.dex)||[]);
  const owned=new Map(),times=exParentTimes(now);
  for(const u of roster?.units||[]){
    if(!owned.has(u.id))owned.set(u.id,[]);
    owned.get(u.id).push(u);stamped.add(u.id);
  }
  const parents=new Set(s?exParents(s,shiny,roster).map(u=>u.root):[]);
  const ids=Object.keys(shiny?PC_EXCHANGE.shiny:PC_EXCHANGE.normal).map(Number).filter(id=>exAllowed(id,shiny,true));
  const base=id=>(shiny?PC_EXCHANGE.shiny:PC_EXCHANGE.normal)[id];
  const rows=ids.map(id=>{
    const root=exRoot(id),units=owned.get(id)||[],grade=exGrade(id);
    const scores=times.map(t=>t===null?base(id):exScore(id,shiny,t));
    const iv=units.filter(u=>u.iv!=null).map(u=>exScore(id,shiny,now,u.iv));
    const evolutions=exPaths(id).filter(o=>o.path.length&&exAllowed(o.id,shiny))
      .map(o=>({...o,score:exScore(o.id,shiny,now),grade:exGrade(o.id)})).sort((a,b)=>b.score-a.score||a.path.length-b.path.length);
    const best=evolutions[0],upgrade=evolutions.find(o=>o.grade>grade);
    const baby=!(PC_NO_EGG.has(id)||PC_EXCHANGE.noEgg.includes(id))&&exAllowed(root,shiny)?
      {id:root,score:exScore(root,shiny,now),grade:exGrade(root)}:null;
    return {id,number:DB.mon[id][1],region:DB.mon[id][2],grade,root,scores,best,upgrade,baby,
      owned:units.length,registered:stamped.has(id),canHatch:parents.has(id),family:!!roster?.family.has(root),
      ivLow:iv.length?Math.min(...iv):null,ivHigh:iv.length?Math.max(...iv):null,ivCount:iv.length,
      quest:exQuest(s,id,shiny),high:null,total:null};
  });
  if(s){
    const missing=EX_GRADES.map((_,g)=>rows.filter(r=>r.grade===g&&!r.registered&&!r.quest));
    for(const r of rows){
      const pool=missing[r.grade];
      r.total=pool.length;r.high=0;
      for(const other of pool)if(other.number!==r.number&&exRating(r.scores[0],other.scores[0],shiny)===3)r.high++;
    }
  }
  return rows;
}
