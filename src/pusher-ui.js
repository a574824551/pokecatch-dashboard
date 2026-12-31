// This view works on one imported snapshot. Its counters and corrections are
// local to the view, never copied into the exported summary or sent to a game.
const ps={snapshot:undefined,data:null,demo:false,rows:[],shown:[],id:'',mark:null,expanded:false};
const psNow=()=>ps.rows.find(r=>r.id===ps.id);
const psUsed=()=>Math.min(10000,Math.max(0,Math.floor(Number($('psUsed').value)||0)));
const psWhere=r=>Math.round(r.x/272*100)+'%';
function psWhen(r,used){
  if(!r.gap)return r.source==='air'?'空中':'台上';
  return r.gap>used?'再投 '+nfmt(r.gap-used)+' 枚':r.gap===used?'预计刚出':'已过出奖点';
}
function psSample(){
  const board=[];
  for(let i=0;i<12;i++)for(let j=0;j<16;j++){
    const x=16*j+12+5*(i%2),y=66+15*i;
    if((i*7+j*3)%11&&!(y>195&&(x<26||x>245||Math.abs(x-136)<33)))board.push([x,y,'c',null,0]);
  }
  board.push([114,112,'gem','ice.3',1],[205,188,'water-stone',null,0],[66,224,'gem','rock.2',0]);
  return {k:3,gauge:37,coins:1200,megaCount:3210,megaState:'normal',board,air:[],
    next:[['shiny-stone',null],['gem','fire.2'],['prism-scale',null],['gem','water.3'],['dusk-stone',null],['kings-rock',null]]};
}
function psMatches(r){
  const cat=val('psKind'),q=val('psFind').toLowerCase().replace(/\s/g,'');
  const text=pushName(r)+r.item+(r.g||'')+(r.item==='mega'?'胡地石mega石':'');
  if(q&&!text.includes(q))return false;
  return cat==='all'||cat==='on'&&!r.gap||cat==='legend'&&r.g?.endsWith('.3')||
    cat==='rare'&&r.item==='gem'&&/\.[23]$/.test(r.g)||cat==='gem'&&r.item==='gem'||
    cat==='stone'&&r.item.endsWith('-stone')||cat==='evo'&&PC_PUSH_EVO.includes(r.item)||cat==='mega'&&r.item==='mega';
}
function psItemClass(r){
  if(r.item==='mega'||r.g?.endsWith('.3'))return 'ps-gold';
  return r.item==='gem'?'ps-blue':'ps-jade';
}
function psRow(r,used){
  const sel=r.id===ps.id;
  return '<button class="ps-row '+psItemClass(r)+'" data-ps="'+r.id+'" aria-pressed="'+sel+'"><small>'+psWhen(r,used)+'</small><b>'+esc(pushName(r))+'</b><small>'+(r.gap?'出奖口 ':'位置 ')+psWhere(r)+'</small></button>';
}
function psLoad(p,demo=false){
  const before=!ps.demo&&!demo?psNow():null;
  ps.data=p;ps.demo=demo;ps.mark=null;ps.rows=pushQueue(p);ps.expanded=false;
  const same=before&&ps.rows.filter(r=>r.item===before.item&&r.g===before.g);
  const keep=same?.find(r=>r.id===before.id&&r.source==='future')||
    same?.filter(r=>!r.gap).sort((a,b)=>Math.hypot(a.x-before.x,a.y-before.y)-Math.hypot(b.x-before.x,b.y-before.y))[0];
  ps.id=keep?.id||ps.rows[0]?.id||'';
  $('psUsed').value=0;
  if(!keep){$('psKind').value='all';$('psFind').value=''}
  if(keep&&!psMatches(keep)){$('psKind').value='all';$('psFind').value=''}
}
function renderPusher(){
  if(ps.snapshot!==snap){ps.snapshot=snap;psLoad(snap&&!snap.history?snap.pusher:null)}
  const p=ps.data;
  $('psInit').hidden=!!p&&!ps.demo;
  $('psDemo').textContent=ps.demo?'退出示例':'试用示例台面';
  $('psHelp').textContent=ps.demo?'以下为演示数据，导入新摘要后会自动替换成你的台面。':
    ([19,20,21].includes(snap?.extractVersion)?'未读到完整的推币机记录。':'旧摘要没有推币机记录。')+
    (ext?'重新加载新版扩展。':'把顶部绿色的「抓取 PokeCatch 摘要 2.1」重新拖到书签栏。')+
    '在游戏里打开推币机，关掉自动投币，等最后一枚落稳后再等 10 秒，重新提取。无需先投币。';
  $('psAt').textContent=ps.demo?'示例 · 非账号数据':p?stamp(snap.at)+' · 静态摘要':'等待 2.1 摘要';
  $('psWork').hidden=$('psSummary').hidden=!p;
  if(!p){
    psStopDemo();
    for(const id of ['psNext','psMeta','psMega','psList','psOn','psAim','psFocus','psBoard','psPick'])put(id,'');
    return;
  }
  const used=psUsed(),upcoming=ps.rows.filter(r=>r.gap>used);
  const mega=ps.rows.find(r=>r.item==='mega');
  const colors={none:'两色都缺，得分时有 10% 机会出异色',normal:'已有普通，下一颗得分给异色',shiny:'已有异色，下一颗得分给普通',both:'两色已齐，停止出石'};
  const info=p.megaState?colors[p.megaState]:'未读取收藏，暂不估计倒计时';
  $('psMeta').textContent=(ps.demo?'示例 · ':'')+'提取时 '+nfmt(p.coins)+' 代币　·　普通进度 '+((p.gauge+used)%50)+' / 50　·　'+
    (p.next.length?'预览 '+p.next.length+' 件普通奖品':'普通奖品序列缺失，倒计时仍按 50 枚一轮估计')+(used?'　·　已手动记入 '+nfmt(used)+' 枚':'');
  put('psNext',upcoming.slice(0,5).map(r=>psRow(r,used)).join('')||
    empty(p.next.length?'已到预览末尾，请重新提取。':'缺少个人出奖序列，请用 2.1 版重新提取。'));
  put('psMega',(mega?'<button class="link" data-ps="'+mega.id+'">胡地超级石 · '+psWhen(mega,used)+' →</button>':'<b>胡地超级石</b>')+
    '　'+info+(mega&&!mega.gap?'。在场时暂停计数，掉进失分区会回到展示位。':''));
  ps.shown=ps.rows.filter(psMatches);
  if(!ps.shown.some(r=>r.id===ps.id)){
    ps.id=ps.shown[0]?.id||'';ps.mark=null;
  }
  $('psSize').textContent=ps.shown.length+' 个匹配';
  put('psPick',ps.shown.map(r=>'<option value="'+r.id+'">'+esc(pushName(r))+'　·　'+psWhen(r,used)+'　·　'+psWhere(r)+'</option>').join(''));
  $('psPick').value=ps.id;$('psPick').disabled=!ps.id;
  $('psRange').textContent='按上方条件筛选 · 位置从左起算 · 点击可切换目标';
  put('psList',ps.shown.slice(0,ps.expanded?undefined:10).map(r=>psRow(r,used)).join('')||empty('当前预览里没有匹配的奖品。'));
  $('psMore').hidden=ps.shown.length<=10;
  $('psMore').textContent=ps.expanded?'收起':'展开全部 '+ps.shown.length+' 件';
  put('psOn',ps.rows.filter(r=>!r.gap).map(r=>'<button data-ps="'+r.id+'" aria-pressed="'+(ps.id===r.id)+'">'+esc(pushName(r))+' · '+psWhere(r)+'</button>').join(''));
  psDetail();
}
function psDetail(){
  const p=ps.data,r=psNow(),used=psUsed();
  psStopDemo();
  $('psPractice').hidden=$('psArrive').hidden=true;
  $('psUndo').hidden=!ps.mark;
  if(!r){
    put('psFocus',empty('没有匹配结果。试试缩短名称或改选「全部奖品」。'));
    put('psAim','');psMap(null,null,null,false);return;
  }
  const remaining=r.gap-used,manual=!!ps.mark,pending=remaining>0;
  const pos=ps.mark||r,loc=psWhere(pos);
  const stale=!manual&&!pending&&(r.source!=='board'||used>0);
  const name=esc(pushName(r)),a=stale?null:pushAim(pos.x,pos.y);
  $('psPractice').hidden=a?.aim==null;
  $('psArrive').hidden=!pending;
  if(a?.aim!=null)$('psPin').style.left=((a.aim-9)*100/254)+'%';
  let title,desc;
  if(pending){
    title=name+' · 再投 '+nfmt(remaining)+' 枚上台';
    desc='从左起 '+loc+' 的出奖口落下。发射共需 '+nfmt(remaining*10)+' 代币，未扣返币和落台后的费用。';
    if(p.coins!=null&&!used&&p.coins<remaining*10)desc+=' 不算返币，余额还差 '+nfmt(remaining*10-p.coins)+'。';
    const prior=ps.rows.find(t=>t.gap>used&&t.gap<r.gap&&(t.item==='mega'||t.g?.endsWith('.3')));
    if(prior)desc+=' 途中第 '+nfmt(prior.gap-used)+' 枚会先出'+esc(pushName(prior))+'，建议先停在那里。';
    const stop=(prior||r).gap-used;
    desc+='<p><b>'+(prior?'先到前一颗':'投到出奖点')+'</b>　'+pushBatch(stop)+'。台上有想留的奖品时，全程用 ×1。</p>';
  }else{
    title=name+' · '+(manual?'已校正':r.gap?psWhen(r,used):r.source==='air'?'正在落下':used?'位置待确认':'已在台上');
    desc=stale?'等石头落稳后，在台面图上点它的实际位置，或重新提取。':
      '横向位置 '+loc+'，距底边约 '+Math.round((254-pos.y)/254*100)+'% 台深。'+(r.item==='mega'?'失分后会回到展示位。':'通过绿色出口掉出才算拿到。');
  }
  put('psFocus','<h3>'+title+'</h3><div>'+desc+'</div>');
  let hint='';
  if(a?.slot==='lost'){
    hint='<b>已在红色失分通道，建议停手</b><p>两侧已有隔栏，很难再横向推回绿色通道。'+(r.item==='mega'?'等待胡地石回到展示位。':'可以看后面还有没有同一颗。')+'</p>';
  }else if(a){
    const dir=a.slot==='left'?'左':'右',seconds=n=>(n/1000).toFixed(2);
    const action=a.fixed?'已进'+dir+'侧绿槽，沿原位直推':a.move+'，走'+dir+'侧绿槽';
    hint='<b>'+(pending?'落台后参考':'×1 手动投币')+' · '+action+'</b>'+
      '<div class="ps-timing"><strong>左起 '+a.percent+'%</strong><span>从左端向右约 <b>'+seconds(a.fromLeft)+' 秒</b></span><span>从右端向左约 <b>'+seconds(a.fromRight)+' 秒</b></span></div>'+
      '<p>'+(pending?'以上按初始出奖口估算。先等石头落稳，位置变了就点图校正。':'关自动，等队列清空。投币口到标记处按一次 ×1，推板走完一轮再看。')+
      (a.side?' 靠近侧漏口，别连投。':a.post?' 注意中间的挡柱，先看它往哪侧偏。':'')+'</p>';
  }else hint='<b>等待确认落点</b><p>静态摘要无法跟踪碰撞，校正前暂停给出投币时机。</p>';
  put('psAim',hint);psMap(r,pos,a,pending);
}
function psMap(r,pos,a,pending){
  const board=ps.data.board,correct=!!r&&!pending;
  $('psMapTitle').textContent=(ps.demo?'示例 · ':'')+(pending?'预计出奖口':ps.mark?'手动校正':psUsed()?'原台面 · 待校正':'提取时的台面');
  const aim=a?.aim!=null,guide=aim?a.aim:136;
  const draw=(x,y,r,fill,stroke,w=1)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'"/>';
  let svg='<svg viewBox="-5 -34 282 308" id="psSvg" role="img" aria-label="俯视台面。橙色圈为所选奖品，顶部蓝色标记为建议按键位置。"'+(correct?' tabindex="0" class="ps-adjust"':'')+'>';
  svg+='<rect width="272" height="254" rx="5" fill="#e9f0ec"/><path d="M9 -12H263" stroke="#9aafa5" stroke-width="3" stroke-linecap="round"/>';
  for(let i=0;i<=4;i++)svg+='<path d="M'+(9+63.5*i)+' -16v8" stroke="#618078" stroke-width="1.5"/>';
  for(const [x,w,good] of [[0,24,0],[24,80,1],[104,64,0],[168,80,1],[248,24,0]]){
    svg+='<rect x="'+x+'" y="204" width="'+w+'" height="67" fill="'+(good?'#bfebce':'#f4d9d4')+'"/><text x="'+(x+w/2)+'" y="267" fill="'+(good?'#17563a':'#a54438')+'" font-size="10" text-anchor="middle">'+(good?'✓ 得分':'×')+'</text>';
  }
  svg+='<path d="M1 79V141M271 79V141" stroke="#da7667" stroke-width="3"/><path d="M0 160L44 118M272 160L228 118M24 204V254M104 204V254M168 204V254M248 204V254" fill="none" stroke="#829890" stroke-width="3"/>';
  svg+=draw(136,160,9,'#708980','#698179');
  for(const [x,y,item,g,z] of board)if(item==='c')svg+=draw(x,y,6.55,z?'#dfcf9c':'#f4ebce','#ceb980',.7);
  for(const q of ps.rows){
    if(q.gap)continue;
    if(ps.mark&&q.id===ps.id)continue;
    svg+='<g opacity="'+(psUsed()?'.52':'1')+'"><title>'+esc(pushName(q))+'</title>'+draw(q.x,q.y,7.5,'#237861','#fff',1.5)+'<text x="'+q.x+'" y="'+(q.y+3)+'" font-size="8.5" fill="white" text-anchor="middle">'+esc(q.item==='gem'?TYPES[q.g.split('.')[0]][0]:pushName(q)[0])+'</text></g>';
  }
  if(aim){
    svg+='<path d="M'+guide+' -7V'+Math.max(0,pos.y-11)+'" stroke="#2570b1" stroke-width="1.6" stroke-dasharray="4 3"/>'+
      draw(guide,-12,5,'#176cb8','#fff',1.6)+'<text x="'+Math.min(257,Math.max(15,guide))+'" y="-21" font-size="11" font-weight="bold" fill="#115a9a" text-anchor="middle">'+a.percent+'%</text>';
    if(!a.fixed)svg+='<path d="M'+pos.x+' '+pos.y+'L'+a.center+' 238" stroke="#08754d" stroke-width="2" stroke-dasharray="4 3" opacity=".78"/>';
  }
  if(pos){
    svg+=draw(pos.x,pos.y,11,'none','#fff',4)+draw(pos.x,pos.y,11,'none','#db660e',2.5);
    if(ps.mark||r.gap)svg+=draw(pos.x,pos.y,6,'#eb812c','#fff');
  }
  put('psBoard',svg+'</svg>');
  $('psHint').textContent=(!r?'请选择一颗奖品。':'橙圈标出目标，'+(aim?'蓝点标出投币口，虚线只表示建议方向。':'')+
    (correct?'在图上点石头当前位置，可反复校正。也可选中图后按方向键微调。':'出奖后记下实际投币数，再点图校正。'))+
    (ps.data.air.length?' 还有物品在空中，建议等落稳再读取。':'');
}
function psStopDemo(){
  $('psRun').hidden=true;
  $('psPractice').textContent='演示 ×1 时机';
}
function setupPusher(){
  $('psPractice').onclick=()=>{
    const running=!$('psRun').hidden;
    psStopDemo();
    if(!running){
      $('psRun').hidden=false;
      $('psPractice').textContent='停止演示';
    }
  };
  $('psArrive').onclick=()=>{
    const r=psNow();if(!r||r.gap<=psUsed())return;
    count(r.gap);$('psMapTitle').scrollIntoView?.({block:'nearest'});
  };
  const choose=(id,clear=false)=>{
    const r=ps.rows.find(v=>v.id===id);if(!r)return;
    if(clear&&!psMatches(r)){$('psKind').value='all';$('psFind').value=''}
    ps.id=id;ps.mark=null;renderPusher();
  };
  $('psDemo').onclick=()=>{psLoad(ps.demo?null:psSample(),!ps.demo);renderPusher()};
  $('psPick').onchange=()=>choose(val('psPick'));
  $('psKind').onchange=$('psFind').oninput=()=>{ps.expanded=false;ps.id='';renderPusher()};
  $('psMore').onclick=()=>{ps.expanded=!ps.expanded;renderPusher()};
  const count=n=>{$('psUsed').value=Math.max(0,Math.min(10000,n));ps.mark=null;renderPusher()};
  $('psUsed').oninput=()=>{ps.mark=null;renderPusher()};
  $('psUsed').onchange=()=>count(psUsed());
  $('psZero').onclick=()=>count(0);
  $('psUndo').onclick=()=>{ps.mark=null;psDetail()};
  $('pusher').addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.coins)count(psUsed()+Number(b.dataset.coins));
    if(b.dataset.ps){const scroll=b.closest('#psList,#psNext,#psMega');choose(b.dataset.ps,true);if(scroll)$('psControl').scrollIntoView?.({block:'nearest'})}
  });
  const mark=(x,y)=>{
    if(!psNow()||psNow().gap>psUsed())return;
    ps.mark={x:Math.min(272,Math.max(0,x)),y:Math.min(254,Math.max(0,y))};psDetail();
  };
  $('psBoard').onclick=e=>{
    const t=$('psSvg')?.getScreenCTM?.();
    if(!t)return;
    const x=(e.clientX-t.e)/t.a,y=(e.clientY-t.f)/t.d;
    if(x>=0&&x<=272&&y>=0&&y<=254)mark(x,y);
  };
  $('psBoard').onkeydown=e=>{
    const r=ps.mark||psNow(),delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(!r||!Array.isArray(delta))return;
    e.preventDefault();mark(r.x+delta[0]*2,r.y+delta[1]*2);$('psSvg')?.focus();
  };
}
