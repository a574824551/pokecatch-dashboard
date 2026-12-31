// Use the original position for correlations, but label guests in their own order in the game.
function parkView(){
  const n=snap?.nursery;
  if(!n)return '';
  const supports=n.supports.map(h=>{
    const [id,sh]=snap.parents[h.slot];
    const until=h.until>snap.at?'锁至 '+stamp(h.until):'读取时可更换';
    return '<div class="v20tile"><small>辅助 · '+h.rank+' 阶</small><b>'+esc(exStamp(id,sh))+'</b><span>'+until+'</span></div>';
  });
  const now=n.eggs.map(({slot,at,twin})=>{
    const [id,sh,known]=snap.eggs[slot];
    const when=at?(at<=snap.at?'读取时可孵化':stamp(at)):'时间未读';
    return '<div class="v20line"><span>'+esc(cn(id))+(twin?' · 同窝第二颗':'')+'</span><span>'+
      (sh==null?'颜色未知':(known?'已记录':'估计')+(sh?' ★ 闪光':'普通'))+'　'+when+'</span></div>';
  });
  const eta=(n.eggs.filter(r=>!r.twin).length>=n.nests?'巢位已满，先看孵化时间':
    snap.eggPlan&&!snap.eggPlan.reason?'按基础速度再过 '+Math.ceil((14400000-n.progressMs)/60000)+' 分钟产蛋':'产蛋条件未满足');
  return '<div class="v20park"><div class="line"><b>Lv.'+n.level+'　'+nfmt(n.points)+' 点</b><span>寄放 '+(snap.parents.length-n.supports.length)+' / '+n.slots+
    '　辅助 '+n.supports.length+' / '+n.supportSlots+'　蛋窝 '+n.eggs.filter(r=>!r.twin).length+' / '+n.nests+'</span></div>'+
    '<div class="v20grid">'+supports.join('')+
    '<div class="v20tile"><small>异色概率倍率</small><b>×'+n.shinyMult+'</b><span>双蛋概率 '+n.twinPct+'%</span></div>'+
    '<div class="v20tile"><small>每窝孵化耗时</small><b>'+n.hatchMinutes+' 分钟</b><span>基础产蛋间隔 '+n.layMinutes+' 分钟</span></div></div>'+
    '<p>'+eta+'。按读取时进度计算，未计加速树果或离线暂停。'+(n.legacy?'旧格式按游戏迁移规则估算，进新版公园保存后重读。':'')+'</p>'+
    (n.autoFeed?'<p class="star">已启用谢米自动喂果。'+(n.autoBerry?'可能自动补充靛莓果，暂停手动指令。':'当前等阶不自动喂靛莓。')+'</p>':'')+
    now.join('')+'</div>';
}
function dittoGuide(){
  const n=snap?.nursery,d=n?.dittoPlan,has=snap?.mons.some(m=>m[0]===132&&m[3]);
  const head='<div class="line"><h2>闪光百变怪</h2><span class="pill">'+(has?'已持有':'不开放异色交换')+'</span></div>';
  const base='<p>野外优先关都 05，重点是 14–15 号道路，12–13 号道路也会出。关都 09 的 23 号道路、城都 03 的 34 和 35 号道路也能遇到。星桃果增加野外遇闪机会，不能指定种类或保证抓住。关都 05 白天基础池中，14–15 号道路的百变怪占该段野怪约 20.3%，整章占比会低得多。天气和道具会改变权重。</p>';
  let trial='';
  if(d?.eligible&&snap.eggPlan&&snap.eggPlan.reason!=='counter'){
    const rate=n.shinyMult/512,queued=snap.eggPlan?.queued??0;
    const card=(title,no,pair)=>'<div class="v20tile"><small>'+title+'</small><b>'+(no?'第 '+no+' 颗':'未命中')+'</b><span>'+
      (no?(pair?'双蛋第二颗':'单蛋或双蛋第一颗'):'扫描上限 6,000 颗')+'</span></div>';
    const i=d.boosted,first=i-(d.boostedTwin?1:0),cost=i-Math.max(first-1,queued);
    const hint=!i?'范围内没有估计命中。':i===d.natural?'最早自然闪和喂果结果相同，不用喂。':
      n.autoBerry?'谢米自动补靛莓，按实际排队核对。':cost<=0?'读取时已有果效覆盖。':
      (first>1?'等前 '+(first-1)+' 颗新蛋产出，在第 '+first+' 颗生成前':'下一窝产出前')+'补 '+cost+' 颗靛莓果。'+(snap.eggPlan?.stock!=null&&snap.eggPlan.stock<cost?'当前库存不足。':'');
    trial='<div class="v20grid">'+card('自然 · '+denLabel(rate),d.natural,d.naturalTwin)+
      card('靛莓果 · '+denLabel(2*rate),i,d.boostedTwin)+'</div><p>'+hint+'</p>'+
      '<small>独立试算假设现有辅助不动，只寄放一只可产蛋的普通百变怪，已跳过队列中的赠蛋。与上面的当前阵容分开看。目标较远时继续孵高价值亲本，接近目标窝再换，换后重读。</small>';
  }else if(n){
    trial='<p class="muted">'+(snap.eggPlan?.reason==='counter'?'缺少有效个人计数，暂不估序号。':'需要一只百变怪当辅助，另有一只可产蛋的普通百变怪在盒子或寄放位，才可试算。')+'</p>';
  }else trial='<p class="muted">用 2.1 重新提取可试算，不用先换亲本。</p>';
  return head+base+'<p>有两只百变怪时，一只放辅助位，另一只放寄放位。普通色辅助不加闪率。闪光辅助零阶 ×1.03，Ⅴ 阶 ×1.25。</p>'+trial;
}
// A second model output is not evidence of correctness. Score only colours explicitly stored in a new egg.
function eggCheckView(before,s){
  if(!s?.nursery)return '';
  const help='<p class="muted">核对实测时，同时导入同一账号产蛋前、产蛋后两份 2.1 摘要。请在领蛋前提取第二份。只用游戏已记录的颜色核对闪光，不拿推算结果互相验证。</p>';
  const p=before?.eggPlan;
  if(!before?.nursery||!s.eggPlan||!p?.rows.length||before.at>=s.at)return help;
  const start=p.laid+p.waiting;
  if(s.eggPlan?.laid<start)return help;
  const sig=v=>JSON.stringify([v.parents,v.nursery.supports.map(h=>[h.slot,h.rank])]);
  if(sig(before)!==sig(s))return empty('亲本、顺序或辅助已变，本次不比较闪蛋命中。')+help;
  const checks=[];
  for(const e of s.nursery.eggs){
    if(!e.bred||e.no==null||e.no<=start||e.no>start+p.rows.length||e.no>s.eggPlan?.laid)continue;
    const n=e.no-start,[,expect,mode]=p.rows[n-1],[id,star,saved]=s.eggs[e.slot];
    const shape=expect===id&&e.twin===before.nursery.twins.includes(n);
    const want=mode===2||mode===1&&e.berry;
    const compared=shape&&saved&&star!=null;
    const label=!shape?'蛋种或同窝序号不符':!compared?'蛋种相符，未记录颜色':star===want?'蛋种与颜色相符':'闪光结果不符';
    checks.push({label,no:e.no,name:cn(id),berry:e.berry,match:shape&&(!compared||star===want),compared});
  }
  if(!checks.length)return '<p class="muted">这两份摘要还没有可比的新亲本蛋。</p>'+help;
  return '<div class="eggTip"><b>两份摘要对照 · '+checks.length+' 颗新蛋，'+checks.filter(x=>x.compared).length+' 颗有颜色记录</b>'+
    checks.map(x=>'<div>#'+x.no+'　'+esc(x.name)+(x.berry?' · 已喂果':' · 未喂果')+'　'+x.label+'</div>').join('')+
    (checks.some(x=>!x.match)?'<p class="star">发现偏差。请暂停按表投喂，核对新增赠蛋、亲本顺序和游戏版本。</p>':'')+'</div>'+help;
}
