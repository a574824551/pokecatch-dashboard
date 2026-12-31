let slotCompare=null,slotView=null,slotDelay;
const slotID=m=>'slotCount'+m;
const slotCost=n=>nfmt(n)+' ₽';
const slotRate=x=>x.gain?Math.round(x.cost/x.gain*100)/100+' ₽ / 币':'—';
const slotGain=n=>'+'+nfmt(n)+' 代币';
function slotUpdate(old,fresh,first){
  slotCompare=slotDelta((old?.slots&&old.at<fresh.at?old:first!==fresh?first:null)?.slots,fresh.slots);
  for(const m of PC_SLOT_MULT)$(slotID(m)).value=0;
  slotView=null;
  $('slotFrom').value=1;
  if($('slotYield').dataset.from==='sample'){$('slotYield').value=32;delete $('slotYield').dataset.from}
}
function slotHome(){
  const s=snap?.slots;
  $('slotStrip').hidden=!s;
  if(s)$('slotIntro').textContent='游戏城 · 现有 '+nfmt(s.coins)+' 代币 · 已读六档转数'+
    (slotCompare?.status==='ok'?' · 刚核对 '+nfmt(slotCompare.turns)+' 转':'');
}
function slotCheck(){
  const d=slotCompare;
  const warning={different:'两次结果序列对不上。请核对账号、游戏版本和保存状态，再单独导入最新一份。',range:'两次读取间转数回退或超过可验证范围，请重新确认进度。',missing:'缺少累计统计，不能核对这两次记录。'};
  const box=$('slotVerify');box.hidden=!d;box.classList.toggle('good',d?.status==='ok');
  if(!d)return;
  box.textContent=warning[d.status]||('两次读取间共 '+nfmt(d.turns)+' 转，预计 '+nfmt(d.expected)+' 币，实得 '+nfmt(d.actual)+' 币。'+
    (d.status==='ok'?'转数、花费和收入一致。':'统计不一致，先停下自动旋转，等存档完成后再核对。'));
}
function slotShift(s){
  let cost=0,gain=0,turns=0;
  const rows=[];
  for(const r of s.rows){
    const n=Number(val(slotID(r.m))),limit=PC_SLOT_UNITS/r.m;
    if(!Number.isInteger(n)||n<0||n>limit)return {error:'×'+r.m+' 的已转次数请填 0 至 '+nfmt(limit)+' 之间的整数。'};
    turns+=n;cost+=n*r.m*PC_SLOT_BET;
    if(!n){rows.push(r);continue}
    const wins=[];
    for(let i=0;i<r.wins.length;i+=2){
      if(r.wins[i]<=n)gain+=r.wins[i+1];
      else wins.push(r.wins[i]-n,r.wins[i+1]);
    }
    rows.push({m:r.m,start:r.start+n,wins,skip:n});
  }
  return {cost,gain,rows,turns};
}
function slotPayouts(r,count=10,start=1){
  let i=0;
  while(i<r.wins.length&&r.wins[i]<start)i+=2;
  const result=[];
  for(let j=start;j<start+count;j++){
    const win=r.wins[i]===j;
    result.push(win?r.wins[i+1]:0);
    if(win)i+=2;
  }
  return result;
}
function slotInspect(m,from=1){
  if(!slotView)return;
  const r=slotView.rows.find(x=>x.m===m),limit=PC_SLOT_UNITS/m-(r.skip||0);
  const start=Math.max(1,Math.min(limit,Math.floor(from)||1)),last=Math.min(start+9,limit);
  $('slotPick').value=m;$('slotFrom').value=start;$('slotFrom').max=Math.max(1,limit);
  $('slotPrev').disabled=start===1;$('slotNext').disabled=last>=limit;
  $('slotRange').textContent=limit?'×'+m+' · 累计第 '+nfmt(r.start+start)+' 至 '+nfmt(r.start+last)+' 转':'这档已到推算上限，需重新提取。';
  const seq=slotPayouts(r,last-start+1,start);
  put('slotTicks',seq.map((v,i)=>'<div class="'+(v>=66*m?'big':v?'hit':'')+'"><small>第 '+(start+i)+' 转</small><b>'+(v?'+'+nfmt(v):'0')+'</b></div>').join(''));
}
function slotRenderPlan(v,p,y,cap,goal){
  const ratio=p.efficient,best=p.singles.slice().sort((a,b)=>
    goal&&a.gain>=goal&&b.gain>=goal?a.cost-b.cost||b.gain-a.gain:b.gain-a.gain||a.cost-b.cost)[0];
  const total=v.gain+p.gain,spent=v.cost+p.cost;
  const heading=goal?(total>=goal?'达到新增目标的最低花费':'预算不足，以下是最多能拿到的代币'):'预算内最多新增代币';
  const quick=ratio?'单价最低的一段是 ×'+ratio.m+' 转 '+nfmt(ratio.count)+' 次，得 '+nfmt(ratio.gain)+' 币，'+slotRate(ratio)+'。':'';
  const blues=Math.floor(total/5)*5*y/10000;
  const yieldText=' · 约 '+blues.toFixed(1)+' 颗神奇糖果';
  put('slotAnswer','<div class="slot-hero"><small>'+heading+(v.cost?' · 含已转试算':'')+'</small><b>'+slotGain(total)+'</b>'+
    '<div>总花费 '+slotCost(spent)+' · 余下预算 '+slotCost(cap-spent)+yieldText+'</div>'+
    '<small>'+(p.gain?'接下来 '+nfmt(p.spins)+' 转，分 '+p.steps.length+' 档，'+slotRate(p)+'。':goal&&total>=goal?'已达到新增目标。':'剩余预算内没有能拿到代币的组合。')+'</small></div>'+
    (quick?'<p>'+quick+'</p>':'')+(blues>0?'<small>按这组出糖率，未扣弹珠返款约 '+slotCost(Math.round(spent/blues))+' / 颗。按长期平均汇率，同样花费约得 '+nfmt(Math.round(spent/2500*2.310625))+' 代币。</small>':''));
  $('slotDone').textContent='已转部分预计花费 '+slotCost(v.cost)+' · '+slotGain(v.gain);
  let sum=v.gain,seen=v.turns;
  const stops=new Map(p.steps.map(x=>[x.m,snap.slots.visible==null?'':'统计到第 '+nfmt(snap.slots.visible+(seen+=x.count))+' 局停']));
  const verify=m=>'<button data-inspect="'+m+'">逐转核对</button>';
  put('slotSteps',p.steps.map((x,i)=>{
    sum+=x.gain;
    return '<div class="slot-step"><div><b>'+(i+1)+'.　×'+x.m+' 转 '+nfmt(x.count)+' 次</b><small>'+stops.get(x.m)+'</small></div>'+
      '<div><b>'+slotGain(x.gain)+'</b><small>'+slotCost(x.cost)+' · 累计新增 '+nfmt(sum)+' 币</small></div>'+verify(x.m)+'</div>';
  }).join('')||empty('本次无须再转。可修改预算或已转次数。'));
  put('slotRows',p.singles.map((x,i)=>{
    const r=v.rows[i],hit=x.gain&&x.m===best.m;
    return '<div class="slot-box'+(hit?' hit':'')+'"><div class="line"><strong>×'+x.m+'</strong>'+
      (hit?'<span class="pill">'+(p.goal&&best.gain>=p.goal?'达标最省':'单档最高')+'</span>':'')+
      '<small>起点 '+nfmt(r.start)+'</small></div><p><b>'+(x.gain?'转 '+nfmt(x.count)+' 次 · '+slotGain(x.gain):'剩余预算内无收益')+'</b></p><small>'+
      slotCost(x.cost)+' · '+slotRate(x)+'</small><div class="line"><small>'+(p.goal?(x.gain>=p.goal?'已达目标':'未达目标'):'下一转 +'+nfmt(slotPayouts(r,1)[0]))+'</small>'+verify(x.m)+'</div></div>';
  }).join(''));
  slotView={rows:v.rows,plan:p,copy:['PokeCatch 游戏城 · '+stamp(snap.at)+' 读取 · 后续 '+slotCost(p.cost)+' · '+slotGain(p.gain),
    ...p.steps.map(x=>'×'+x.m+' 转 '+x.count+' 次，+'+x.gain+' 币　'+stops.get(x.m))].join('\n')};
  $('slotCopy').disabled=!p.gain;
  $('slotOrigin').textContent=snap.slots.visible==null?'未读到游戏统计局数，请按各档新增转数核对。':'起点是游戏「统计」的第 '+nfmt(snap.slots.visible)+' 局。按下表顺序转且不要重置统计。换档前停自动，最后几转手动点。';
  slotInspect(p.steps[0]?.m||10);
}
function renderSlots(){
  clearTimeout(slotDelay);
  const s=snap?.slots,raw=Number(val('slotBudget')),goal=Number(val('slotGoal')),rate=Number(val('slotYield'));
  const budget=Math.floor(raw*10000),cap=Math.min(budget,snap&&!snap.history?snap.money??budget:budget);
  slotView=null;slotCheck();
  $('slotAsOf').textContent=s?stamp(snap.at)+' · 库存 '+nfmt(s.coins)+' 代币':'等待 2.1 摘要';
  $('slotUseRate').hidden=!(s?.balls>0&&s.blue!=null&&s.blue<=s.balls);
  const basis=s?.balls>0&&s.blue!=null?'弹珠台统计 '+nfmt(s.balls)+' 颗球、'+nfmt(s.blue)+' 颗神奇糖果。':'';
  $('slotBasis').textContent=(s?'存档可用 '+(snap.money==null?'金额未知':slotCost(snap.money))+'。':'')+
    (cap<budget?'按余额限制总预算。':'')+basis+'默认每万代币 32 颗是玩家样本，弹珠收益只作估算。';
  const fail=msg=>{put('slotAnswer',empty(msg));$('slotOrigin').textContent='';$('slotModes').hidden=true;$('slotSteps').innerHTML='';$('slotCopy').disabled=true;$('slotDone').textContent=''};
  $('slotActions').hidden=!s;
  if(!s)return fail([17,18,19,20,21].includes(snap?.extractVersion)?'未读到完整的游戏城计数或本地计算条件，请等游戏保存后重新提取。':
    '旧摘要不能复算个人顺序。请重新拖入 2.1 书签或重新加载扩展，停下自动旋转并等 5 秒，在原游戏页读取。无需先花金币。');
  if(slotCompare&&['mismatch','different','range'].includes(slotCompare.status)){
    $('slotActions').hidden=true;return fail('前后记录无法验证，已暂停显示推荐。请单独导入当前账号新提取的一份摘要。');
  }
  if(!(raw>0&&raw<=10000&&Number.isSafeInteger(goal)&&goal>=0&&goal<=1e8))return fail('请填入大于 0 且不超过 1 亿的预算（万 ₽），代币目标为非负整数或留空。');
  if(!(rate>=0&&rate<=2000&&val('slotYield')!==''))return fail('请填入 0 到 2000 之间的糖果估算值。');
  const v=slotShift(s);
  if(v.error||v.cost>cap)return fail(v.error||'手填已转花费超过当前总预算，请修改已转次数或预算。');
  $('slotModes').hidden=false;
  const p=goal&&goal<=v.gain?slotPlan(v,0):slotPlan(v,cap-v.cost,Math.max(0,goal-v.gain));
  slotRenderPlan(v,p,rate,cap,goal);
}
function setupSlots(){
  for(const m of PC_SLOT_MULT)$('slotPick').add(new Option('×'+m,m));
  put('slotOffsets',PC_SLOT_MULT.map(m=>'<label>×'+m+' 已转<input type="number" id="'+slotID(m)+'" inputmode="numeric" min="0" max="'+(PC_SLOT_UNITS/m)+'" value="0"></label>').join(''));
  $('casino').addEventListener('input',e=>{
    if(e.target.id==='slotPick'||e.target.id==='slotFrom')return;
    if(e.target.id==='slotYield')delete $('slotYield').dataset.from;
    clearTimeout(slotDelay);slotDelay=setTimeout(renderSlots,130);
  });
  $('casino').addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.cap){$('slotBudget').value=b.dataset.cap;renderSlots()}
    if(b.dataset.inspect&&slotView){slotInspect(+b.dataset.inspect);$('slotPick').scrollIntoView?.({block:'center'})}
  });
  $('slotPick').onchange=()=>slotInspect(+val('slotPick'));
  $('slotFrom').onchange=()=>slotInspect(+val('slotPick'),+val('slotFrom'));
  $('slotPrev').onclick=()=>slotInspect(+val('slotPick'),+val('slotFrom')-10);
  $('slotNext').onclick=()=>slotInspect(+val('slotPick'),+val('slotFrom')+10);
  $('slotZero').onclick=()=>{for(const m of PC_SLOT_MULT)$(slotID(m)).value=0;renderSlots()};
  $('slotUseRate').onclick=()=>{const s=snap.slots;if(!s?.balls)return;$('slotYield').value=(s.blue*2000/s.balls).toFixed(2);$('slotYield').dataset.from='sample';renderSlots()};
  $('slotCopy').onclick=async()=>{if(!slotView)return;try{await navigator.clipboard.writeText(slotView.copy);note('已复制后续旋转计划。')}catch{note('无法写入剪贴板，请手动复制分段计划。')}};
}
