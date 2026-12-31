// UI state is deliberately scoped to the current imported summary.
const duelPage={snapshot:null,ticket:0,busy:false,picked:false,exclude:new Set(),expired:false};
const duelPct=f=>(f*100).toFixed(1)+'%';
const duelName=m=>(m.shiny?'★':'')+cn(m.id);
const duelPoints=f=>(f*100).toFixed(1)+' 个百分点';
function duelSettings(){
  return {id:+val('duelTarget'),stage:+val('duelStage'),runs:+val('duelRuns'),now:Date.now(),
    stars:$('duelStars').checked,release:$('duelRelease').checked,trade:$('duelTrade').checked,
    sb:Math.max(0,Math.min(20,Math.round(+val('duelBonus')))),flavor:val('duelTaste'),
    focus:val('duelFocus'),exclude:new Set(duelPage.exclude)};
}
function duelDefaultStage(id){
  const def=PC_DUEL_DATA.bosses[id],a=snap?.hunts?.active;
  if(a?.id===id){
    if(a.kind==='elite'&&a.tier)return a.tier;
    if(a.kind==='shiny')return 6;
    if(a.kind==='normal')return 0;
    if(a.kind==='mega')return 7;
  }
  const progress=snap?.elite?.bosses?.find(x=>x.id===def.zone);
  if(!progress&&!huntRow(snap,huntPrimary(id),id)?.caught&&!huntRow(snap,'shiny',id))
    return def.mega?7:def.stages.normal?0:6;
  if(huntRow(snap,'shiny',id)||progress?.tier===5)return 6;
  return (progress?.tier||0)+1;
}
function duelStages(stage){
  const id=+val('duelTarget'),b=PC_DUEL_DATA.bosses[id];
  const list=b?[7,0,1,2,3,4,5,6].filter(n=>b.stages[duelStageKey(n)]):[];
  put('duelStage',list.map(n=>'<option value="'+n+'">'+DUEL_STAGE[n]+'</option>').join(''));
  if(b){
    const def=duelDefaultStage(id);
    $('duelStage').value=String(list.includes(stage)?stage:list.includes(def)?def:6);
  }
}
function duelTargets(id,stage){
  const q=val('duelQuery').toLowerCase().replace(/[\s#]/g,'');
  const matches=Object.values(PC_DUEL_DATA.bosses).filter(b=>
    [b.id,DB.mon[b.id]?.[1],cn(b.id),b.mega?'mega':''].some(t=>String(t).toLowerCase().replaceAll(' ','').includes(q)));
  put('duelTarget',matches.map(b=>'<option value="'+b.id+'">'+esc(cn(b.id))+'</option>').join(''));
  if(matches.some(b=>b.id===id))$('duelTarget').value=String(id);
  duelStages(stage);
}
function duelStatus(o){
  const b=PC_DUEL_DATA.bosses[o.id],a=snap?.elite?.bosses?.find(x=>x.id===b?.zone);
  if(!b)return '没找到这个目标。支持中文名、图鉴编号或 Mega，世界首领暂不支持。';
  const scene=duelEncounter(o.id,o.stage);
  const hint=[b.types.map(t=>TYPES[t]).join(' / '),'Lv.'+scene.level,'基础生命 '+nfmt(Math.floor(scene.hp)),
    eliteWindow(o.id),b.variable?'按中性天气估算':'',b.roam?'不含野外游走战':''];
  if(snap){
    if(a)hint.push('精英进度 '+a.tier+'/5');
    if(o.stage===6&&huntRow(snap,'shiny',o.id)?.caught)hint.push('已捕获闪光');
    else if(o.stage===6&&b.stages[5]&&(!a||a.tier<5))hint.push('未读到精英Ⅴ通关，先作备战试算');
    else if(o.stage>=1&&o.stage<=5&&o.stage>(a?.tier||0)+1)hint.push('跨阶预演');
    else if([0,7].includes(o.stage)&&huntRow(snap,huntPrimary(o.id),o.id)?.caught)hint.push('已首捕');
    if(o.stage===0)hint.push('普通战按队伍调整首领强度');
  }
  return hint.filter(Boolean).join('　·　');
}
function duelLoanHint(r){
  if(r.reset)return '摘要已跨借宠重置时间，请展开好友名单再提取。';
  if(!r.read)return '未读到借宠。到神兽或地下通道选队页，展开「好友借出的」，清空筛选，保持列表打开再用 2.1 书签或扩展提取。';
  if(!r.loans.length&&duelPage.exclude.size)return '已无其他合适借宠，可展开「借宠属性与模拟范围」恢复已排除的借宠。';
  if(!r.loans.length)return '本次没有符合条件且可借的精灵。检查借用次数、占用和「只用闪光」筛选。';
  return '可用好友配置 '+r.loans.length+' 种'+(r.partial?'，可见名单可能不全':'');
}
function duelReadyUI(){
  const o=duelSettings(),ok=!!snap&&!snap.history&&!!o.id;
  $('duelGo').textContent=duelPage.busy?'停止模拟':'开始模拟';
  $('duelGo').disabled=!ok;
  $('duelMeter').hidden=!duelPage.busy;
  $('duelRestore').hidden=!duelPage.exclude.size;
  $('duelSource').textContent=snap&&!snap.history?stamp(snap.at)+' · 摘要 '+(snap.extractVersion? (snap.extractVersion/10).toFixed(1):'旧版'):'等待导入';
  $('duelFacts').textContent=duelStatus(o);
  if(duelPage.busy)return;
  const r=ok?duelRoster(snap,o):null;
  $('duelProgress').textContent=!snap||snap.history?'先导入本机摘要，再开始模拟。':!r?'请换个关键词。':
    '自有候选 '+r.self.length+' 只'+(r.away.length?'，已跳过占用 '+r.away.length+' 只':'')+' · '+duelLoanHint(r);
}
function duelInvalidate(){
  duelPage.ticket++;duelPage.busy=false;
  put('duelResult','');duelReadyUI();
}
function renderDuel(){
  const expired=!!(snap?.mines?.resetAt&&snap.mines.resetAt<=Date.now());
  if(duelPage.snapshot!==snap||duelPage.expired!==expired){
    duelPage.expired=expired;duelPage.snapshot=snap;duelPage.exclude.clear();
    if(!duelPage.picked){
      const active=snap?.hunts?.active?.id;
      const target=snap?.hunts?.rows?.find(r=>r.kind==='shiny'&&r.tries&&!r.caught&&PC_DUEL_DATA.bosses[r.id]);
      duelTargets(PC_DUEL_DATA.bosses[active]?active:target?.id||71501);
    }
    duelInvalidate();
  }else duelReadyUI();
}
function duelMember(x){
  const m=x.mon,labels=[];
  if(m.formBonus!=null)labels.push('按当前形态估算 · 形态加成 +'+Math.round(m.formBonus*100)+'%');
  if(m.busy)labels.push('待收回 · '+m.busy);
  if(m.shiny)labels.push('闪图 +'+Math.round(m.bonus*100)+'%'+(m.unknownBonus?'（假设）':''));
  if(m.taste){
    const stats=Object.entries(m.taste.up||{}).map(([k,n])=>PC_FLAVOR[k]+' +'+tastePct(n)+'%');
    labels.push((m.assumedTaste?'假设':'')+[...stats,'减'+PC_FLAVOR[m.taste.h]].join(' / '));
  }else if(m.loan)labels.push('口味按无加减');
  if(m.ban?.length)labels.push('已关 '+m.ban.map(k=>PC_FACTS.moves[k]?.[0]||k).join('、'));
  const key=PC_FACTS.moves[x.bestMove]?.[0];
  if(key)labels.push('参考招式 '+key);
  return '<div class="duelMember'+(m.loan?' borrowed':'')+'"><div class="line"><b>'+
    (m.loan?'<span class="pill">借 #'+m.loan+'</span> ':'')+esc(duelName(m))+'</b><span>Lv.'+m.level+' · '+PC_RANK[m.rank]+'</span></div>'+
    '<small>'+esc(labels.join(' · '))+'</small>'+(m.loan?'<small>'+(m.equivalent?.length?'同配置 #'+m.equivalent.join('、#')+'　':'')+
    '<button class="link" data-omit="'+m.key+'">这只借不到，换一只</button></small>':'')+'</div>';
}
function duelCard(row,loan,r){
  const title=loan?'借一只 · 5 + 1':'全自有 · 6 只';
  if(!row)return '<section><h3>'+title+'</h3>'+empty(loan&&(!r.loans.length||r.reset)?duelLoanHint(r):
    '可用精灵不足以组成合法六人队。可取消只用闪光，或试算收回占用队员。')+'</section>';
  const ci=duelBound(row.wins,row.runs),alt=row.altern;
  const changes=alt?.team.filter(x=>!row.team.some(y=>y.mon.key===x.mon.key));
  return '<section><div class="line"><h3>'+title+'</h3><b class="duelRate">'+duelPct(row.wins/row.runs)+'</b></div>'+
    '<div class="duelStats">'+nfmt(row.wins)+' 胜 / '+nfmt(row.runs)+' 场 · 95% 区间 '+ci.map(duelPct).join(' – ')+
    '<br>比较 '+nfmt(row.checked)+' 队 · 每场平均 '+(row.turns/row.runs).toFixed(1)+' 次行动'+(!row.wins?' · 平均剩余敌方生命 '+duelPct(row.left):'')+(row.wins===row.runs?' · 样本全胜，仍可能翻车':'')+'</div>'+
    row.team.map(duelMember).join('')+(changes?.length?'<details><summary>另一个候选 · 小样本 '+alt.wins+'/'+alt.runs+' 胜</summary>'+
    esc(alt.team.map(x=>(x.mon.loan?'借 #'+x.mon.loan+' ':'')+duelName(x.mon)).join('、'))+'</details>':'')+'</section>';
}
function duelCostLine(p){
  if(!p)return '';
  const extra=p.conversions.length?'，含 '+p.conversions.map(x=>x.n*3+' 颗'+GRADES[x.from]+TYPES[x.type]+'合成').join('、'):'';
  return '需 '+p.need+' 颗'+GRADES[p.grade]+p.types.map(t=>TYPES[t]).join('/')+'宝石'+extra+
    (p.missing==null?'，库存未知':p.missing?'，还缺 '+p.missing:'，库存够')+'。升阶回到 Lv.5，每阶都要重新练满。';
}
function duelGoal(v,cost,solo){
  const {mon:m,goal:g,old}=v,parts=[];
  if(m.trade)parts.push('先换闪光');
  if(m.busy)parts.push('从'+m.busy+'收回');
  if(g.rank>m.rank)parts.push(PC_RANK[m.rank]+' → '+PC_RANK[g.rank]+'，练回满级');
  else if(g.level>m.level)parts.push('Lv.'+m.level+' → '+g.level);
  if(g.stat)parts.push('改满'+PC_FLAVOR[g.stat]+'，减'+PC_FLAVOR[g.taste.h]);
  if(g.reopen)parts.push('重开已关闭的招式');
  if(old.key!==m.key)parts.push('替下'+duelName(old));
  const link=m.trade?'看交换方案':cost?'查升阶预算':g.stat?'看口味培养':'看这只闪光';
  const target=m.trade||cost||!g.stat?'data-shine="'+m.id+'"':'data-duel-taste="'+m.id+'"';
  return '<div class="duelGoal"><div class="line"><b>'+esc(duelName(m))+'</b>'+
    (solo?'<strong>'+duelPct(v.wins/v.runs)+'　+'+duelPoints(v.delta)+'</strong>':'')+'</div>'+
    '<div>'+esc(parts.join(' · '))+'</div><small>'+esc(duelCostLine(cost))+' <button class="link" '+target+'>'+link+' →</button></small></div>';
}
function duelCombinedCosts(s,changes){
  const mons=s.mons.slice(),q=[];
  const idx=changes.map(({mon:m,goal:g})=>{
    const index=m.trade?mons.push([m.id,5,0,1,0])-1:m.index;
    if(g.rank>m.rank)q.push({index,goal:g.rank});
    return index;
  });
  const rows=rankBudget({...s,mons},q,true).result;
  return idx.map(n=>rows.find(p=>p.index===n));
}
function duelTraining(out,s){
  const {best,upgrades,future}=out;
  if(!best)return '';
  const p=best.wins/best.runs;
  const cutoff=Math.max(.01,1.96*Math.sqrt(2*p*(1-p)/best.runs));
  const useful=upgrades.filter(u=>u.delta>=cutoff);
  let body='';
  if(future&&future.delta>=cutoff&&(!useful.length||future.delta-useful[0].delta>=.012)){
    const costs=duelCombinedCosts(s,future.changes);
    body='<div class="duelJoint"><div class="line"><b>两只一起练 · 共用一份宝石库存</b><strong>'+duelPct(future.wins/future.runs)+'　+'+duelPoints(future.delta)+'</strong></div>'+
      future.changes.map((c,i)=>duelGoal(c,costs[i],false)).join('')+
      '<small>完成后　'+esc(future.team.map(x=>(x.mon.loan?'借 ':'')+duelName(x.mon)).join('、'))+'</small></div>';
  }
  if(useful.length)body+='<h3>单独练一只</h3>'+useful.map(v=>duelGoal(v,v.cost,true)).join('');
  return '<section><div class="line"><h2>接下来练谁</h2><span class="pill">'+(best===out.loan?'借宠队':'全自有队')+' · 当前 '+duelPct(p)+'</span></div>'+
    (body?'<p>只推荐培养闪光。各方案分别与当前队复测，收益不能相加。改满单项口味会逐步抵掉原有加成，交换方案需先确认有合适筹码。</p>'+body:
    empty(p>=.97?'这队已经很稳，先省下宝石和方块。':p===0?'复测未赢，局部调整也未见明显改善。可试算收回占用成员或先打较低阶段。':'候选收益未明显超过抽样波动，暂不建议为这场花宝石。可扩大复测或调整候选范围。'))+
    '<small>仅列出提升至少 '+duelPoints(cutoff)+' 的方案，按当前闪图加成估算。未扣除其他页面的资源预留。</small></section>';
}
function duelResults(out,s){
  const {self,loan,roster:r}=out;
  const diff=self&&loan?loan.wins/loan.runs-self.wins/self.runs:null;
  let advice='缺少有效六人队';
  if(diff!=null){
    const band=[self,loan].map(x=>duelBound(x.wins,x.runs));
    const close=band[1][0]<=band[0][1]&&band[1][1]>=band[0][0];
    advice=diff===0?'两队复测持平，省下借用次数':(diff>0?'借宠':'全自有')+'高 '+duelPoints(Math.abs(diff))+(close?'，区间重叠，优先省借用次数':'');
  }else if(self)advice='仅全自有队可试算';
  else if(loan)advice='借一只后能凑齐六人队';
  return '<div class="duelBanner line"><b>'+esc(cn(out.id))+' · '+DUEL_STAGE[out.stage]+'</b><span>'+advice+'</span></div>'+
    '<div class="duelPair">'+duelCard(self,false,r)+duelCard(loan,true,r)+'</div>'+duelTraining(out,s);
}
async function runDuel(){
  if(duelPage.busy){duelInvalidate();$('duelProgress').textContent='已停止模拟。';return}
  const o=duelSettings(),s=snap;
  if(!s||s.history||!o.id)return;
  const ticket=++duelPage.ticket,alive=()=>duelPage.ticket===ticket&&snap===s;
  duelPage.busy=true;duelReadyUI();put('duelResult','');
  const progress=(title,p)=>{if(alive()){$('duelProgress').textContent=title;$('duelMeter').value=p}};
  try{
    const out=await duelSearch(s,o,progress,alive);
    if(!alive())return;
    if(s.mines?.resetAt>o.now&&s.mines.resetAt<=Date.now()){renderDuel();return}
    put('duelResult',duelResults(out,s));
    duelPage.busy=false;duelReadyUI();
  }catch(e){
    if(!alive())return;
    duelPage.busy=false;duelReadyUI();$('duelProgress').textContent='未完成模拟 · '+e.message;
  }
}
function setupDuel(){
  duelTargets(71501);
  $('duelQuery').oninput=()=>{duelPage.picked=true;duelTargets(+val('duelTarget'));duelInvalidate()};
  $('duelTarget').onchange=()=>{duelPage.picked=true;duelStages();duelInvalidate()};
  for(const id of ['duelStage','duelRuns','duelStars','duelRelease','duelTrade','duelFocus','duelBonus','duelTaste']){
    $(id).onchange=()=>{
      if(id==='duelStage')duelPage.picked=true;
      if(id==='duelBonus')$('duelBonus').value=duelSettings().sb;
      duelInvalidate();
    };
  }
  $('duelGo').onclick=runDuel;
  $('duelResult').onclick=e=>{
    const data=e.target.closest('button')?.dataset,k=data?.omit;
    if(data?.duelTaste){
      $('tasteQuery').value=data.duelTaste;$('tasteFilter').value='all';
      $('tasteShiny').checked=true;$('tasteSingle').checked=false;
      show('taste');$('tasteQuery').scrollIntoView?.({block:'center'});
    }
    if(k){duelPage.exclude.add(k);duelInvalidate();$('duelRestore').closest('details').open=true;runDuel()}
  };
  $('duelRestore').onclick=()=>{duelPage.exclude.clear();duelInvalidate();runDuel()};
  $('duelFromHunt').onclick=()=>{
    if(!PC_DUEL_DATA.bosses[huntId]){note('请先选择支持单场模拟的神兽。阿尔宙斯世界首领与自定义投球暂不支持。');return}
    $('duelQuery').value='';duelPage.picked=true;
    duelTargets(huntId,({normal:0,shiny:6,mega:7})[val('bossType')]);
    duelInvalidate();show('duel');$('duel').scrollIntoView?.({block:'start'});
  };
}
