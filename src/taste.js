// One entry per projected roster index. A missing training record in a legacy
// snapshot is different from a known, unopened taste in a current snapshot.
const PC_TASTE_KEYS=['rainbow',...PC_STATS];
const PC_TASTE_GUIDES={
  general:{note:'按已学且启用的攻击招式和基础能力估算。先勾选精灵，再调整属性和目标。勾选的计划不随筛选或建议方向改变。'},
  kyogre:{note:'盖欧卡以特攻为主。椰蛋树和坚果哑铃可以用苦味补特防。斗笠菇靠种子炸弹，超级暴雪王靠木槌，先检查招式是否开启。这里不计算天气或具体胜率。',
    stats:{3:'spa',103:'spd',272:'spa',286:'atk',460:'atk',598:'spd',70031:'spa',74601:'atk'}},
  white:{note:'面对焰白酋雷姆，先试着保住特防，尤其是水晶灯火灵、巨金怪和凤王。兼顾日常输出时可以手选攻击属性。',
    stats:{250:'spd',282:'spa',376:'spd',462:'spa',589:'atk',609:'spd',72481:'atk'}},
  hooh:{note:'凤王四倍怕岩石。优先培养有岩石物理招式的成员，进场前检查相应招式是否开启。',
    stats:{76:'atk',248:'atk',369:'atk',409:'atk',464:'atk',526:'atk',72481:'atk'}}
};
function tasteOffense(s,index,requiredType=null){
  const [id,lv]=s.mons[index],facts=PC_FACTS.species[id];
  if(!facts)return null;
  const [types,base,learn]=facts,ban=s.training?.[index]?.off||[];
  let atk=0,spa=0;
  for(let j=0;j<learn.length;j+=2){
    const key=PC_MOVE_LIST[learn[j+1]],move=PC_FACTS.moves[key];
    if(!move||learn[j]>lv||ban.includes(key)||(requiredType&&move[1]!==requiredType))continue;
    const [,type,physical,weight]=move,power=weight*(types.includes(type)?1.5:1);
    if(physical)atk=Math.max(atk,power*base[1]);else spa=Math.max(spa,power*base[3]);
  }
  if(!atk&&!spa)return null;
  return atk>=spa?'atk':'spa';
}
// Milestones use the game's taste point scale. 15 points yield 14.88%.
// No payment for speculative, post-redraw bonuses is included in the subtotal.
function tasteStep(s,index,stat,goal=20){
  if(!s?.training||!s.mons[index]||!PC_STATS.includes(stat)||![10,15,20].includes(goal))return null;
  const tr=s.training[index],down=tr?.down,up=tr?.up||{};
  if(!down||down===stat)return {key:'rainbow',need:1,reason:down?'blocked':'new'};
  const points=up[stat]||0,required={10:9.0377,15:15,20:25}[goal];
  const need=Math.max(0,Math.ceil(required-points-1e-9));
  return {key:stat,need,end:tastePct(points+need),mixed:Object.keys(up).length>1,
    reason:!need?'done':points?'boost':'switch'};
}
function tasteBudget(s,plans,bp=s?.bp){
  const totals=Object.fromEntries(PC_TASTE_KEYS.map(k=>[k,0])),seen=new Set(),lines=[];
  for(const p of plans){
    if(seen.has(p.index)||!Number.isInteger(p.index))continue;
    const step=tasteStep(s,p.index,p.stat,p.goal);if(!step)continue;
    seen.add(p.index);lines.push(step);totals[step.key]+=step.need;
  }
  let cost=0;
  const rows=PC_TASTE_KEYS.map(key=>{
    const stock=s?.daily?.blocks?.[key]??null,need=totals[key];
    const short=need===0?0:stock==null?null:Math.max(0,need-stock);
    if(short==null)cost=null;
    else if(cost!=null)cost+=short*(key==='rainbow'?150:20);
    return {key,stock,need,short};
  });
  return {rows,cost,left:cost==null||bp==null?null:bp-cost,draws:totals.rainbow,count:lines.length};
}
const tastePlans=new Map(),tasteDrafts=new WeakMap();
// Keep a read-only list of projected own roster indices. No cross-snapshot
// matching by species: even identical species can have different tastes.
function setTasteDraft(s,plan){
  if(!s?.mons)return;
  const members=new Map();
  for(const pick of plan?.picks||[])for(const member of pick.team){
    const {loan,ix,id}=member;
    if(loan||!Number.isInteger(ix)||s.mons[ix]?.[0]!==id)continue;
    members.set(ix,pick.index+' 号'+mineName(pick.theme));
  }
  tasteDrafts.set(s,members);
}
let tasteSnapshot=null,tasteLimit=20;
function renderTaste(){
  const s=snap,mode=$('tasteMode').value,guide=PC_TASTE_GUIDES[mode]||PC_TASTE_GUIDES.general;
  if(s!==tasteSnapshot){
    const prev=tasteSnapshot;
    if(!s?.training||!prev?.training||s.mons.length!==prev.mons.length||
        [...tastePlans.keys()].some(i=>s.mons[i].join('/')!==prev.mons[i]?.join('/')||
        JSON.stringify(s.training[i])!==JSON.stringify(prev.training[i])))tastePlans.clear();
    tasteSnapshot=s;tasteLimit=20;
    if(s?.bp!=null||!prev||s?.at!==prev.at)$('tasteBP').value=s?.bp??'';
  }
  const filter=$('tasteFilter').value,solo=$('tasteSingle').checked;
  const draft=s?.mines?.resetAt&&s.mines.resetAt<=Date.now()?null:tasteDrafts.get(s);
  $('tasteMines').textContent='本轮矿队'+(draft?'（自有 '+draft.size+'）':'');
  $('tasteGuide').textContent=guide.note+
    (filter==='mines'?' 只列本轮推荐的自有队员。优先补常驻主力，临时替补先不花彩虹。试算不改变矿队。':'')+
    (solo?' 当前隐藏需要彩虹或已达目标的精灵，已选预算仍含隐藏项。':'');
  const summary=()=>{
    const raw=$('tasteBP').valueAsNumber,bp=Number.isSafeInteger(raw)&&raw>=0?raw:null;
    const b=tasteBudget(s,[...tastePlans.values()].filter(p=>p.checked),bp);
    put('tasteStock',b.rows.map(({key,stock,need,short})=>
      '<div data-k="'+key+'"><small><i></i>'+(PC_FLAVOR[key]||'彩虹')+'</small><b>'+(stock??'—')+
      '</b><small>需 '+need+(short==null?' · 未知':short?' · <span class="star">缺 '+short+'</span>':'')+'</small></div>').join(''));
    const gaps=b.rows.filter(x=>x.short>0).map(x=>DAILY_TASTES[x.key]+' × '+x.short);
    const cost=b.cost==null?'缺少库存，无法估算缺口':!b.cost?'当前库存够用':'需换 '+gaps.join('、')+' · '+b.cost+' BP';
    const left=b.left==null?'':b.left<0?' · 还差 '+(-b.left)+' BP':' · 余 '+b.left+' BP';
    $('tasteTotal').classList.toggle('warn',b.left<0||b.cost==null);
    put('tasteTotal',!b.count?'勾选精灵后，这里会汇总方块缺口和所需 BP。':
      '<strong>已选 '+b.count+' 只</strong>　'+cost+left+
      (b.draws?'<small>'+b.draws+' 只需要先开彩虹或重抽，每只暂计 1 颗。抽完重新读取，再算单色。不要提前囤货。</small>':''));
    $('tasteClear').disabled=!tastePlans.size;
    $('tastePicked').textContent='仅看已选（'+b.count+'）';
  };
  $('tasteBP').oninput=summary;summary();
  const more=$('tasteMore');more.hidden=true;
  if(!s?.training){
    put('tasteRows',empty(!s?'导入摘要后查看每只精灵的口味。':'这份摘要缺少口味记录，请用新版书签重新提取。'));
    return;
  }
  const query=$('tasteQuery').value.trim().toLowerCase();
  const hits=[];
  for(const [index,row] of s.mons.entries()){
    const [id,level,rank,shiny,place]=row,tr=s.training[index],p=tastePlans.get(index);
    if(query&&!cn(id).toLowerCase().includes(query)&&!String(id).includes(query))continue;
    if(($('tasteShiny').checked&&!shiny)||(filter==='party'&&place<=0)||(filter==='picked'&&!p?.checked)||
       (filter==='ready'&&!tr?.down)||(filter==='fresh'&&tr?.down)||(filter==='mines'&&!draft?.has(index)))continue;
    const special=guide.stats?.[id];
    // Keep trained, single-colour upgrades above speculative rerolls.
    const focus=tr?.down?(p?.stat||special||tasteOffense(s,index)):null;
    if(solo&&(!focus||tr.down===focus||!tasteStep(s,index,focus,p?.goal)?.need))continue;
    const priority=!focus?0:tr.down===focus?-200:tr.up[focus]>=25?-2200:tr.up[focus]>0?900:450;
    hits.push({index,row,tr,special,p,score:(special?1e5:0)+rank*1000+200*shiny+(place>0?110:0)+(level||0)+priority});
  }
  hits.sort((a,b)=>b.score-a.score||a.index-b.index);
  const draw=({index,row,tr,special,p})=>{
    const [id,level,rank,shiny,place]=row,offense=tasteOffense(s,index);
    const stat=p?.stat||special||offense||'atk',goal=p?.goal||20;
    const step=tasteStep(s,index,stat,goal),down=tr?.down,ups=Object.entries(tr?.up||{});
    const now=ups.map(([k,v])=>PC_FLAVOR[k]+' +'+tastePct(v)+'%').join('、')||'未加成';
    const blocked=step.reason==='blocked',unopened=step.reason==='new';
    const line=blocked?'目标被锁 · 重抽需彩虹 × 1':unopened?'彩虹 × 1 · 先看减项':!step.need?'已达目标':
      (step.reason==='switch'?'转喂':'再喂')+DAILY_TASTES[stat]+' × '+step.need+' · 约 +'+step.end+'%';
    const role=['atk','spa'].includes(stat)?stat:offense;
    const skip=role==='atk'?'特攻':'物攻';
    const caution=blocked?'可改选其他属性。重抽会清除已有加成':
      !offense?'未读到有效攻击招式，请手选':
      mode==='hooh'&&special&&!tasteOffense(s,index,'rock')?'未启用岩石攻击，暂缓培养':
      mode==='kyogre'&&special&&!tasteOffense(s,index,'grass')?'未启用草系攻击，先检查招式':
      unopened&&stat==='spe'?'先保速度和主攻':
      unopened&&(id===74601||id===460)?'双攻可减速，专用木槌可减特攻':
      unopened?'优先减'+skip+'，慢速可留减速':
      role===down?'已减主攻，先确认定位再投单色':
      special&&down==='spd'&&['kyogre','white'].includes(mode)?'已减特防，先看能否扛住首领':
      step.mixed&&step.need?'已有两项，先看游戏预览':
      step.reason==='switch'?'原加成会下降':
      down==='spe'?'减速可留，先手控制另评估':'';
    const opts=(list,v)=>list.map(([k,name])=>'<option value="'+k+'"'+(k===v?' selected':'')+'>'+name+'</option>').join('');
    const status=draft?.get(index)||({'-1':'培育屋','-2':'地下通道','-3':'寄存'})[place]||(tr?.factory?'糖果工厂':place>0?'队伍':'');
    const title=(shiny?'★':'')+cn(id),checked=p?.checked;
    return '<div class="tasteRow'+(checked?' isPicked':'')+'" data-ix="'+index+'">'+
      '<label><input type="checkbox"'+(checked?' checked':'')+'><span><b>'+esc(title)+'</b><small>'+
      (PC_RANK[rank]||'未知')+' · Lv.'+(level??'?')+' · #'+(index+1)+(status?' · '+esc(status):'')+'</small></span></label>'+
      '<div>'+(down?now+'<small>嫌'+PC_FLAVOR[down]+' −20%</small>':'未解锁')+
      (special?'<small>专项建议 · '+PC_FLAVOR[special]+'</small>':'')+'</div>'+
      '<div class="tasteChoices"><select aria-label="目标属性">'+opts(Object.entries(PC_FLAVOR),stat)+'</select>'+
      '<select aria-label="目标加成">'+opts([[10,'约 10%'],[15,'约 15%'],[20,'满 20%']],goal)+'</select></div>'+
      '<div class="tasteCost">'+line+'<small>'+caution+'</small></div></div>';
  };
  const noHits=filter==='mines'&&!draft?.size?'请先到地下通道生成本轮矿队，已有借宠不计入自有队员。':'没有匹配的精灵。';
  put('tasteRows',hits.length?hits.slice(0,tasteLimit).map(draw).join(''):empty(noHits));
  more.hidden=hits.length<=tasteLimit;more.textContent='显示更多 · 共 '+hits.length+' 只';
  more.onclick=()=>{tasteLimit+=20;renderTaste()};
  $('tasteRows').onchange=e=>{
    const row=e.target.closest('.tasteRow');if(!row)return;
    const index=Number(row.dataset.ix),[stat,goal]=row.querySelectorAll('select');
    const checked=row.querySelector('input').checked;
    const p={index,checked,stat:stat.value,goal:Number(goal.value)};tastePlans.set(index,p);
    if((filter==='picked'&&!checked)||(solo&&e.target.tagName==='SELECT')){renderTaste();return}
    const hit=hits.find(h=>h.index===index);hit.p=p;
    const focus=row.querySelector('input')===e.target?0:e.target===stat?1:2;
    const template=document.createElement('template');template.innerHTML=draw(hit);
    const next=template.content.firstElementChild;row.replaceWith(next);
    next.querySelectorAll('input,select')[focus].focus({preventScroll:true});summary();
  };
  $('tasteQuery').oninput=()=>{tasteLimit=20;renderTaste()};
  $('tasteFilter').onchange=$('tasteShiny').onchange=$('tasteSingle').onchange=$('tasteQuery').oninput;
  $('tasteMode').onchange=()=>{
    for(const [i,p]of tastePlans)if(!p.checked)tastePlans.delete(i);
    tasteLimit=20;renderTaste();
  };
  $('tasteClear').onclick=()=>{tastePlans.clear();$('tasteFilter').value='all';renderTaste()};
}
