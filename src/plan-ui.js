let pcQueue=[],pcLimit=24,pcDraft=null;
const planCard=(label,value,sub='')=>'<div class="pcCard"><small>'+esc(label)+'</small><b>'+esc(value)+'</b><small>'+esc(sub)+'</small></div>';
const planNum=n=>n==null?'—':n;
const pcRegion=k=>DAILY_REGIONS[k]||'未知';
const showRuns=r=>r.open===false?'未解锁':r.left==null?'未读全':'剩 '+r.left+' / '+r.limit+' 次';
const gemLabel=k=>{const [type,g]=k.split(':');return GRADES[g]+TYPES[type]};
function renderQuick(){
  const s=dx&&snap;
  $('quickPlan').hidden=!s;
  if(!s)return;
  const m=s.mines,d=s.daily,available=rankCandidates(s).filter(x=>x.shiny&&x.ready);
  const ready=available[0],pending=s.elite?.leagues.reduce((a,x)=>a+x.pending.length,0);
  const stale=d&&d.resetAt<=Date.now();
  const direct=(dest,title,info)=>'<button data-jump="'+dest+'"><small>'+esc(title)+'</small><b>'+esc(info)+' <span>→</span></b></button>';
  put('quickPlan',direct('today',d?'每日机会 · 联盟待选 '+planNum(pending)+' 颗':'今日与精英',
    !d?'用 2.1 版补全进度':stale?'已跨日，请重新提取':'方块'+showRuns(d.bloc)+' · 工厂'+showRuns(d.candy))+
    direct('budget','升阶预算 · '+(s.gems?'单只试算':'库存未知'),ready?'★'+cn(ready.id)+' 可升 '+PC_RANK[ready.goal]+(ready.stone&&ready.goal===5?' · 同色石':''):'查看目标与缺口')+
    direct('mines','地下通道 · '+mineTrips(m),collectTime(m,Date.now())||(tripWaves(m).length?'分批派出 '+tripWaves(m).join('＋'):'查看坑位和借宠')));
}
function renderToday(){
  const d=snap?.daily,now=Date.now(),stale=d&&d.resetAt<=now;
  const update=empty('请用 2.1 版本的书签或扩展重新提取。旧摘要里没有这项记录。');
  $('todayReset').textContent=d?stamp(d.resetAt)+' 刷新 · 北京时间':'';
  $('todayReset').classList.toggle('star',!!stale);
  if(!d){
    put('todayRuns',update);
    for(const id of ['todayRaids','todayDex','todayStock'])put(id,'');
    put('todayStock',update);
  }else{
    const b=d.bloc;
    put('todayRuns',(stale?'<p class="star">已过刷新时间，下方显示读取时的记录，请重新提取。</p>':'')+
      '<div class="planGrid">'+planCard('宝可方块'+(d.weekend?' · 多彩周末':''),showRuns(b),
        [b.boss&&cn(b.boss),b.taste==='all'?'全色':DAILY_TASTES[b.taste]].filter(Boolean).join(' · ')||'按巴黎游戏日统计')+
      planCard('糖果工厂',showRuns(d.candy),d.candy.active?'有队伍进行中':'按当天开局次数统计')+
      planCard('异色团战','已捕获 '+d.raids.filter(x=>x.done).length+' 个地区','仅显示本日已有的战斗记录')+'</div>'+
      '<p>方块库存　'+Object.entries(DAILY_TASTES).map(([k,v])=>v+' '+planNum(d.blocks[k])).join('　')+'</p>');
    const goal=(label,count,max,finished,missing,tip,finishTip)=>'<div class="pcGoal"><div class="line"><b>'+label+'</b><strong>'+
      (finished?'已登记':planNum(count)+' / '+max)+'</strong></div><progress max="'+max+'" value="'+(finished?max:(count||0))+
      '"></progress><small>'+esc(finished?'已完成，可换目标。':missing|| (count===max?finishTip:tip))+'</small></div>';
    put('todayDex','<div class="pcGoals">'+goal('花岩怪 · 灵魂',d.souls,108,d.spiritDone,
      d.ghostMissing.length?'先登记 '+d.ghostMissing.map(cn).join('、'):'',
      '神奥 02 刷幽灵野战'+(d.souls!=null?'，平均还要约 '+(108-d.souls)*5+' 场符合条件的胜利。':'。'),'夜间去神奥 04 的灵魂之塔。')+
      goal('基格尔德 · 细胞',d.cells,100,d.zygardeDone,d.cellMissing.length?'需持有 '+d.cellMissing.map(cn).join('、'):'',
      '卡洛斯 01 普通野战'+(d.cells!=null?'，平均还要约 '+(100-d.cells)*20+' 场符合条件的胜利。':'。'),'前往终结洞窟。')+'</div>');
    put('todayRaids',d.raids.map(r=>'<div class="pcRow"><b>'+pcRegion(r.region)+' · '+(r.boss?esc(cn(r.boss)):'异色团战')+
      '</b><span>'+(r.done?'已捕获':'挑战 '+planNum(r.tries)+' 次 · 连空 '+planNum(r.misses)+(r.misses===149?' · 下次有效捕获判定保底':''))+'</span></div>').join(''));
    const shop=d.shop;
    put('todayStock','<p>碎片 '+nfmt(snap.shards)+'　'+(d.geodes?d.geodes.map((n,i)=>GRADES[i]+'晶洞 '+planNum(n)).join('　'):'未读取晶洞')+'</p>'+
      (!shop?'<p class="muted">没读到当前档商品。可打开碎片商店，等游戏保存后再提取。</p>':
      '<p class="'+(shop.ends<=now?'star':'muted')+'">'+stamp(shop.ends)+' 换货'+(shop.ends<=now?' · 已过期，以下为旧记录':' · 每颗所需碎片')+'</p>'+
      '<div class="shopPills">'+shop.ids.map(k=>'<span class="pill">'+gemLabel(k)+' · '+PC_COST[+k.split(':')[1]]+'</span>').join('')+'</div>'));
  }
  renderElite();
}
function renderElite(){
  const e=snap?.elite,t=val('gemType');
  if(!e){
    put('eliteSources',empty('用 2.1 版重新提取后，可核对待选宝石、联盟首通和首领奖励。'));
    put('leagueCards','');put('bossCards','');return;
  }
  const {pending,leagues,bosses}=eliteSources(e,t);
  const group=rows=>Object.entries(DAILY_REGIONS).map(([reg,name])=>{
    const matches=rows.filter(x=>x.region===reg);
    return matches.length?name+' '+matches.map(x=>PC_RANK[x.tier]).join('、'):'';
  }).filter(Boolean).join(' / ');
  const next=bosses.filter(x=>x.next),later=bosses.filter(x=>!x.next);
  const bossList=rows=>rows.map(x=>cn(x.id)+' '+PC_RANK[x.tier]+(eliteWindow(x.id)?'（'+eliteWindow(x.id)+'）':'')).join('、');
  const owned=gemStock(snap);
  put('eliteSources','<div class="planGrid">'+planCard('传说'+TYPES[t]+' · 当前库存',owned?(owned[t+':3']||0)+' 颗':'未知','只计已入包宝石')+
    planCard('已首通 · 可以选取',pending.length+' 颗',group(pending)||'暂无待选')+
    planCard('联盟 · 还要打首通',leagues.length+' 档',group(leagues)||'当前没有符合的档位')+'</div>'+
    '<p><b>首领下一档可得</b>　'+esc(bossList(next)||'未发现')+'</p>'+
    (later.length?'<p>后续档位　'+esc(bossList(later))+'</p>':'')+
    '<p class="muted">同一联盟档位只能选一颗。下一档按阶级顺序列出，仍需满足天气、时段及挑战条件。周二轮换单列在记录里。</p>');
  put('leagueCards',e.leagues.map(l=>'<div class="pcRow"><b>'+pcRegion(l.region)+'　'+l.tier+' / 5</b><span>'+
    [!l.open?'未确认开放':'',l.pending.length?'待选 '+l.pending.map(i=>PC_RANK[i]).join('、'):'',
      l.picked.length?'已选 '+l.picked.map(([i,k])=>PC_RANK[i]+' '+TYPES[k]).join('、'):'',
      '可选 '+eliteLeagueTypes(l.region).map(k=>TYPES[k]).join('、')].filter(Boolean).join('　')+'</span></div>').join('')||empty('暂无联盟记录'));
  put('bossCards',e.bosses.map(b=>'<div class="pcRow"><b>'+esc(cn(b.id))+' '+b.tier+'/5</b><span>'+
    (b.mega?'轮换 · ':!b.eligible?'只列记录 · ':'')+(eliteRewards(b).map(x=>PC_RANK[x.tier]+' '+
      (x.type?GRADES[x.grade]+TYPES[x.type]:({repeat:'已领',frame:'头像框',item:'道具'})[x.kind]||'—')).join('　')||'已通关')+'</span></div>').join('')||empty('暂无首领记录'));
}
function renderBudget(){
  const fuse=$('allowFuse').checked,s=snap;
  const ok=!!(s&&dx);
  if(!ok)pcQueue=[];
  const {result,stock}=rankBudget(s,pcQueue,fuse);
  renderSparkPrep(ok?s:null,stock);
  $('clearPlan').disabled=!result.length;
  const step=(action,i,title,disabled=false)=>'<button data-act="'+action+'" data-idx="'+i+'" '+(disabled?'disabled':'')+'>'+title+'</button>';
  const gradeHint=p=>GRADES[p.grade]+' · '+p.types.map(t=>TYPES[t]).join(' / ');
  const shop=s?.daily?.shop;
  const claims=rankClaims(s?.elite,result);
  const items=result.map((p,i)=>{
    const advice=claims[i].map(c=>pcRegion(c.region)+PC_RANK[c.tier]+' 选'+TYPES[c.type]).join('、');
    const after=p.missing==null?null:p.missing-claims[i].length;
    const counts=p.parts.map(x=>TYPES[x.type]+' ×'+x.n).join(' ＋ ');
    const shopType=shop&&shop.ends>Date.now()&&p.types.find(t=>shop.ids.includes(stockKey(t,p.grade)));
    const offers=shopType&&after>0?'本档商店有'+TYPES[shopType]+'，按单价折算需 '+nfmt(after*PC_COST[p.grade])+' 碎片':'';
    return '<div class="pcReserve"><div class="line"><b>'+(i+1)+'　'+esc(tagMon(s.mons[p.index]))+' → '+PC_RANK[p.goal]+'</b>'+
      '<div class="options">'+step('up',i,'上移',i===0)+step('remove',i,'移除')+'</div></div>'+
      '<p>'+gradeHint(p)+'　共需 '+p.need+' 颗 · '+(counts?'已预留 '+counts:'没有预留')+'　<strong class="'+(p.missing?'star':'')+'">'+
      (p.missing==null?'库存未读':p.missing?'还差 '+p.missing+' 颗':'材料够用')+'</strong></p>'+
      (advice?'<p>建议领取　'+advice+' · 领取后'+(after?'还差 '+after+' 颗':'够用')+'</p>':'')+
      (offers?'<p>'+offers+'</p>':'')+
      (p.conversions.length?'<p>合成　'+p.conversions.map(c=>TYPES[c.type]+' · '+GRADES[c.from]+' ×'+c.n*3+' → '+GRADES[c.from+1]+' ×'+c.n).join('　')+'</p>':'')+
      (p.grade===3&&p.missing>0?p.types.map(t=>'<button class="link" data-type="'+t+'">查传说'+TYPES[t]+'来源 →</button>').join('　'):'')+
      sparkAlt(p,s)+'<small>'+esc(rankConditions(p))+' · 需升阶 '+(p.goal-p.rank)+' 次</small></div>';
  });
  put('planned',items.join('')||empty(ok?'在下方选一只精灵，试算下一阶或直升Ⅴ阶。计划只在这个页面保留。':'请先读取摘要。'));
  const used=new Set(pcQueue.map(x=>x.index)),query=val('rankSearch'),pick=val('rankFilter');
  const rows=rankCandidates(ok?{...s,gems:stock}:null,fuse).filter(p=>!used.has(p.index)&&
    (cn(p.id).includes(query)||String(p.id).includes(query)||String(DB.mon[p.id][1])===query)&&(!$('rankShiny').checked||p.shiny)&&
    (!pick||({ready:p.ready,stone:p.stone,ranked:p.rank>0,legend:p.grade>=3})[pick]));
  $('rankCount').textContent=rows.length+' 只';$('rankMore').hidden=rows.length<=pcLimit;
  put('rankChoices',rows.slice(0,pcLimit).map(p=>'<div class="pcCandidate"><div class="line"><b>'+esc(tagMon(s.mons[p.index]))+'</b>'+
    '<span class="pill '+(p.missing?'amber':'')+'">'+(p.missing==null?'库存未知':p.missing?'差 '+p.missing+' 颗':'材料够用')+'</span></div>'+
    '<p>'+gradeHint(p)+' · 下一阶需 '+p.need+' 颗</p>'+sparkAlt(p,s)+'<small>'+esc(rankConditions(p))+'</small>'+
    '<div class="options">'+step('next',p.index,'加入 '+PC_RANK[p.goal]+' 阶')+(p.goal<5?step('max',p.index,'算到Ⅴ阶'):'')+'</div></div>').join('')||empty('暂时没有匹配的精灵。'));
}
function rankConditions(p){
  return [p.evolves?'先考虑进化，升阶后无法普通进化':'',p.blocked?p.blocked+'占用':'',p.level!==100?'先练到 100 级':'',
    p.stone?'Ⅴ阶可解锁同色 Mega 石':'',p.ready?'下一阶材料与等级满足':''].filter(Boolean).join(' · ')||'已满级';
}
function refreshPlan(before,after){
  pitExcluded.clear();pcDraft=null;pitManual={};
  $('pitPreview').checked=!!after?.mines?.slots?.length&&after.mines.slots.every(x=>x.status!=='idle');
  // No stable identifiers are exported. Never silently reassign a plan to another individual.
  if(!before||before.history||before.mons.length!==after.mons.length||pcQueue.some(({index})=>
    before.mons[index].join('/')!==after.mons[index]?.join('/')))pcQueue=[];
  pcLimit=24;
}
function refreshCollection(){
  const m=snap?.mines;
  $('collectAt').textContent=collectTime(m,Date.now());
  if(m&&pastReset(m)){$('draftLines').textContent='今日次数已刷新，请重新读取。';$('copyTeams').disabled=true}
}
const pitExcluded=new Map();
let pitManual={};
function renderPitRecords(m){
  const records=Object.entries(m.records||{}).sort((a,b)=>b[1].best-a[1].best);
  put('pitRecords',records.length?'<details class="pcMore"><summary>各坑历史最佳 · '+records.length+' 种</summary>'+
    records.map(([t,r])=>'<div class="pitLog"><strong>'+mineName(t)+' · '+r.best+' 层</strong><small>'+r.from+' 层起 · 共 '+r.runs+' 趟</small>'+
    '<span>'+r.team.map(([id,h,f])=>(f?'借 ':'')+(h?'★':'')+esc(cn(id))).join(' / ')+'</span></div>').join('')+'</details>':'');
}
function renderPitCard(p,i){
  const pct=n=>Math.round(n*100)+'%',record=snap.mines.records?.[p.theme];
  const line=p.team.slice().sort((a,b)=>!!a.loan-!!b.loan).map(x=>
    '<div class="pitMember"><span class="'+(x.loan?'pcLoan':'')+'">'+esc(x.label)+
    (x.loan?.bonus?' · +'+x.loan.bonus+'%':'')+'</span><button class="link" data-exclude="'+x.key+'" title="排除这只，重新为所有坑配队">换</button></div>').join('');
  return '<div class="pcCard"><small>第 '+(i+1)+' 队 · '+p.index+' 号坑'+(p.manual?' · 手选':'')+'</small>'+
    '<div class="line"><b>'+mineName(p.theme)+'</b><span class="pill">'+p.start+' 层起</span></div>'+
    '<small>'+MINE_TYPES[p.theme].map(k=>TYPES[k]).join(' · ')+(record?'　最高 '+record.best+' 层':'')+'</small>'+
    '<div class="pitCrew">'+line+'</div><div class="pitScore"><strong>平均 '+p.depth+' 层</strong>　约 '+p.minutes+' 分钟<br>'+
    '约 '+Math.round(p.shards)+' 碎片 · '+Math.round(p.shards*60/p.minutes)+' / 小时</div>'+
    (p.geodes?'<small>晶洞 '+p.geodes.reduce((a,b)=>a+b,0).toFixed(1)+' 个 · 传说 '+p.geodes[3].toFixed(2)+' · 至尊 '+p.geodes[4].toFixed(2)+'</small>':'')+
    '<small>过 200 / 250 / 300 层</small><small>'+[p.p200,p.p250,p.p300].map(pct).join('　/　')+'</small></div>';
}
function renderDraft(){
  const m=snap?.mines;
  $('batchSection').hidden=!m;
  refreshCollection();if(!m){pcDraft=null;return}
  const preview=$('pitPreview').checked, waves=tripWaves(m,preview),start=+$('pitStart').value,starts=pitStarts(snap);
  $('waveLabel').textContent=waves.length?'剩余批次 '+waves.join('＋'):'';
  $('pitStart').innerHTML='<option value="0">自动推荐</option>'+starts.map(n=>'<option value="'+n+'">'+n+' 层</option>').join('');
  $('pitStart').value=String(starts.includes(start)?start:0);
  $('pitPreview').disabled=m.slots.every(x=>x.status==='idle');
  if($('pitPreview').disabled)$('pitPreview').checked=false;
  const gaps=m.slots.filter(x=>x.status==='idle'?!x.theme:preview&&!x.next&&['active','ready'].includes(x.status));
  $('pitUnknown').hidden=!gaps.length||pastReset(m)||!m.remaining;
  put('pitUnknown','<small>旧摘要缺坑型，可手动补选</small>'+gaps.map(slot=>
    '<label>'+slot.index+' 号坑<select data-gap="'+slot.index+'"><option value="">跳过</option>'+
    Object.entries(MINE_NAMES).map(([k,t])=>'<option value="'+k+'"'+(pitManual[slot.index]===k?' selected':'')+'>'+t+'</option>').join('')+
    '</select></label>').join(''));
  $('planLock').hidden=!pcQueue.length;$('lockCount').textContent=pcQueue.length;
  const protect=$('holdPlan').checked?pcQueue.map(p=>p.index):[],borrow=$('useLoans').checked;
  const plan=pcDraft=proposeMines(snap,{protect,hold:$('holdParty').checked,borrow,reserve:$('reserveMine').checked,
    preview:$('pitPreview').checked,goal:$('pitGoal').value,start:+$('pitStart').value,manual:pitManual,exclude:pitExcluded.keys()});
  setTasteDraft(snap,plan);
  $('copyTeams').disabled=!plan.picks.length;
  put('pitBans',pitExcluded.size?'<div class="pitBanRow">临时排除　'+Array.from(pitExcluded,([k,label])=>
    '<button data-restore="'+k+'">'+esc(label)+' ×</button>').join('')+'<button class="link" id="clearPitBans">全部恢复</button></div>':'');
  renderPitRecords(m);
  const stale=pastReset(m);
  const skipped=plan.skipped?.length?' · 本轮跳过 '+plan.skipped.map(b=>b.index+' 号'+mineName(b.theme)).join('、'):'';
  const info=plan.picks.length?'<div class="pitTotal"><div><strong>'+(plan.preview?'收回后预排':'建议派 '+plan.picks.length+' 队')+
    ' · 约 '+Math.round(plan.shards)+' 碎片</strong><br>从派出到齐收约 '+plan.minutes+' 分钟 · '+Math.round(60*plan.shards/plan.minutes)+' 碎片 / 小时'+skipped+
    (plan.geodes?'<br>预计 '+Math.round(plan.rareCandy)+' 颗神奇糖果 · 传说晶洞 '+plan.geodes[3].toFixed(2)+' 个 · 至尊晶洞 '+plan.geodes[4].toFixed(2)+' 个':'')+
    '</div><button id="pitTaste">看这批的口味</button></div>':'';
  put('draftLines',(plan.reason?'<p class="pitNotice">'+esc(plan.reason)+'</p>':'')+
    (plan.reserved.length?'<p class="muted">预留给普通坑　'+esc(plan.reserved.map(x=>x.label).join('、'))+'</p>':'')+
    (!stale&&m.remaining&&borrow?(!m.friends?'<p class="star">未读到好友借宠，当前只排自有精灵。展开「好友借出的」并清空筛选，再提取一次即可加入。</p>':
      m.partial?'<p class="star">借宠名单可能不全，仅纳入本次可见的精灵。</p>':
      m.friends.some(f=>f.left==null)?'<p class="muted">旧摘要未记录每位好友的剩余额度，已扣除可见借用。请用 2.1 版重读后确认。</p>':''):'')+
    info+(plan.picks.length?'<div class="draftGrid">'+plan.picks.map(renderPitCard).join('')+'</div>'+
    '<p class="muted">按预计耗时从长到短排列。每支入选队伍抽样 '+plan.picks[0].runs+' 次，层数、过关率和碎片为估算。换掉一只会重排整轮。</p>':''));
}
function setupPlan(){
  for(const [t,name] of Object.entries(TYPES))$('gemType').add(new Option(name,t));
  $('gemType').value='water';$('gemType').onchange=renderElite;
  $('allowFuse').onchange=renderBudget;
  $('sparkGroup').onchange=renderBudget;
  for(const id of ['rankFilter','rankShiny','rankSearch'])$(id).oninput=()=>{pcLimit=24;renderBudget()};
  $('rankMore').onclick=()=>{pcLimit+=24;renderBudget()};
  $('clearPlan').onclick=()=>{pcQueue=[];renderBudget()};
  for(const id of ['holdParty','holdPlan','useLoans','reserveMine','pitPreview','pitGoal','pitStart'])$(id).onchange=renderDraft;
  $('pitUnknown').onchange=e=>{
    const k=e.target.dataset.gap;if(!k)return;
    pitManual[k]=e.target.value;renderDraft();
  };
  $('batchSection').addEventListener('click',e=>{
    const b=e.target.closest?.('button');if(!b)return;
    if(b.id==='pitTaste'){
      $('tasteQuery').value='';$('tasteFilter').value='mines';$('tasteShiny').checked=false;$('tasteSingle').checked=false;
      show('taste');$('taste').scrollIntoView?.({block:'start'});return;
    }
    if(b.id==='clearPitBans')pitExcluded.clear();
    else if(b.dataset.restore)pitExcluded.delete(b.dataset.restore);
    else if(b.dataset.exclude){
      const x=pcDraft?.picks.flatMap(p=>p.team).find(m=>m.key===b.dataset.exclude);
      if(!x)return;
      pitExcluded.set(x.key,x.label);
    }else return;
    renderDraft();
  });
  $('copyTeams').onclick=async()=>{
    if(!pcDraft||!snap?.mines||pastReset(snap.mines))return;
    try{await navigator.clipboard.writeText(mineDraftLines(snap,pcDraft).join('\n'));note('已复制本轮候选队。')}
    catch{note('剪贴板访问受限，可直接选中候选队文字复制。')}
  };
  document.addEventListener('click',e=>{
    const b=e.target.closest?.('button');if(!b)return;
    if(b.dataset.jump)show(b.dataset.jump);
    if(b.dataset.shine)openSparkPath(Number(b.dataset.shine));
    if(b.dataset.type){$('gemType').value=b.dataset.type;show('today');$('gemType').scrollIntoView?.({block:'center'})}
    const i=Number(b.dataset.idx),action=b.dataset.act;
    if(!action)return;
    if(action==='up'&&i>0)[pcQueue[i-1],pcQueue[i]]=[pcQueue[i],pcQueue[i-1]];
    if(action==='remove')pcQueue.splice(i,1);
    if(action==='next'||action==='max')pcQueue.push({index:i,goal:action==='max'?5:snap.mons[i][2]+1});
    renderBudget();
  });
}
