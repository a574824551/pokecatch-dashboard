const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const api=vm.runInNewContext(source('src/slots.js')+'\n;({readSlots,validSlots,slotPlan,slotDelta})');
const clean=value=>JSON.parse(JSON.stringify(value));
const tiers=[1,5,10,50,100,250];
const fixture=()=>({
  fmt:2,mz:{m:[]},dex:{},adv:{chapter:1},money:100000000,items:{coin:321},
  trainer:{id:'PRIVATE-SYNTHETIC',since:12345},session:'PRIVATE-SESSION',
  casino:{n:{spins:75,spent:14962500,won:10015,
    sq:{'1x3':10,'5x3':11,'10x3':12,'50x3':13,'100x3':14,'250x3':15,'1x1':991,'other':'PRIVATE-STRING'}},
    sess:{slots:{spins:1,spent:2500,won:0,sq:{'1x3':555}},
      pachi:{balls:17500,mid:250,money:7404000,items:{'rare-candy':280,'exp-candy-xl':100}}}}
});

// Independent reference: select the left and right endpoint of a line. Its middle
// row is their arithmetic mean. Reels are encoded as 7, BAR, fruit, shell, etc.
const strips=['7RDKPBMRDK7PMRKDBPMR','BD7KRMPKDBRM7PKDRMPK','K7DRMPBKDRMDPKBRMDPK'];
function reference(index){
  const stops=[Math.floor(index/400),Math.floor(index/20)%20,index%20];
  const at=(col,row)=>strips[col][(stops[col]+row)%20];
  const triples={'7':220,B:66,P:15,M:12,D:10,K:8,R:6};
  let pay=0;
  for(const [left,right] of [[0,0],[1,1],[2,2],[0,2],[2,0]]){
    const symbol=at(0,left);
    if(symbol!==at(1,(left+right)/2))continue;
    if(symbol===at(2,right))pay+=triples[symbol];
    else if(symbol==='K')pay++;
    else if(symbol==='R')pay+=2;
  }
  return pay;
}
test('五线逐局核对全部 8000 种停位，六档倍率各用自己的累计局号',()=>{
  const raw=fixture(),before=JSON.stringify(raw),payout=Array.from({length:8000},(_,i)=>reference(i));
  assert.equal(payout.reduce((sum,n)=>sum+n),18485);
  assert.equal(payout.filter(Boolean).length,2811);
  // 777, two on right only, fruit pair, full fruit line, shell pair, shell triple, two lines.
  assert.deepEqual([40,26,65,63,421,426,1345].map(n=>payout[n-1]),[220,0,2,6,1,8,67]);
  const roll=(type,index,lane)=>{
    assert.equal(type,'slot');
    const [key,count]=String(index).split(':');
    assert.ok(/^\d+x3$/.test(key));
    assert.ok([0,1,2].includes(lane));
    const pos=Number(count)-raw.casino.n.sq[key];
    assert.ok(Number.isSafeInteger(pos)&&pos>=0);
    return (Math.floor(pos/[400,20,1][lane])%20+.5)/20;
  };
  const result=clean(api.readSlots(raw,roll));
  assert.equal(JSON.stringify(raw),before);
  assert.equal(result.v,1);assert.equal(result.visible,1);
  assert.deepEqual([result.spins,result.spent,result.won,result.coins],[75,14962500,10015,321]);
  assert.deepEqual([result.balls,result.blue,result.refund],[17500,280,7404000]);
  assert.deepEqual(result.rows.map(row=>row.m).sort((a,b)=>a-b),tiers);
  for(const row of result.rows){
    assert.equal(row.start,raw.casino.n.sq[row.m+'x3']);
    const expected=[];
    for(let n=1;n*row.m<=40000;n++){
      const amount=payout[(n-1)%8000]*row.m;
      if(amount)expected.push(n,amount);
    }
    assert.deepEqual(row.wins,expected,'×'+row.m);
  }
  assert.deepEqual(clean(api.validSlots(result)),result);
  assert.equal(api.readSlots(raw,null),null);
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE|trainer|session|seed|secret/i);
});

