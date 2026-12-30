// Independent, deterministic offline estimator. Common random numbers make comparisons
// repeatable without reading (or trying to forecast) the game's random state.
const PIT_STARTS=[1,25,50,75,100,150],PIT_BONUS=[1,1,1.05,1.1,1.15,1.3],PIT_WALL=[30,28,25,22,18,10];
const PIT_LIMIT=1000;
function pitStarts(s){
  const depth=Math.max(s?.mines?.deepest||0,s?.underBest||0);
  return PIT_STARTS.filter(f=>f===1||f<=depth);
}
const PIT_REWARDS=(()=>{
  const rows=[0],weights=[866.8,840.25,815.55,791.5,758.9,725.6,725.8];
  for(let f=1;f<=PIT_LIMIT;f++){
    const band=[25,50,75,100,150,200].filter(v=>v<=f).length;
    rows.push(rows[f-1]+(f<100?40:80)/weights[band]+(f%10?0:f<100?1:f<150?2:3));
  }
  return rows;
})();
function pitReward(start,end,bonus=0){
  const i=PIT_STARTS.indexOf(start);
  return end<start||i<0?0:(PIT_REWARDS[Math.min(end,PIT_LIMIT)]-PIT_REWARDS[start-1])*1.2*PIT_BONUS[i]*(1+bonus/100);
}
function pitMoves(types,learn,stats,level,banned){
  const byType=new Map();
  for(let j=0;j<learn.length;j+=2){
    const ix=learn[j+1],key=PC_MOVE_LIST[ix];
    if(learn[j]>level||banned?.includes(key))continue;
    const [,type,phys,weight]=PC_FACTS.moves[key];
    const [power,hit]=PC_PITS.moves[ix];
    if(!weight||!power||!hit)continue;
    const k=type+phys,force=power*stats[phys?1:3]*(types.includes(type)?1.5:1);
    if(!byType.has(k)||byType.get(k).force*byType.get(k).hit<force*hit)byType.set(k,{type,def:phys?2:4,force,hit});
  }
  return [...byType.values()];
}
const pitFoes=new Map();
function pitEnemy(id){
  if(!pitFoes.has(id)){
    const [types,base,learn]=PC_FACTS.species[id],stats=base.map((v,i)=>2*v+(i?5:110));
    pitFoes.set(id,{types,stats,moves:pitMoves(types,learn,stats,100)});
  }
  return pitFoes.get(id);
}
function pitStrike(moves,defender,level){
  let force=0,acc=1;
  for(const m of moves){
    const row=PC_FACTS.chart[m.type];
    let damage=(.4*level+2)*m.force/defender.stats[m.def]/50+2;
    for(const t of defender.types)damage*=row?.[t]??1;
    if(damage*m.hit>force*acc){force=damage;acc=m.hit}
  }
  // Reserve a weak neutral attack when no enabled damaging move can connect.
  return [force||10,acc];
}
function pitMatch(x,id){
  const old=x.match.get(id);if(old)return old;
  const foe=pitEnemy(id),[out,acc]=pitStrike(x.moves,foe,x.lv),[inc,risk]=pitStrike(foe.moves,x,100);
  const gap=1.06**(x.lv-100),a=out*gap/(foe.stats[0]*2.75),b=inc*.9/gap/x.maxHp,fast=x.stats[5]/foe.stats[5];
  const quality=Math.sqrt(a*acc/(b*risk))*(1+Math.min(2,fast)*.07);
  const result={a,b,acc,risk,fast,quality};
  x.match.set(id,result);return result;
}
const PIT_SCALE=Array.from({length:PIT_LIMIT+1},(_,f)=>{
  const level=Math.min(100,Math.round(30+.7*(f-1))),lower=level/100;
  const rank=Math.min(5,Math.max(0,(f-100)/50)),r=Math.floor(rank);
  const factor=1.15**r*(1+Math.max(0,f-350)*.01);
  return {factor,frac:rank-r,guard:f>=100&&r<5?2.3:2,extra:Math.max(0,Math.min(2,(f-250)/75)),
    inc:lower**2*1.06**(level-100),speed:lower};
});
// Each side uses its highest expected-damage move against this exact dual type.
// The approximation re-ranks survivors between foes, carries HP, and samples hit,
// critical, damage and encounter variation. It does not resolve secondary effects.
function pitEstimate(team,pool,start,runs){
  const ids=pool.wild.concat(pool.guard),split=pool.wild.length;
  const vs=team.map(x=>ids.map(id=>pitMatch(x,id)));
  const bonus=team.find(x=>x.loan)?.loan.bonus||0;
  const wall=PIT_WALL[PIT_STARTS.indexOf(start)],hp=[1,1,1],result=[];
  const floor=Math.floor,round=Math.round,min=Math.min,max=Math.max;
  let seed=9317;
  const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296};
  let total=0,shards=0,minutes=0,p200=0,p250=0,p300=0;
  for(let r=0;r<runs;r++){
    seed=(11321+7867*r)|0;
    hp[0]=hp[1]=hp[2]=1;
    let steps=21,walls=0,end=start-1;
    levels:for(let f=start;f<=PIT_LIMIT;f++){
      const scale=PIT_SCALE[f],extra=scale.extra;
      const battles=1+(extra?floor(extra+random()):0),guard=f%10===0;
      const live=+(hp[0]>0)+ +(hp[1]>0)+ +(hp[2]>0);
      walls+=(f>=250?5:wall)*(live===3?1:live===2?1.2:1.8)+2.324;
      for(let j=0;j<battles+ +guard;j++){
        const boss=j===battles;
        if(boss){hp[0]=hp[1]=hp[2]=1;steps++}
        const ix=boss?split+floor(random()*pool.guard.length):floor(random()*split);
        const fac=scale.factor*(boss?scale.guard:random()<scale.frac?1.15:1);
        const take=scale.inc*fac,give=1/(scale.inc*fac*fac);
        let left=1,turns=0;
        steps+=1.2;
        while(left>0){
          let lead=-1,value=-1;
          for(let k=0;k<3;k++)if(hp[k]>0){
            const m=vs[k][ix];
            const score=m.quality;
            if(score>value){value=score;lead=k}
          }
          if(lead<0||turns>=64)break levels;
          const hit=vs[lead][ix],first=hit.fast>scale.speed*fac||hit.fast===scale.speed*fac&&random()<.5;
          while(left>0&&hp[lead]>0&&turns++<64){
            if(!first){
              steps++;
              if(random()<hit.risk)hp[lead]-=hit.b*take*(.85+.15*random())*(random()<1/24?1.5:1);
              if(hp[lead]<=0)break;
            }
            steps++;
            if(random()<hit.acc)left-=hit.a*give*(.85+.15*random())*(random()<1/24?1.5:1);
            if(first&&left>0){
              steps++;
              if(random()<hit.risk)hp[lead]-=hit.b*take*(.85+.15*random())*(random()<1/24?1.5:1);
            }
          }
        }
      }
      end=f;
      if(!guard&&random()<.17){hp[0]=hp[1]=hp[2]=1;steps++}
    }
    total+=end;shards+=pitReward(start,end,bonus);minutes+=(walls+steps*2.8)/60;
    p200+=end>=200;p250+=end>=250;p300+=end>=300;result.push(end);
  }
  result.sort((a,b)=>a-b);
  return {start,runs,depth:round(total/runs),lo:result[floor(runs*.2)],hi:result[floor(runs*.8)],
    p200:p200/runs,p250:p250/runs,p300:p300/runs,shards:shards/runs,minutes:max(1,round(minutes/runs))};
}
