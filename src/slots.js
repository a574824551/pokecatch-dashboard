// Local projections for the five paylines in PokeCatch 0.6.354.
// Export relative winning turns and awards only. No reel stops or random inputs.
const PC_SLOT_MULT=[1,5,10,50,100,250], PC_SLOT_UNITS=40000, PC_SLOT_BET=2500;
function readSlots(s,roll){
  if(typeof roll!=='function'||!s)return null;
  const record=x=>x&&typeof x==='object'&&!Array.isArray(x);
  const cash=n=>Number.isSafeInteger(n)&&n>=0?n:null;
  const c=s.casino,n=c?.n,sq=n?.sq;
  if([c,n,sq].some(x=>x!=null&&!record(x)))return null;
  // The three twenty-stop strips. 0=7, 1=BAR, 2=Pika, 3=Magnet,
  // 4=Psyduck, 5=Shellder, 6=berry. All five lines pay independently.
  const strips=['06452136450236541236','14056325416302546325','50463215463425163425'];
  const pays=[220,66,15,12,10,8,6];
  const tri=(a,b,c)=>a!==b?0:b===c?pays[a]:a==='6'?2:a==='5'?1:0;
  const [x,y,z]=strips.map(q=>q+q.slice(0,2));
  const rows=[];
  for(const m of PC_SLOT_MULT){
    const key=m+'x3', start=sq&&Object.hasOwn(sq,key)?cash(sq[key]):0;
    if(start==null||start>Number.MAX_SAFE_INTEGER-PC_SLOT_UNITS)return null;
    const wins=[];
    for(let j=0;j<PC_SLOT_UNITS/m;j++){
      const pos=key+':'+(start+j);
      const a=Math.min(19,Math.floor(roll('slot',pos,0)*20));
      const b=Math.min(19,Math.floor(roll('slot',pos,1)*20));
      const d=Math.min(19,Math.floor(roll('slot',pos,2)*20));
      const pay=tri(x[a],y[b],z[d])+tri(x[a+1],y[b+1],z[d+1])+tri(x[a+2],y[b+2],z[d+2])
        +tri(x[a],y[b+1],z[d+2])+tri(x[a+2],y[b+1],z[d]);
      if(pay)wins.push(j+1,pay*m);
    }
    rows.push({m,start,wins});
  }
  const p=c?.sess?.pachi;
  return {v:1,rows,visible:cash(c?.sess?.slots?.spins??0),coins:cash(s.items?.coin??0),spins:cash(n?.spins??0),spent:cash(n?.spent??0),won:cash(n?.won??0),
    balls:cash(p?.balls??0),blue:cash(p?.items?.['rare-candy']??0),refund:cash(p?.money??0)};
}
// Dashboard only. Keep older summaries usable without inventing slot observations.
function validSlots(o){
  const nat=n=>Number.isSafeInteger(n)&&n>=0?n:null;
  if(o?.v!==1||!Array.isArray(o.rows)||o.rows.length!==6)return null;
  const out={v:1,rows:[]};
  for(const [i,m] of PC_SLOT_MULT.entries()){
    const row=o.rows[i],w=row?.wins,size=PC_SLOT_UNITS/m;
    if(row?.m!==m||nat(row.start)==null||row.start>Number.MAX_SAFE_INTEGER-PC_SLOT_UNITS||
        !Array.isArray(w)||w.length%2||w.length>size*2)return null;
    for(let j=0;j<w.length;j+=2){
      if(!nat(w[j])||w[j]>size||j&&w[j]<=w[j-2]||!nat(w[j+1])||w[j+1]>1100*m||w[j+1]%m)return null;
    }
    out.rows.push({m,start:row.start,wins:w.slice()});
  }
  for(const k of ['visible','coins','spins','spent','won','balls','blue','refund'])out[k]=nat(o[k]);
  return out;
}
function slotChoices(row,limit){
  const {m,wins}=row,all=[{m,count:0,gain:0,cost:0}];
  for(let i=0,sum=0;i<wins.length&&wins[i]*m<=limit;i+=2){
    sum+=wins[i+1];
    all.push({m,count:wins[i],cost:wins[i]*m*PC_SLOT_BET,gain:sum});
  }
  return all;
}
// Grouped knapsack: one prefix per multiplier. At each cost keep the largest
// gain, breaking ties by fewer spins. A cheaper prefix with >= gain dominates.
// Sweep in descending multiplier order so the widest list is processed last.
function slotPlan(slots,budget,goal=0){
  if(!slots?.rows||!Number.isFinite(budget)||budget<0||!Number.isSafeInteger(goal)||goal<0)return null;
  const limit=Math.min(PC_SLOT_UNITS,Math.floor(budget/PC_SLOT_BET)),zero={cost:0,gain:0,spins:0,steps:[]};
  let frontier=[zero],efficient=null;
  const singles=[];
  for(let i=slots.rows.length-1;i>=0;i--){
    const options=slotChoices(slots.rows[i],limit);
    const best=goal?options.find(x=>x.gain>=goal)||options.at(-1):options.at(-1);
    singles.unshift(best);
    for(const op of options)if(op.gain&&(!efficient||op.gain*efficient.cost>efficient.gain*op.cost||
        op.gain*efficient.cost===efficient.gain*op.cost&&op.cost<efficient.cost))efficient=op;
    if(options.length===1)continue;
    const gain=new Int32Array(limit+1),spins=new Int32Array(limit+1);
    const parent=new Int32Array(limit+1),pick=new Int32Array(limit+1);
    for(let f=0;f<frontier.length;f++){
      const a=frontier[f],base=a.cost/PC_SLOT_BET;
      for(let j=0;j<options.length;j++){
        const b=options[j],at=base+b.cost/PC_SLOT_BET;
        if(at>limit)break;
        const score=a.gain+b.gain,n=a.spins+b.count;
        if(score>gain[at]||score===gain[at]&&n<spins[at]){
          gain[at]=score;spins[at]=n;parent[at]=f;pick[at]=j;
        }
      }
    }
    const next=[zero];
    for(let at=1;at<=limit;at++){
      if(gain[at]<=next.at(-1).gain)continue;
      const a=frontier[parent[at]],b=options[pick[at]];
      next.push({cost:at*PC_SLOT_BET,gain:gain[at],spins:spins[at],steps:b.count?[...a.steps,b]:a.steps});
      if(goal&&gain[at]>=goal)break;
    }
    frontier=next;
  }
  const opt=frontier.at(-1);
  return {...opt,singles,efficient,met:opt.gain>=goal,goal,cap:limit*PC_SLOT_BET};
}
function slotDelta(a,b){
  if(!a||!b)return null;
  let turns=0,expected=0,paid=0;
  for(let i=0;i<a.rows.length;i++){
    const r=a.rows[i],now=b.rows[i],count=now.start-r.start;
    if(count<0||r.m*count>PC_SLOT_UNITS)return {status:'range'};
    turns+=count;paid+=r.m*PC_SLOT_BET*count;
    // Make sure the two summaries have the same continuation on the overlap.
    let j=0,k=0;
    for(;j<r.wins.length&&r.wins[j]<=count;j+=2)expected+=r.wins[j+1];
    while(j<r.wins.length){
      if(r.wins[j]-count!==now.wins[k]||r.wins[j+1]!==now.wins[k+1])return {status:'different'};
      j+=2;k+=2;
    }
    if(now.wins[k]<=PC_SLOT_UNITS/r.m-count)return {status:'different'};
  }
  if(!turns)return null;
  if(['spins','won','spent'].some(k=>a[k]==null||b[k]==null))return {status:'missing'};
  const actual=b.won-a.won;
  const ok=b.spins-a.spins===turns&&b.spent-a.spent===paid&&actual===expected;
  return {status:ok?'ok':'mismatch',turns,expected,actual,paid};
}
function slotLines(s,prev,budget=10000000,goal=0){
  if(!s?.slots)return [];
  const p=slotPlan(s.slots,Math.min(budget,s.money??budget),goal),d=slotDelta(prev?.slots,s.slots);
  return ['游戏城 · 可用代币 '+(s.slots.coins??'未知')+' · 预算 '+p.cap+' ₽'+(goal?' · 目标新增 '+goal:''),
    d&&d.status!=='ok'?'两份游戏城摘要未能核对，请确认账号与存档进度。':
      (p.steps.map(x=>'×'+x.m+' 转 '+x.count+' 次').join(' → ')||'暂无收益')+' · 花费 '+p.cost+' ₽ · 预计 +'+p.gain+' 代币',
    ...(d?.status==='ok'?['已核对 '+d.turns+' 转 · 实得 '+d.actual+' 代币']:[])];
}