test('计数缺失与损坏分开处理，预报拒绝越界、不成对、逆序及错倍率的奖励',()=>{
  const zero=api.readSlots({},()=>0);
  assert.ok(zero.rows.every(r=>r.start===0&&r.wins.length===0));
  const raw=fixture();
  raw.casino.n.sq['1x3']=-1;
  assert.equal(api.readSlots(raw,()=>0),null);
  for(const wins of [[1],[1,0],[0,5],[8001,5],[2,5,1,5],[2,5,2,10],[1,6],['1',5],[1,Infinity]]){
    const bad=clean(zero);
    bad.rows[1].wins=wins;
    assert.equal(api.validSlots(bad),null);
  }
  const cap=clean(zero);
  cap.rows[5].wins=[160,250];
  assert.equal(compare(cap,100000000-1).gain,0);
  const max=compare(cap,105000000);
  assert.equal(max.cap,100000000);
  assert.equal(max.gain,250);
});

test('两份摘要跨倍率核对新代币，区分异档、错账、回退和缺失',()=>{
  const rows=tiers.map(m=>({m,start:7,wins:[]}));
  rows[0].wins=[2,8,4,6];rows[1].wins=[1,10,6,50];
  const before={rows,spins:42,spent:10000000,won:100,coins:300};
  const after=clean(before);
  Object.assign(after,{spins:47,spent:10042500,won:118,coins:0});
  after.rows[0]={m:1,start:9,wins:[2,6,39999,2]};
  after.rows[1]={m:5,start:10,wins:[3,50,8000,10]};
  assert.deepEqual(clean(api.slotDelta(before,after)),{status:'ok',turns:5,expected:18,actual:18,paid:42500});
  assert.equal(api.slotDelta(before,before),null);
  assert.equal(api.slotDelta(after,before).status,'range');
  assert.equal(api.slotDelta(before,{...after,won:null}).status,'missing');
  assert.equal(api.slotDelta(before,{...after,won:119}).status,'mismatch');
  after.rows[1].wins[1]=75;
  assert.equal(api.slotDelta(before,after).status,'different');
});

