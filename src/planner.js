// All recommendations are deterministic calculations over a single, sanitized snapshot.
const PC_FLAVOR={atk:'辣·物攻',def:'酸·物防',spa:'涩·特攻',spd:'苦·特防',spe:'甜·速度'};
const PC_COST=[100,170,340,1000],PC_REG=['kanto','johto','hoenn','sinnoh','unova','kalos'];
const PC_RARITY={common:0,uncommon:1,rare:2,legendary:3,unique:3,supreme:4};
const PC_RANK=['未升阶','Ⅰ','Ⅱ','Ⅲ','Ⅳ','Ⅴ'];
const PC_MOVE_LIST=Object.keys(PC_FACTS.moves);
function tastePct(points){
  const x=Math.max(0,Math.min(1,(points||0)/25));
  return Math.round(2000*(.6*x*(2-x)+.4*x))/100;
}
function trainingText(s,index){
  if(!s?.training)return '旧摘要未记录口味与禁招';
  const b=s.training[index];
  const boost=Object.entries(b?.up||{}).sort((a,b)=>b[1]-a[1]).map(([k,v])=>PC_FLAVOR[k]+' +'+tastePct(v)+'%');
  const parts=b?.down?[...boost,'嫌'+PC_FLAVOR[b.down]+' −20%']:['未读到口味'];
  if(b?.off.length)parts.push('已关 '+b.off.map(k=>PC_FACTS.moves[k][0]).join('、'));
  if(b?.untyped)parts.push('待选择属性');
  if(b?.factory)parts.push('糖果工厂占用');
  return parts.join(' · ');
}
function trainingLines(s){
  if(!s.training)return [];
  const list=s.mons.map((m,i)=>({m,i})).filter(x=>x.m[4]>0||s.training[x.i]).sort((a,b)=>(b.m[4]>0)-(a.m[4]>0)||b.m[2]-a.m[2]);
  return list.slice(0,30).map(({m,i})=>tagMon(m)+' · '+trainingText(s,i));
}
function gemStock(s){
  if(!s?.gems)return null;
  const stock={};
  for(const [key,c] of Object.entries(s.gems)){
    const [t,v]=key.split(':'),grade=PC_RARITY[v]??Number(v);
    stock[t+':'+grade]=c;
  }
  return stock;
}
const stockKey=(t,g)=>t+':'+g;
function gemSupply(stock,t,g,fuse){
  const held=stock[stockKey(t,g)]||0;
  if(!fuse||g<1||g>2)return held;
  return held+Math.floor(gemSupply(stock,t,g-1,true)/3);
}
// Move one already reserved stone to another compatible type. Each link of the
// path preserves the number of gems received by the higher-priority target.
function releaseGem(stock,type,grade,earlier,visited){
  const key=stockKey(type,grade);
  if(stock[key]>0)return true;
  if(visited.has(type))return false;
  visited.add(type);
  for(const p of earlier){
    if(p.grade!==grade||p.conversions.length||p.types.length!==2)continue;
    const used=p.parts.find(part=>part.type===type&&part.n>0);
    if(!used)continue;
    const alt=p.types.find(t=>t!==type);
    if(!alt||!releaseGem(stock,alt,grade,earlier,visited))continue;
    stock[stockKey(alt,grade)]--;stock[key]=1;
    used.n--;
    const other=p.parts.find(part=>part.type===alt);
    if(other)other.n++;else p.parts.push({type:alt,n:1});
    p.parts=p.parts.filter(part=>part.n);
    return true;
  }
  return false;
}
// Simulate reservations only. Each target sees exactly the inventory left by earlier targets.
function reserveGem(stock,t,g,n,conversions){
  const key=stockKey(t,g),current=stock[key]||0;
  const convert=Math.max(0,n-current);
  if(convert){
    if(g<1||g>2)throw Error('无法合成此档宝石');
    reserveGem(stock,t,g-1,convert*3,conversions);
    conversions.push({type:t,from:g-1,n:convert});
  }
  stock[key]=current+convert-n;
}
function rankInfo(s,index,target){
  const row=s?.mons[index];
  if(!row)return null;
  const [id,level,rank,shiny,place]=row,meta=DB.mon[id],info=PC_FACTS.species[id];
  const grade=id===287||id===288?1:PC_RARITY[meta?.[3]];
  if(s.training?.[index]?.untyped||grade==null||!info||rank<0||rank>=5)return null;
  const goal=Number.isInteger(target)?Math.min(5,Math.max(rank+1,target)):rank+1;
  const need=(goal*(goal+1)-rank*(rank+1))/2;
  const megaKey={282:'gardevoirite',373:'salamencite',445:'garchompite'}[id];
  const counts=megaKey&&s.mega?.[shiny?'s':'g']?.[megaKey];
  const stone=!!megaKey&&!!s.mega&&!(counts?.[0]||counts?.[1])&&!s.mons.some(x=>x[0]===DB.stones.find(y=>y.k===megaKey)?.mid&&x[3]===shiny);
  const blocked=place<0?({'-1':'培育屋','-2':'地下通道','-3':'寄存'})[place]:s.training?.[index]?.factory?'糖果工厂':null;
  return {index,id,level,rank,shiny,place,grade,types:info[0],evolves:!!info[4],stone,blocked,goal,need};
}
function rankBudget(s,queue,fuse=false){
  const stock=gemStock(s),seen=new Set(),result=[];
  for(const {index,goal} of queue){
    if(seen.has(index))continue;
    const info=rankInfo(s,index,goal);
    if(!info)continue;
    seen.add(index);
    const {types,grade,need}=info,parts=[],conversions=[];
    const supply=types.map(t=>({type:t,direct:stock?(stock[stockKey(t,grade)]||0):null,all:stock?gemSupply(stock,t,grade,fuse):null}));
    let left=need;
    const add=(type,n)=>{
      reserveGem(stock,type,grade,n,conversions);
      const prior=parts.find(p=>p.type===type);
      if(prior)prior.n+=n;else parts.push({type,n});
      left-=n;
    };
    if(stock){
      for(const m of [...supply].sort((a,b)=>b.direct-a.direct)){
        const n=Math.min(left,m.direct);
        if(n)add(m.type,n);
      }
      // An overlapping earlier target may have a non-overlapping alternative.
      while(left>0){
        const seenTypes=new Set();
        const free=types.find(t=>releaseGem(stock,t,grade,result,seenTypes));
        if(!free)break;
        add(free,1);
      }
      if(fuse&&left)for(const t of types){
        const n=Math.min(left,gemSupply(stock,t,grade,true));
        if(n)add(t,n);
      }
    }
    const missing=stock?left:null;
    const ready=missing===0&&info.level===100&&!info.blocked&&!info.evolves;
    result.push({...info,supply,parts,conversions,missing,ready});
  }
  return {result,stock};
}
// Plan only unclaimed, already earned choices, independently of the actual inventory.
// A later target can move an earlier choice to another league if it keeps that claim filled.
function rankClaims(elite,result){
  const choices=(elite?.leagues||[]).flatMap(l=>l.pending.map(tier=>({
    region:l.region,tier,types:eliteLeagueTypes(l.region)
  })));
  const used=new Map(),picks=result.map(()=>[]);
  function match(i,visited){
    for(const busy of [false,true])for(const card of choices){
      if(visited.has(card)||used.has(card)!==busy)continue;
      const type=result[i].types.find(k=>card.types.includes(k));
      if(!type)continue;
      visited.add(card);
      if(!busy||match(used.get(card).i,visited)){
        used.set(card,{i,type});
        return true;
      }
    }
    return false;
  }
  result.forEach((p,i)=>{
    if(p.grade!==3||!p.missing)return;
    for(let n=0;n<p.missing&&used.size<choices.length;n++)if(!match(i,new Set()))break;
  });
  for(const [{region,tier},{i,type}] of used)picks[i].push({region,tier,type});
  return picks;
}
function rankCandidates(s,fuse=false){
  if(!s||s.history)return [];
  const rows=[];
  s.mons.forEach((m,index)=>{
    if(m[2]>=5)return;
    const p=rankInfo(s,index);
    if(p)rows.push(p);
  });
  const stock=gemStock(s);
  for(const p of rows){
    const n=stock?p.types.reduce((a,t)=>a+gemSupply(stock,t,p.grade,fuse),0):null;
    p.missing=n==null?null:Math.max(0,p.need-n);
    p.ready=p.level===100&&!p.blocked&&!p.evolves&&p.missing===0;
    p.priority=3000*p.shiny+1000*(p.ready&&p.stone&&p.goal===5)+300*(p.rank>0||p.stone&&p.shiny)+200*p.ready+
      45*p.rank+22*p.shiny+20*(p.place>0)+(p.level||0)/5-100*p.evolves;
  }
  return rows.sort((a,b)=>b.priority-a.priority||a.id-b.id);
}
function rankNotes(s){
  if(!s.gems)return [];
  const a=rankCandidates(s).filter(p=>p.shiny&&p.ready);
  return a.length?['闪光下一阶材料够用（逐只独立核算） · '+a.slice(0,8).map(p=>tagMon(s.mons[p.index])+' → '+PC_RANK[p.goal]+(p.stone&&p.goal===5?' 可触发同色石':'')).join(' / ')]:[];
}
