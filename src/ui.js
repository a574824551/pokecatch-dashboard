const $=id=>document.getElementById(id), val=id=>$(id).value.trim();
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const put=(id,s)=>$(id).innerHTML=s, empty=s=>'<div class="empty">'+esc(s)+'</div>';
const ext=location.protocol==='chrome-extension:';
let firstRead=null,snap=null,prev=null,table=[],dx=null,events=[],page='home',reading=false,backup=null;
function note(s=''){$('note').textContent=s;$('note').hidden=!s}
function show(p){
  page=p;
  for(const a of document.querySelectorAll('article'))a.hidden=a.id!==p;
  for(const b of document.querySelectorAll('nav button'))b.classList.toggle('active',b.dataset.page===p);
  ({duel:renderDuel,scores:renderExScores,exchange:renderExchange,casino:renderSlots,pusher:renderPusher,home:home,today:renderToday,budget:renderBudget,taste:renderTaste,nursery:renderNursery,mines:renderMines,meg:renderStones,boss:()=>{renderBoss();huntLog()},clock:calendar,box:box,dex:missing})[p]();
}
const meter=(title,value,desc)=>'<div class="stat"><span>'+title+'</span><b>'+value+'</b><small>'+desc+'</small></div>';
function render(){
  table=stones(snap);dx=snap?getDex(snap):null;
  const ok=!!snap;
  $('save').disabled=$('copy').disabled=!ok;
  $('intro').hidden=ext||!!(ok&&snap.daily&&snap.elite&&snap.training&&snap.eggPlan&&snap.hunts&&snap.extractVersion===21&&snap.nursery&&snap.pusher);
  $('toolbar').hidden=!ext;
  $('compat').hidden=!ok||!!([20,21].includes(snap.extractVersion)&&snap.nursery);
  $('compat').textContent='新版培育屋已暂停旧摘要的逐蛋预测。'+(ext?'重新加载 2.1 扩展后，在游戏页点击扩展。':'请重新拖入绿色 2.1 书签，在游戏页点一次，再导入新文件。')+'图鉴和库存仍可查看。';
  $('diff').textContent=changes(firstRead,snap);$('diff').hidden=!$('diff').textContent;
  $('source').textContent=!snap?'等待游戏摘要 · 可先查看挂图表':'读取时间 '+stamp(snap.at)+' · '+route(snap.chapter)+(snap.special?' · 特殊场景':'');
  const g=snap?.gems?Object.values(snap.gems).reduce((a,b)=>a+b,0):null;
  const count=key=>snap?.mega?table.filter(x=>x[key]).length:'—';
  put('stats',meter('已登记物种 · 合并同编号',(dx?721-dx.miss.length:'—')+' / 721','持有 '+(dx?dx.owned.size:'—')+' 种')
    +meter('Mega 石 · 普通',count('A')+' / 42','异色 '+count('B')+' / 42')
    +meter('宝石',nfmt(g),'碎片 '+nfmt(snap?.shards)+' · 地下 '+nfmt(snap?.underBest)+' 层')
    +meter('金币',nfmt(snap?.money),'对战塔最佳 '+nfmt(snap?.tower)+' 层'));
  updateEvents();show(page);
}
function renderFlash(){
  const f=forecast(snap,prev,+val('speed'),val('full'));
  if(!f){
    const why=!snap?'导入新摘要后，显示自然遇闪和星桃果覆盖时的两组预测。':snap.special?'当前为特殊场景，回到普通路线后再读取。':'缺少野生计数、可识别的路线或计算所需字段。';
    put('flash',empty(why)+'<p>野外遇闪按有效遭遇次数推算。团战、传说战和孵蛋另计。</p>');return;
  }
  const cell=(title,n,den)=>{
    const t=f.eta(n);
    return '<div><small>'+title+' · 1/'+den+'</small><b>'+(n?'还差 '+nfmt(n)+' 次':'暂无结果')+'</b><span>'+(t?'约 '+stamp(t)+(t<Date.now()?' · 已过估时':''):n?'待校准速度':'扫描上限 3 万次')+'</span></div>';
  };
  const den=f.full?1024:2048;
  const berry=f.until?'星桃果至 '+stamp(f.until)+(f.eta(f.bt)&&f.eta(f.bt)>f.until?'，覆盖不到该次':''):'星桃果库存 '+nfmt(snap.fruit);
  put('flash','<small>'+f.region+' · 按'+(f.full?'已集齐':'未集齐')+'计算 · 野生计数 '+nfmt(snap.wild)+'</small><div class="compare">'+cell('自然遇闪',f.nt,den)+cell('星桃果覆盖时',f.bt,den/2)+'</div><p>'+berry+'。'+(f.bt===f.nt&&f.nt?'两档首次命中相同。'+(f.extra?'仅星桃果能命中的下一次在第 '+nfmt(f.extra)+' 只。':''):f.bt?'右侧假定遭遇当时果子仍有效。':'')+'</p><p class="muted">'+f.how+(f.speed?' · '+f.speed.toFixed(2)+' 只/分钟':'')+' · 后续自然命中距离 '+(f.natural.slice(1,4).join('、')||'—')+'</p>');
}
function monHTML(row){
  const [id,lv,r,sh,pos]=row;
  const ix=snap?.mons.indexOf(row),detail=snap?.training?.[ix];
  const place=pos>0?'队伍 '+pos:({'0':'盒子','-1':'培育屋','-2':'地下','-3':'寄存'})[pos];
  return '<div class="mon"><b class="'+(sh?'star':'')+'">'+(sh?'★ ':'')+esc(cn(id))+'</b><small>Lv.'+(lv??'?')+' · '+r+' 阶 · '+place+'</small>'+(detail||pos>0&&snap?.training?'<small class="pcTaste">'+esc(trainingText(snap,ix))+'</small>':'')+'</div>';
}
function eggFamily(){
  if(!snap||!dx)return empty('请用 2.1 版书签或扩展提取游戏摘要。');
  const family=snap.parents.filter((_,i)=>!snap.nursery?.supports.some(h=>h.slot===i)).map(([id,sh])=>(sh?'★':'')+esc(cn(id))).join('、');
  const current=snap.eggs.map(([id,sh,known])=>esc(cn(id))+
    '（'+(sh==null?'颜色未知':(known?'已记录':'预计')+(sh?'★ 异色':'普通'))+'）');
  return '<p>'+(snap.nursery?'寄放':'旧版成员')+'　'+(family||'空')+'</p>'+
    (page==='nursery'&&snap.nursery?'':'<p>孵化中　'+(current.join('、')||'暂无')+'</p>');
}
function noEggPlan(){
  if(!snap||!dx)return '';
  if(snap.eggPlan)return empty(eggReasons[snap.eggPlan.reason]);
  const old='旧摘要未区分辅助或缺少有效的培育屋数据，暂停投喂预测。';
  return '<p>'+old+'</p><p class="muted">缺少逐蛋记录，请用 2.1 版'+(ext?'扩展重新读取。':'绿色书签重新提取。旧书签不会自动升级。')+'</p>';
}
function spikyCard(short=false){
  const info=spikyAdvice(snap);
  if(!info)return '';
  const {title,status,current,action,note}=info;
  const lead=status||title;
  if(short)return '<p class="spikyBrief"><b>刺刺耳皮丘 · '+esc(lead)+'</b><br>'+esc(current)+'</p>';
  const p=snap.eggPlan,windows=p?.spiky?.windows??[];
  const who=i=>i==null?'待放入亲本':'第 '+guestNumber(snap,i)+' 个寄放位 · '+cn(snap.parents[i][0]);
  const tiles=windows.map(([n,i])=>'<div><b>'+eggLabel(n)+'</b><small>累计 #'+(p.laid+p.waiting+n)+'</small><span>'+
    esc(who(i))+'</span><small>'+(pikaParent(snap.parents[i]?.[0])?'保持阵容':'需换亲本')+'</small></div>').join('');
  const help='按新产的亲本蛋计数，已在孵化器里的蛋不计。'+(p?.waiting?'已跳过 '+p.waiting+' 颗排队赠蛋。':'')+
    '形态在产蛋时确定，靛莓果只影响闪光。新增赠蛋、换亲本或调整顺序后请重新读取。';
  return '<div class="spikyPanel"><div class="line"><h2>刺刺耳皮丘</h2><span class="pill amber">皮卡丘或雷丘产蛋 · 1%</span></div>'+
    '<strong>'+esc(lead)+'</strong>'+(status?'<p>'+esc(title)+'</p>':'')+'<p>'+esc(current)+'</p>'+
    (tiles?'<div class="spikyList">'+tiles+'</div>':'')+
    (action?'<p>'+esc(action)+'</p>':'')+(note?'<p>'+esc(note)+'</p>':'')+
    '<p class="muted">'+esc(help)+'</p></div>';
}
function eggSummary(){
  const a=eggAdvice(snap);
  if(!a)return eggFamily()+spikyCard(true)+noEggPlan();
  const next=snap.eggNext;
  if(a.auto)return eggFamily()+'<p class="eggTip">'+esc(a.action)+'</p>';
  return eggFamily()+spikyCard(true)+'<p>按已喂果效，'+(next?'预计'+eggLabel(next[0])+'新蛋出闪。':'暂未命中。')+'</p>'+
    '<p class="eggTip"><b>'+(a.feed.length?'前 75 颗建议补喂 '+a.total+' 颗</b><br>'+esc(a.action):esc(a.action)+'</b>')+
    (a.shortage?' 库存还差 '+a.shortage+' 颗。':'')+'</p>';
}
function renderNursery(){
  renderEggPicks();
  put('eggFamily',eggFamily());
  put('parkView',parkView()+eggCheckView(firstRead,snap));
  put('dittoGuide',dittoGuide());
  const spiky=spikyCard();
  $('spiky').hidden=!spiky;put('spiky',spiky);
  const limit=Number(val('eggRange')),a=eggAdvice(snap,limit),filter=val('eggFilter');
  $('eggDetail').hidden=!a;
  if(!a){put('eggForecast',noEggPlan());put('eggRows','');put('eggAction','');return}
  const p=snap.eggPlan,mult=snap.nursery?.shinyMult||1;
  const cell=(title,pair)=>'<div><small>'+title+'</small><b>'+(pair?eggLabel(pair[0]):'未命中')+'</b><span>'+
    (pair?esc(cn(pair[1])):'扫描上限 6,000 颗')+'</span></div>';
  put('eggForecast','<div class="compare eggCompare">'+cell('自然出闪 · 不计果效',p.natural)+
    cell(a.auto?'仅计已排队果效':'维持当前果效 · 不再喂',snap.eggNext)+cell('最早可闪 · 按需喂果',p.boosted)+'</div>'+
    '<div class="eggInventory"><span>靛莓果库存 <b>'+nfmt(p.stock)+'</b></span><span>已喂剩余 <b>'+p.queued+'</b> / 4</span>'+
    '<span>排队赠蛋 <b>'+p.waiting+'</b></span><span>已产蛋计数 <b>'+nfmt(p.laid)+'</b></span></div>'+
    (p.waiting?'<p class="star">前面还有 '+p.waiting+' 颗赠送蛋，已计入预测偏移，不消耗靛莓果。</p>':'')+
    '<p class="muted">按当前辅助，闪光亲本 '+denLabel(mult/16)+'，靛莓覆盖 '+denLabel(mult/8)+'。普通亲本 '+denLabel(mult/512)+'，靛莓覆盖 '+denLabel(mult/256)+'。最早可闪按果子充足估算，双蛋各占一个序号。</p>');
  const chances=new Set((p.spiky?.windows||[]).map(([n])=>n));
  const isSpiky=r=>chances.has(r.no)||p.rows[r.no-1][1]===17201;
  const shown=a.rows.filter(r=>filter==='all'||(filter==='feed'?r.need:filter==='spiky'?isSpiky(r):r.mode>0));
  $('eggCount').textContent='显示 '+shown.length+' / '+limit+' 颗';
  const numbers=a.feed.map(x=>x.no).join('、');
  const batches=a.nests.map(b=>'第 '+b.no+' 颗前 ×'+b.count).join('　·　');
  put('eggAction',a.auto?empty(a.action):'<div class="eggTip"><b>'+(numbers?'建议补喂 '+a.total+' 颗 · 第 '+numbers+' 颗':'前 '+limit+' 颗不用补喂')+'</b>'+
    (numbers?'<p>'+esc(a.action)+'</p><small>按窝投喂　'+esc(batches)+'</small>':'')+
    (a.shortage?'<p class="star">若要覆盖全部建议，库存还差 '+a.shortage+' 颗靛莓果。</p>':'')+'</div>');
  put('eggRows',shown.map(r=>{
    const cond=['喂了也不闪','喂果才闪','自然闪'][r.mode];
    const tag=isSpiky(r)?'<small class="spikySlot">'+(p.rows[r.no-1][1]===17201?'刺刺耳 · 保持阵容':'刺刺耳机会 · 需换亲本，闪光条件需重算')+'</small>':'';
    const t=r.task,tip=a.auto?'先核对谢米排队':r.covered?'已覆盖，别补喂':t?(r.twin?'同窝共 '+t.count+' 颗 · ':'')+(t.no===1?'产出前喂 '+t.count+' 颗':'先产 '+(t.no-1)+' 颗，再喂 '+t.count+' 颗'):'不用喂';
    return '<tr'+(r.need?' class="toFeed"':'')+'><td><b>'+eggLabel(r.no)+'</b><small>累计 #'+r.total+'</small></td>'+
      '<td>'+esc(r.parent)+' → '+esc(r.baby)+(r.twin?'<small class="spikySlot">双蛋 · '+(r.second?'第二颗':'第一颗')+'</small>':'')+tag+'</td><td><span class="pill '+(r.mode===1?'amber':r.mode===0?'neutral':'')+'">'+cond+'</span></td>'+
      '<td>'+tip+'</td></tr>';
  }).join('')||'<tr><td colspan="4" class="empty">'+(filter==='spiky'?'范围内没有已记录的机会，请看上方刺刺耳倒计时。':'所选范围内没有符合条件的蛋。')+'</td></tr>');
}
function home(){
  renderFlash();renderNext();renderQuick();
  mineOverview();huntHome();slotHome();
  put('team',snap&&team(snap).map(monHTML).join('')||empty('暂未读取到队伍'));
  put('eggs',eggSummary());
  put('regional',REG.map((r,i)=>{
    const v=dx?.rs[i],n=v?.num??null,t=END[i]-(END[i-1]||0);
    return '<div><b>'+r+'</b> '+nfmt(n)+' / '+t+'<br><progress value="'+(n||0)+'" max="'+t+'"></progress><br><small>异色 '+nfmt(v?.shiny??null)+'</small></div>';
  }).join(''));
}
function mineTrips(m){
  if(m?.remaining==null)return '次数未读取';
  return '剩余 '+m.remaining+(m.limit==null?'':' / '+m.limit)+' 趟';
}
function friendCounts(friends){
  if(!Array.isArray(friends))return '借宠名单未读取';
  if(!friends.length)return '暂无好友借宠';
  const people=new Set(friends.map(f=>f.no).filter(n=>n!=null));
  const ready=friends.filter(f=>f.state==='ready').length;
  const unknown=friends.filter(f=>f.state==='unknown').length;
  return [people.size&&people.size+' 位好友',unknown<friends.length&&ready+' / '+friends.length+' 只可借',
    unknown&&unknown+' 只状态未知'].filter(Boolean).join(' · ');
}
const pastReset=m=>m?.resetAt!=null&&m.resetAt<=Date.now();
function mineOverview(){
  const m=snap?.mines;
  $('mineStrip').hidden=!snap;
  const pits=m?.slots?.length?m.slots.map(x=>x.theme?mineName(x.theme):'未知坑位').join('、'):'坑位未读取';
  $('mineSummary').textContent=m?[
    pastReset(m)?'已过刷新时间，请重新读取':mineTrips(m),pits,friendCounts(m.friends)
  ].join(' · '):'这份摘要没有矿坑记录，请用新版书签或扩展重新提取。';
}
function mineMember([id,level,rank,shiny]){
  return '<div class="line"><b'+(shiny?' class="star"':'')+'>'+(shiny?'★ ':'')+esc(cn(id))+'</b><small>Lv.'+(level??'—')+' · '+(rank??'—')+' 阶</small></div>';
}
function renderMines(){
  const m=snap?.mines;
  const current=m?.slots||[],used=m?.used||[];
  $('tripsLeft').textContent=mineTrips(m);
  $('mineReset').textContent=m?.resetAt==null?'':stamp(m.resetAt)+(pastReset(m)?' 已过刷新时间，请重新读取':' 刷新 · 北京时间');
  $('mineReset').classList.toggle('star',pastReset(m));
  const status={idle:'空闲',active:'探险中',ready:'待领取'};
  put('mineSlots',current.map(slot=>{
    const timing=slot.status==='active'&&slot.end!=null?'预计 '+stamp(slot.end)+' 归来':'';
    const next=slot.next?'下次 · '+mineName(slot.next):'';
    const title=slot.theme?mineName(slot.theme):'未知矿坑';
    return '<div class="mineSlot"><div class="line"><strong>'+slot.index+' 号 · '+esc(title)+'</strong><span class="pill '+(slot.status==='ready'?'amber':slot.status==='active'?'neutral':'')+'">'+(status[slot.status]||'未知')+'</span></div>'+
      (slot.team?.length?'<div class="mineParty">'+slot.team.map(mineMember).join('')+'</div>':'')+
      (timing?'<small>'+timing+'</small>':'')+(next?'<small>'+esc(next)+'</small>':'')+'</div>';
  }).join('')||empty(m?'未读取到已开放的坑位，请核对游戏内地下通道。':'请用新版书签或扩展在游戏页重新提取，导入新摘要即可查看坑位和剩余次数。'));
  $('dispatched').hidden=!used.length;
  $('usedCount').textContent='已派出的精灵 · '+used.length+' 只';
  put('spentTeam',used.map(mineMember).join(''));
  renderFriends();renderDraft();
}
function renderFriends(){
  const friends=snap?.mines?.friends;
  $('friendFilters').hidden=!friends?.length;
  $('friendCount').textContent=friendCounts(friends);
  if(snap?.mines?.partial)$('friendCount').textContent+=' · 仅部分可见，清空筛选后重新提取';
  if(!friends?.length){
    put('friendCards',empty(snap?.mines?.partial?'未识别到完整名单，请清空选队页筛选或切到简体中文再提取。':Array.isArray(friends)?'这次读取时，好友没有出借精灵。':'游戏里打开地下通道 → 选队 → 好友借出的，清空筛选后保持名单展开，再提取一次。'));
    return;
  }
  const query=val('friendSearch'),filter=val('friendFilter'),shiny=$('friendShiny').checked;
  const labels={ready:'可借',busy:'使用中',used:'已借过',locked:'未解锁',unknown:'状态未知'};
  const rows=friends.filter(f=>{
    const matches=query.startsWith('#')?'#'+f.no===query:
      cn(f.id).includes(query)||String(f.id).includes(query)||String(DB.mon[f.id]?.[1]??'')===query;
    return matches&&(!filter||f.state===filter)&&(!shiny||f.shiny);
  }).sort((a,b)=>Number(b.state==='ready')-Number(a.state==='ready')||b.rank-a.rank||b.level-a.level||b.bonus-a.bonus||b.shiny-a.shiny||a.no-b.no);
  if(query||filter||shiny)$('friendCount').textContent+=' · 筛选出 '+rows.length+' 只';
  put('friendCards',rows.map(f=>
    '<div class="friendCard"><div class="line"><b'+(f.shiny?' class="star"':'')+'>'+(f.shiny?'★ ':'')+esc(cn(f.id))+'</b>'+
    '<span class="pill'+(f.state==='ready'?'':' neutral')+'">'+(labels[f.state]||'状态未知')+'</span></div>'+
    '<div class="line"><span>Lv.'+(f.level??'—')+' · '+(f.rank??'—')+' 阶</span><small>好友 #'+(f.no??'—')+'</small></div>'+
    '<small>战利品加成 '+(f.bonus==null?'未知':'+'+f.bonus+'%')+(f.left==null?'':' · 余 '+f.left+' 只')+'</small></div>'
  ).join('')||empty('没有符合条件的借宠，试试其他名称或状态。'));
}
function renderStones(){
  const list=table.filter(x=>(x.name+x.info).includes(val('query'))&&(!val('method')||x.type===val('method'))&&
    ({a:x.a==='缺',b:x.b==='缺',both:x.a==='缺'||x.b==='缺',done:x.A&&x.B,have:(x.a+x.b).includes('库存')}[val('color')]??true));
  $('mcount').textContent=list.length+' / 42';
  const style=(str,sh)=>['缺','—'].includes(str)?'<small>'+str+'</small>':'<span class="pill '+(sh?'amber':'')+'">'+str+'</span>';
  put('stones',list.map(x=>'<tr><td><b>'+esc(x.name)+'</b><br><small>'+kind[x.type]+'</small></td><td>'+style(x.a)+'</td><td>'+style(x.b,true)+'</td><td>'+esc(x.tip||'—').replace(' / ','<br>')+'</td><td>'+esc(x.info)+'</td></tr>').join('')||'<tr><td colspan="5">无匹配记录，检查筛选条件或导入摘要。</td></tr>');
}
function updateEvents(){
  const now=Date.now();
  events=schedule(now).map(e=>{
    const x=table.find(x=>x.k===e.key),done=x&&(x.k==='lucarionite'?x.B:x.A&&x.B);
    return {...e,now:now-e.time>=0&&now-e.time<3600000,done,need:!x||!snap?.mega?'—':done?'集齐':x.A?'缺异色':x.B?'缺普通':'缺两色'};
  });
}
function renderNext(){
  put('next',events.filter(e=>!e.done).slice(0,4).map(e=>'<div class="event '+(e.now?'now':'')+'"><strong>'+(e.now?'本小时':stamp(e.time))+'</strong><div><b>'+e.name+'</b> · '+e.route+'<small>'+e.type+' · '+e.condition.split(' · ')[0]+'</small></div><span class="pill">'+(e.need==='—'?e.type:e.need)+'</span></div>').join('')||empty('当前没有符合条件的预报。'));
}
function calendar(){
  const filtered=events.filter(e=>(!$('hideDone').checked||!e.done)&&(!val('eventType')||val('eventType')===e.type)&&(e.name+e.condition+e.route+stamp(e.time)).includes(val('eventQuery')));
  put('schedule',filtered.map(e=>'<tr class="'+(e.now?'now':'')+'"><td><b>'+stamp(e.time)+(e.now?' · 当前':'')+'</b></td><td>'+e.name+'</td><td>'+e.route+'</td><td>'+e.type+'</td><td>'+e.condition+'</td><td>'+e.need+'</td></tr>').join('')||'<tr><td colspan="6">没有符合筛选条件的时段</td></tr>');
}
function box(){
  put('gems','<p>野生遭遇 '+nfmt(snap?.wild)+' · 总战斗 '+nfmt(snap?.battles)+' · 至尊晶洞库存 '+nfmt(snap?.mega?.geodes)+'</p>'+
    (Object.entries(snap?.gems||{}).filter(x=>x[1]).sort().map(x=>'<span class="pill">'+gemText(x)+'</span>').join('')||empty('暂无可显示的宝石明细')));
  const rows=(snap?.mons||[]).filter((x,i)=>(cn(x[0])+x[0]).includes(val('mquery'))&&({taste:!!snap.training?.[i]?.down,ban:!!snap.training?.[i]?.off?.length,rank:x[2]>0,team:x[4]>0,mega:DB.mon[x[0]]?.[4]==='mega',lv:x[1]>=100,shiny:!!x[3]}[val('pick')]??true)).sort((a,b)=>b[2]-a[2]||b[3]-a[3]||b[1]-a[1]||a[0]-b[0]);
  $('bcount').textContent=rows.length+' 只';
  put('roster',rows.map(monHTML).join('')||empty('没有符合条件的记录'));
}
function missing(){
  const rows=(dx?.miss||[]).filter(id=>(!val('district')||REG[DB.mon[id]?.[2]]===val('district'))&&(cn(id)+id+locationInfo(id)).includes(val('dquery')));
  $('dcount').textContent=dx?rows.length+' 种':'';
  put('missing',rows.map(id=>'<div class="miss"><b>#'+id+' '+esc(cn(id))+'</b><small>'+esc(locationInfo(id))+'</small></div>').join('')||empty(dx?'没有符合条件的空缺。':'请先导入一份完整摘要。'));
}
function accept(raw){
  const fresh=validCopy(raw);
  if(!firstRead||firstRead.at>=fresh.at)firstRead=fresh;
  if(snap&&snap.chapter===fresh.chapter&&fresh.at>snap.at&&fresh.wild!=null&&snap.wild!=null&&fresh.wild>=snap.wild){
    if(!backup||fresh.at-backup.at>1800000||fresh.wild<backup.wild)backup=snap;
    if(fresh.at-snap.at>=30000&&fresh.wild-snap.wild>=2)prev=snap;
    else if(fresh.at-backup.at>=30000&&fresh.wild-backup.wild>=2){prev=backup;backup=snap}
  }else{prev=null;backup=null;$('speed').value='';$('full').value='auto'}
  slotUpdate(snap,fresh,firstRead);refreshPlan(snap,fresh);snap=fresh;huntUpdate(fresh,firstRead===fresh);note();render();
}
async function loadFiles(files){
  if(!files.length)return;
  try{
    if(files.length>2)throw Error('一次可导入一份或两份摘要。');
    const pair=[];
    for(const file of files){
      if(file.size>5000000)throw Error('文件过大，请选摘要。');
      pair.push(validCopy(JSON.parse(await file.text())));
    }
    if(pair.length===2){firstRead=prev=backup=snap=null}
    pair.sort((a,b)=>a.at-b.at).forEach(accept);
    if(ext)$('auto').checked=false;
  }catch(e){note(e instanceof SyntaxError?'文件格式不对，请选择 JSON 摘要。':e.message)}
}
async function sync(){
  if(reading||!ext)return;
  reading=true;$('sync').disabled=true;
  try{
    const tabId=Number(new URLSearchParams(location.search).get('tab'));
    if(!Number.isInteger(tabId)||tabId<=0)throw Error();
    const rows=await chrome.scripting.executeScript({target:{tabId},files:['read.js']});
    const out=rows[0]?.result;
    if(out?.error){note(out.error);$('auto').checked=false;return}
    if(!out?.result)throw Error();
    accept(out.result);
  }catch{note('没读到新进度。请切回正在玩的标签页，再点一次扩展图标。');$('auto').checked=false}
  finally{reading=false;$('sync').disabled=false}
}
$('save').onclick=()=>{
  if(!snap)return;
  const a=document.createElement('a');a.download='PokeCatch-'+snap.at+'.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(snap)],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000);
};
$('copy').onclick=async()=>{
  if(!snap)return;
  try{await navigator.clipboard.writeText(report(snap,prev,+val('speed'),val('full')));note('已复制今日进度、精英奖励、口味、队伍和预测概况。')}
  catch{note('浏览器限制剪贴板，请使用“保存摘要”。')}
};
$('importer').onclick=()=>$('file').click();
$('file').onchange=e=>{loadFiles([...e.target.files]);e.target.value=''};
window.ondragover=e=>e.preventDefault();window.ondrop=e=>{e.preventDefault();loadFiles([...e.dataTransfer.files])};
for(const b of document.querySelectorAll('nav button'))b.onclick=()=>show(b.dataset.page);
$('more').onclick=()=>show('clock');
$('openNursery').onclick=()=>show('nursery');
for(const id of ['eggRange','eggFilter'])$(id).onchange=renderNursery;
$('openMines').onclick=()=>show('mines');
for(const id of ['friendSearch','friendFilter','friendShiny'])$(id).oninput=renderFriends;
for(const [k,v] of Object.entries(kind))$('method').add(new Option(v,k));
for(const v of REG)$('district').add(new Option(v,v));
for(const [fn,ids] of [[renderFlash,['speed','full']],[renderStones,['query','color','method']],[calendar,['eventQuery','eventType','hideDone']],[box,['mquery','pick']],[missing,['dquery','district']]])for(const id of ids)$(id).oninput=fn;
$('sync').onclick=sync;$('sync').hidden=!ext;
if(!ext)$('bookmark').onclick=e=>{e.preventDefault();note('请把这个绿色按钮拖到书签栏，然后在游戏页点击保存好的书签。')};
setupExchange();setupExScores();setupSlots();setupPusher();setupPlan();setupHunt();setupDuel();if(['duel','scores','pusher','budget','nursery','boss','mines'].includes(location.hash.slice(1)))page=location.hash.slice(1);render();if(ext)sync();
setInterval(()=>{if(document.hidden)return;if(ext&&$('auto').checked)sync();updateEvents();if(page==='home'){renderNext();renderQuick()}if(page==='mines')refreshCollection();if(page==='today')renderToday();if(page==='boss')renderBoss();if(page==='duel'&&snap?.mines?.resetAt&&!duelPage.expired&&snap.mines.resetAt<=Date.now())renderDuel();if(page==='clock')calendar()},30000);
if(ext)chrome.runtime.onMessage.addListener(msg=>{
  if(msg.refresh===Number(new URLSearchParams(location.search).get('tab')))sync();
});