// Enumerate every prefix length, including misses and overshooting the goal.
// No assumptions about the planner's order or tie-breaking across multipliers.
function brute(rows,budget,goal){
  let max=0,min=Infinity;
  function visit(i,cost,gain){
    if(i===rows.length){
      max=Math.max(max,gain);
      if(goal>0&&gain>=goal)min=Math.min(min,cost);
      return;
    }
    const {m,wins}=rows[i],price=2500*m;
    let earned=0,j=0;
    const last=wins.at(-2)||0;
    for(let n=0;n<=last&&cost+price*n<=budget;n++){
      if(wins[j]===n){earned+=wins[j+1];j+=2}
      visit(i+1,cost+n*price,gain+earned);
    }
  }
  visit(0,0,0);
  return {max,min};
}
function compare(slots,budget,goal=0){
  const best=brute(slots.rows,budget,goal),result=clean(api.slotPlan(slots,budget,goal));
  const msg='budget='+budget+', goal='+goal;
  assert.ok(result.cost<=budget,msg);
  let spent=0,total=0,spins=0;
  const paid=new Map();
  for(const step of result.steps){
    const {m,count,cost,gain}=step;
    assert.ok(Number.isSafeInteger(count)&&count>0);
    const {wins}=slots.rows.find(r=>r.m===m);
    const prev=paid.get(m)||0;
    let check=0;
    for(let j=0;j<wins.length;j+=2)if(wins[j]>prev&&wins[j]<=prev+count)check+=wins[j+1];
    assert.equal(gain,check,msg);
    assert.equal(cost,m*2500*count,msg);
    paid.set(m,prev+count);
    spent+=cost;total+=gain;spins+=count;
  }
  assert.deepEqual([result.cost,result.gain,result.spins],[spent,total,spins],msg);
  if(Number.isFinite(best.min)){
    assert.equal(result.cost,best.min,msg);
    assert.ok(result.gain>=goal,msg);
  }else assert.equal(result.gain,best.max,msg);
  return result;
}
test('预算上限、最省达标、目标超出能力均与所有混合前缀穷举一致',()=>{
  const rewards=[[1,2,4,1,5,66,9,10],[1,10,3,75],[2,660,3,80],[1,500,3,11000],[2,22000],[1,16500]];
  const slots={v:1,coins:99999,spins:0,spent:0,won:0,rows:tiers.map((m,i)=>({m,start:0,wins:rewards[i]}))};
  const original=JSON.stringify(slots);
  for(const units of [1,4,5,9,10,15,20,25,36,50,70,150,200,250,351,649]){
    for(const goal of [0,1,70,660,661,11000,999999]){
      compare(slots,2500*units+2499,goal);
    }
  }
  const mixed=compare(slots,62500);
  assert.equal(mixed.gain,729);
  assert.equal(mixed.steps.length,2);
  assert.equal(compare(slots,62500,660).cost,50000);
  assert.equal(JSON.stringify(slots),original);
});
test('构建后的只读扩展根据倍率单独前移，导入摘要去除识别信息',()=>{
  const read=new vm.Script(source('Chrome扩展/read.js'));
  function extract(raw){
    const snapshot=read.runInNewContext({
      location:{origin:'https://pokecatch-online.app'},
      localStorage:{getItem(key){assert.equal(key,'gachamon-save-v1');return JSON.stringify(raw)}}
    }).result;
    assert.equal(snapshot.extractVersion,17);
    assert.doesNotMatch(JSON.stringify(snapshot),/PRIVATE|SYNTHETIC|trainer|session|seed|secret/i);
    return clean(snapshot.slots);
  }
  const fixture1=fixture(),a=extract(fixture1);
  fixture1.casino.n.sq['10x3']++;
  fixture1.casino.n.spins++;
  fixture1.casino.n.spent+=25000;
  const b=extract(fixture1);
  for(const row of a.rows){
    const after=b.rows.find(r=>r.m===row.m);
    if(row.m!==10){assert.deepEqual(after,row);continue}
    assert.equal(after.start,row.start+1);
    const shifted=[];
    for(let i=0;i<row.wins.length;i+=2)if(row.wins[i]>1)shifted.push(row.wins[i]-1,row.wins[i+1]);
    const last=after.wins.at(-2)===4000?after.wins.slice(0,-2):after.wins;
    assert.deepEqual(last,shifted);
  }
  const dirty=clean(b);
  dirty.trainer='PRIVATE';dirty.rows[0].memo='<script>';
  assert.deepEqual(clean(api.validSlots(dirty)),b);
  assert.equal(api.validSlots(null),null);
});

test('游戏统计给出每段停手局数，手填转数抵扣预算，旧摘要不保留上一份结果',()=>{
  const {JSDOM}=require('jsdom');
  const w=new JSDOM(source('挂机看板.html'),{runScripts:'dangerously',url:'file:///board.html'}).window;
  try{
    const el=id=>w.document.getElementById(id);
    const rows=tiers.map(m=>({m,start:42,wins:[]}));
    rows[0].wins=[2,10,3,11];rows[1].wins=[1,90];
    const s={at:Date.now(),schema:'pc-view-1',extractVersion:17,mons:[],dex:[],money:20000,
      slots:{v:1,visible:19,spins:200,spent:8000000,won:903,coins:50,rows,balls:100,blue:2}};
    w.accept(s);w.show('casino');
    assert.match(el('slotSteps').textContent,/统计到第 20 局停/);
    assert.match(el('slotSteps').textContent,/统计到第 23 局停/);
    assert.match(el('slotAnswer').textContent,/111 代币/);
    el('slotCount5').value=1;w.renderSlots();
    assert.match(el('slotDone').textContent,/12,500/);
    assert.doesNotMatch(el('slotSteps').textContent,/×5 转/);
    assert.match(el('slotSteps').textContent,/统计到第 23 局停/);
    el('slotUseRate').click();assert.equal(Number(el('slotYield').value),40);
    el('slotGoal').value=91;w.renderSlots();
    assert.match(el('slotAnswer').textContent,/100 代币/);
    assert.match(el('slotSteps').textContent,/第 22 局停/);
    w.accept({...s,at:s.at+10,extractVersion:16,slots:undefined});
    assert.equal(el('slotActions').hidden,true);assert.equal(el('slotModes').hidden,true);
    assert.match(el('slotAnswer').textContent,/1\.7/);
  }finally{w.close()}
});
