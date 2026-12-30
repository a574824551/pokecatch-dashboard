// The comparison sample is independent of wild encounter counters.
// It stays in memory only and is discarded when a new file pair is imported.
let huntBase=null,huntSample=null,huntId=0,huntPicked=false;
const huntTrackable=a=>a&&['normal','shiny','mega','world'].includes(a.kind);
const huntDesc=a=>HUNT_LABEL[a.kind]+' · '+cn(a.id);
function huntPopulate(kind,id=0){
  const select=$('huntTarget');
  const valid=HUNT_IDS.filter(x=>kind==='shiny'?x!==493:huntPrimary(x)===kind);
  const order=x=>{
    const row=huntRow(snap,kind,x);
    return row&&!row.caught?0:kind==='shiny'&&snap?.elite?.bosses?.some(y=>y.tier===5&&y.id===x)?1:2;
  };
  valid.sort((a,b)=>order(a)-order(b)||a-b);
  select.replaceChildren(new Option('不指定 · 手动试算','0'));
  for(const x of valid){
    const row=huntRow(snap,kind,x);
    const prefix=row?.caught?'已抓 · ':row?.tries!=null?row.tries+' 球 · ':'';
    select.add(new Option(prefix+cn(x)+' #'+x,String(x)));
  }
  huntId=valid.includes(id)?id:kind==='world'?493:0;
  select.value=String(huntId);
  $('huntTargetLabel').hidden=['custom','world'].includes(kind);
}
function huntSelect(kind,id,reset=true){
  $('bossType').value=kind;huntPopulate(kind,id);
  const r=huntRow(snap,kind,huntId);
  $('huntMiss').value=String(r&&!r.caught&&r.tries!=null?r.tries:0);
  $('huntMiss').readOnly=kind!=='normal'||!!(r&&!r.caught&&r.tries!=null);
  $('ratePct').readOnly=kind!=='custom';
  $('ratePct').value=kind==='custom'?'':'1';
  if(reset){
    $('huntMethod').value='auto';$('perhour').value=$('huntSec').value=$('huntWin').value='';
  }
}
function huntUpdate(fresh,reset=false){
  const a=fresh?.hunts?.active;
  if(reset){huntBase=null;huntSample=null;huntPicked=false}
  let sample=huntCompare(huntBase,fresh);
  if(!sample){
    huntSample=null;huntBase=fresh;
  }else{
    if(!huntSample?.perHour||sample.perHour||sample.dt>=900000||sample.source!==huntSample.source)
      huntSample=sample;
    if(sample.perHour&&sample.dt>=1800000)huntBase=fresh;
  }
  const focus=!huntPicked&&huntTrackable(a)?a:null;
  const kind=focus?.kind||val('bossType')||'shiny',id=focus?.id||huntId;
  const changed=kind!==val('bossType')||id!==huntId;
  if(reset||changed){
    huntSelect(kind,id);
  }else if(kind!=='custom'){
    // Keep hand-entered targets and rates during periodic reads. Update only
    // the fields backed by a recorded count, even before the first sample.
    const r=huntRow(fresh,kind,id);
    huntPopulate(kind,id);
    const known=r&&!r.caught&&r.tries!=null;
    if(known||$('huntMiss').readOnly)$('huntMiss').value=String(known?r.tries:0);
    $('huntMiss').readOnly=kind!=='normal'||!!known;
  }
  if(typeof replayUpdated==='function')replayUpdated(fresh);
}
function huntHome(){
  const a=snap?.hunts?.active;
  $('huntStrip').hidden=!a;
  if(!a)return;
  const r=huntRow(snap,a.kind,a.id),v=r?.tries;
  $('huntSummary').textContent=huntDesc(a)+(r?.caught?' · 已捕获':v!=null?' · '+v+' 次有效投球':'')+
    (a.kind==='normal'&&v!=null&&!r.caught?' · 下一球 '+huntPercent(normalThrow(v,huntBoost(snap.hunts,Date.now()))):
     a.kind==='shiny'?' · 每球 1%':a.kind==='elite'?' · 需前台打层':'');
}
function huntLog(){
  const history=$('huntHistory').checked;
  const rows=(snap?.hunts?.rows||[]).filter(r=>(history||!r.caught)&&r.tries!=null)
    .sort((a,b)=>Number(a.caught)-Number(b.caught)||b.tries-a.tries);
  put('huntLog',rows.map(r=>{
    const extra=r.caught?'含最后一球':r.kind==='normal'?huntPity(r.tries):r.kind==='roam'?'游走单独判定':'固定 1%';
    const pct=r.kind==='normal'&&!r.caught?' · '+huntPercent(normalThrow(r.tries,huntBoost(snap.hunts,Date.now()))):'';
    return '<div class="huntLogRow"><div><b>'+esc(cn(r.id))+'</b><small>'+HUNT_LABEL[r.kind]+'</small></div><b>'+r.tries+
      ' 球'+(r.caught?' · 已抓':'')+'</b><span>'+extra+pct+'</span>'+(r.kind==='roam'||r.caught?'<span></span>':
      '<button data-hunt="'+r.kind+'" data-mon="'+r.id+'">试算</button>')+'</div>';
  }).join('')||empty(snap?.hunts?'暂无符合条件的投球记录。':'请用 1.7 版书签或扩展重新提取。'));
}
function renderBoss(){
  const kind=val('bossType'),id=huntId,a=snap?.hunts?.active,h=snap?.hunts;
  const r=huntRow(snap,kind,id),here=a&&a.kind===kind&&a.id===id;
  const now=Date.now(),normal=kind==='normal',custom=kind==='custom';
  const method=val('huntMethod'),byFight=method==='fight',auto=method==='auto';
  $('huntRateLabel').hidden=byFight;$('huntWinLabel').hidden=$('huntSecLabel').hidden=!byFight;
  $('huntFailLabel').hidden=!normal;
  $('huntBadge').textContent=r?.caught?'已捕获 · 重新试算':here?'当前挑战':'手动试算';
  $('huntSource').textContent=!h?'未读取 1.7 版投球记录，仍可手动试算。':!a?'读取时未在神兽捕获战。选择下方目标，或从投球记录点「试算」。':
    '读取时为 '+huntDesc(a)+(a.kind==='elite'?' · 精英Ⅰ至Ⅴ需前台通关，不会投球。':a.kind==='roam'?' · 游走捕获另计。':a.kind==='riddle'?' · 尚未进入捕获。':a.won?' · 已结束。':a.paused?' · 暂停中。':'。')+
    (a.team?'出战 '+a.team.map(([x,,,sh])=>(sh?'★':'')+cn(x)).join('、'):'');
  const sm=here?huntSample:null;
  const per=auto?sm?.perHour||0:byFight?huntPace(+val('huntWin'),+val('huntSec'))||0:+val('perhour');
  if(auto)$('perhour').value=per?String(+per.toFixed(2)):'';
  const speedMsg=auto?(sm?'间隔 '+huntTime(sm.dt/HUNT_HOUR)+'，'+sm.source+'样本新增 '+sm.throws+' 球。'+
    (per?'按每小时约 '+per.toFixed(1)+' 球估算。':'至少间隔 1 分钟且新增 3 球才估速。'):
    '在同一存档、同一捕获阶段、同一队伍连续读取两次，或同时导入前后两份 1.6 及以上版本的摘要。建议采样 15 分钟以上，勿混用两台设备的存档。'):
    byFight?(per?'折合每小时约 '+per.toFixed(1)+' 球。':'请输入 0 到 100 之间的正胜率和完整单场秒数。'):'请填每小时成功出手的球数，不要填开战次数。';
  $('huntSpeed').textContent=speedMsg+(auto&&sm?.source==='在线'?' 在线样本仅供参考，离线行动速度可能不同。':'');
  const mult=normal?huntBoost(h,now):1,misses=val('huntMiss')===''?NaN:+val('huntMiss');
  const plan=huntPlan({kind,rate:+val('ratePct'),misses,n:+val('wins'),perHour:per,boost:mult,boostMs:mult>1?h.boostUntil-now:0});
  const limit=val('huntHours')?huntWindow(kind,id,now,+val('huntHours')):null;
  const info=[];
  if(r?.caught)info.push('已捕获'+(r.tries==null?'':'，历史 '+r.tries+' 球含最后的成功球')+'。下面按新一轮估算。');
  else if(r?.tries!=null)info.push('已记录 '+r.tries+' 次有效投球未中。');
  if(normal){
    if(r?.tries==null)info.push('缺少该目标的连空记录，按输入的球数试算。');
    if(plan)info.push(huntPity(misses)+'。');
    if(mult>1)info.push('捕获倍率 ×'+mult+' 至 '+stamp(h.boostUntil)+'。'+(per?'按估速计入到期前的投球。':'未测速，仅下一球展示增益，其余按无果估算。'));
  }
  if(kind==='shiny'&&id&&!r?.caught&&!Object.hasOwn(PC_ELITE_MEGA,id)){
    const base=[38601,38602,38603].includes(id)?386:[64901,64902,64903,64904].includes(id)?649:id;
    const t=snap?.elite?.bosses?.find(x=>x.id===base)?.tier;
    if(!here&&t!=null&&t<5)info.push('精英已过 '+t+' / 5，先过Ⅴ再挂闪光。');
  }
  if(limit?.restriction)info.push(limit.restriction+'。');
  $('huntInfo').textContent=info.join(' ');
  $('bossHint').textContent=normal?'普通定点每球基础 3/255，连空 250 球后从第 251 球起加 0.1 个百分点，基础上限 60%。游走、世界首领和闪光捕获不套用。':
    custom?'仅用于固定概率试算，不含保底和限时增益。':kind==='world'?'仅计算阿尔宙斯破盾后的投球。':'每胜可投 1 球，单球固定 1%。连空不提高下一球概率，捕获果不生效。';
  if(plan&&!custom)$('bossHint').textContent+=' 从现在起平均还需约 '+Number(plan.mean.toFixed(1))+' 球。';
  const bad=!plan||!custom&&+val('ratePct')<=0&&!normal;
  if(!custom)$('ratePct').value=normal&&plan?(plan.next*100).toFixed(4):'1';
  if(bad){put('bossOutput',empty('请填不超过 100% 的正捕获率、正整数投球数及有效的连空次数和速度。'));put('huntTimeline','');return}
  put('bossOutput','<div class="stats">'+meter('再投 '+nfmt(+val('wins'))+' 球',huntPercent(plan.probability),'至少抓到一次')+
    plan.targets.map(([p,n,hours])=>meter('累计达到 '+p+'%',nfmt(n)+' 球',hours==null?'测速后显示时长':'约 '+huntTime(hours))).join('')+'</div>');
  if(!limit||!per||limit.closed){
    put('huntTimeline',empty(!limit?'计划时间请填大于 0 且不超过 168 小时的数字。':limit.closed?'此刻该时段未开放，不能按现在起挂。':'可切换到手填球数或胜率与耗时，直接估算。'));
    return;
  }
  const num=t=>Math.floor(per*t+1e-9),pct=t=>plan.chance(num(t));
  const times=[...new Set([.5,1,2,4,6,8,limit.hours].filter(t=>t<=limit.hours))].sort((a,b)=>a-b);
  const short=+val('huntHours')>limit.hours+1e-9;
  put('huntTimeline','<div class="huntCall"><strong>'+huntTime(limit.hours)+' · 约 '+nfmt(num(limit.hours))+' 球 · '+huntPercent(pct(limit.hours))+
    '</strong><br>从现在算到 '+stamp(now+limit.hours*HUNT_HOUR)+'，至少捕获一次的估计概率。'+(short?'已按单次补算或开放上限缩短，请在截止前上线。':'')+
    '</div><div class="huntChart">'+times.map(t=>'<div class="huntBar"><div>'+huntTime(t)+'<small>约 '+nfmt(num(t))+' 球</small></div><i><span style="width:'+
    Math.min(100,pct(t)*100)+'%"></span></i><b>'+huntPercent(pct(t))+'</b></div>').join('')+'</div>');
}
function setupHunt(){
  huntSelect('shiny',0);
  const change=(kind,id)=>{huntPicked=true;huntSelect(kind,id);renderBoss()};
  $('bossType').onchange=()=>change(val('bossType'),0);
  $('huntTarget').onchange=()=>change(val('bossType'),+val('huntTarget'));
  $('huntLog').onclick=e=>{const b=e.target.closest('button[data-hunt]');if(!b)return;change(b.dataset.hunt,+b.dataset.mon);$('boss').scrollIntoView?.({block:'start'})};
  $('huntHistory').onchange=huntLog;
  $('perhour').oninput=()=>{if(val('huntMethod')==='auto')$('huntMethod').value='manual';renderBoss()};
  $('huntMethod').onchange=renderBoss;
  for(const id of ['ratePct','wins','huntMiss','huntHours','huntWin','huntSec'])$(id).oninput=renderBoss;
  if(typeof setupReplay==='function')setupReplay();
}
