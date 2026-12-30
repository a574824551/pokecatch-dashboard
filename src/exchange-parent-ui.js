const ep={active:false,k:0,limit:8,open:null,plan:null,s:null,day:0};
const epWhen=['今天','18 天后','36 天后','长期'];
const epName=i=>esc(cn(i));
const epHeatAt=t=>t===null?1:exKalos(t);
function renderParentPicks(){
  $('epPage').hidden=!ep.active;$('epOriginal').hidden=ep.active;
  $('epDiscover').setAttribute('aria-pressed',String(ep.active));
  $('epDirect').setAttribute('aria-pressed',String(!ep.active));
  const s=exUsable();
  if(ep.s!==s){
    ep.s=s;ep.plan=null;ep.open=null;ep.limit=8;
    $('epSearch').value='';$('epReady').checked=false;$('epTier').value='';
    for(const key of ['epCount','epOverview','epRank','epHeat'])put(key,'');
  }
  $('epHint').textContent=ep.active?'只看尚未持有的异色家族，按子代的交换价值挑选。':'挑一只没养过的闪光亲本，看看它的子代能换到哪些新图鉴。';
  if(!ep.active)return false;
  $('epEmpty').hidden=!!s;$('epData').hidden=!s;
  if(!s)return true;
  const now=Date.now(),day=Math.floor(now/86400000),merge=val('epCountMode')==='dex';
  if(!ep.plan||ep.day!==day||ep.plan.merge!==merge){
    ep.day=day;ep.plan=exParentPlan(s,now,merge);
  }
  const p=ep.plan,k=ep.k;
  for(const b of $('epTime').querySelectorAll('button'))b.setAttribute('aria-pressed',String(+b.dataset.epTime===k));
  $('epHeat').textContent='卡洛斯热度 ×'+exValue(epHeatAt(p.times[k]))+' · 按'+epWhen[k]+'的热度算子代和目标，换入亲本按今天报价。'+
    (s.trade?.split?' 地区尚未联通，换入前请核对所在地区。':!s.trade?' 旧摘要按中性个体值估算，送出前请核对收藏。':'');
  put('epOverview',[2,1,0].map(g=>{
    const base=p.base[g][k],best=p.rows.filter(row=>row.grade===g&&row.demand).sort(exParentOrder(k))[0];
    const stat=best?.stats[k],total=p.pools[g].length;
    const next=best?.stats.findIndex((x,j)=>j>k&&x.gain>0)??-1;
    const title=!total?'无可统计目标':!best?'暂无换入路线':stat.gain?'优先换 '+epName(best.parent):next>=0?'可预备 '+epName(best.parent):'暂时不用补';
    const hint=!total?'没有符合条件的未开目标':!best?'可查看该档缺少的家族':stat.gain?
      '孵 '+epName(best.root)+'，额外覆盖 '+stat.gain+' 个':next>=0?epWhen[next]+'可多覆盖 '+best.stats[next].gain+' 个':'候选子代没有额外覆盖';
    return '<button class="epTile" data-ep-tier="'+g+'"><small>'+EX_GRADES[g]+'子代 · 已能高需求换 '+base.ids.size+' / '+total+'</small><strong>'+title+'</strong><span>'+hint+' →</span></button>';
  }).join(''));
  epList();return true;
}
function epList(){
  const p=ep.plan;if(!p)return;
  const k=ep.k,tier=val('epTier'),q=exStrip(val('epSearch')),ready=$('epReady').checked;
  for(const b of $('epOverview').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.epTier===tier));
  const rows=p.rows.filter(r=>(tier===''||r.grade===+tier)&&(!ready||r.source)&&
    (!q||exMatch(r.root,q)||r.options.some(o=>exMatch(o.parent,q)))).sort(exParentOrder(k,val('epSort')));
  $('epCount').textContent='已排除 '+p.owned+' 个持有家族 · 符合 '+rows.length+' 个 · '+(p.merge?'同编号合并':'分形态统计')+'，额外覆盖与现有亲本比较。';
  if(!rows.length){
    put('epRank',empty(!p.rows.length?'目前没有需要补的可交换闪光家族。':'没有符合筛选的家族。换个名称或放宽筛选。'));return;
  }
  const first='<div class="epGrid epHead"><span>换入亲本 → 孵出子代</span><span>今天拿什么换亲本</span><span>'+epWhen[k]+'能高需求换的图鉴</span><span>高需求数量随热度变化</span></div>';
  const shown=rows.slice(0,ep.limit);
  put('epRank',first+shown.map(epRow).join('')+(shown.length<rows.length?'<button id="epMore" class="exMore">再看 '+Math.min(16,rows.length-shown.length)+' 个家族</button>':''));
}
function epGive(r){
  if(!r)return '';
  const u=r.unit,path=exNames(r,false),note=r.egg?
    ('用'+epName(u.id)+'孵'+(u.busy?' · '+esc(u.busy):'')+(u.eggDup?' · 留意重复':'') ):
    ('Lv.'+u.l+(u.copies>1?' · 重复个体':u.family>1?' · 同系有存量':' · <span class="epOnly">同系仅此一只</span>'));
  return '<div class="epOffer"><div><b>'+(r.egg?'孵 ':'')+path+'</b> '+exNeed(r.demand)+'</div><small>'+note+(r.path.length?' · 进化需 '+esc(exStage(r)):'')+'</small></div>';
}
function epRow(r){
  const k=ep.k,m=r.stats[k],open=ep.open===r.root;
  const cap=ep.plan.base[r.grade][k],extra=m.gain?'多覆盖 '+m.gain+' 个':'与已有覆盖重合';
  const hot=r.stats.map((x,i)=>'<div'+(i===k?' class="on"':'')+'><span>'+['今天','+18 天','+36 天','长期'][i]+'</span><b>'+x.high+'</b></div>').join('');
  const title=epName(r.parent)+(r.parent!==r.arrival?' → '+epName(r.arrival):'');
  const offer=epGive(r.source)+epGive(r.altEgg);
  return '<div class="epRow" id="epRow'+r.root+'"><div class="epGrid">'+
    '<div><button class="link epBuy" data-ep-want="'+r.parent+'">★ '+title+' ↗</button><small>'+EX_GRADES[r.tier]+' · 换入评分 '+exValue(r.price)+'</small>'+
    '<div class="epBaby">孵 <b>'+epName(r.root)+'</b></div><small>'+EX_GRADES[r.grade]+' · 子代评分 '+exValue(m.score)+(r.root===r.arrival?' · 注意重复':'')+'</small></div>'+
    '<div>'+(offer||'<small>没有合适的现有个体或孵蛋路线</small>')+'</div>'+
    '<div class="epMeter"><small class="epMobile">'+epWhen[k]+'高需求</small><strong>'+m.high+'</strong> / '+m.total+
    '<progress aria-label="高需求图鉴占比" max="'+(m.total||1)+'" value="'+m.high+'"></progress><small>'+(m.high?(m.gain?'<b>'+extra+'</b>':extra):'暂无高需求目标')+'</small>'+
    '<small>已有亲本覆盖 '+cap.ids.size+'</small></div>'+
    '<div><div class="epTrend">'+hot+'</div><button class="link epDetails" data-ep-detail="'+r.root+'" aria-controls="epInfo'+r.root+'" aria-expanded="'+open+'">'+(open?'收起详情 ↑':'看图鉴和换法 ↓')+'</button></div></div>'+
    '<div class="epInfo" id="epInfo'+r.root+'"'+(open?'':' hidden')+'>'+(open?epInfo(r):'')+'</div></div>';
}
function epInfo(r){
  const k=ep.k,m=r.stats[k],p=ep.plan;
  const price=(i,t)=>t===null?PC_EXCHANGE.shiny[i]:exScore(i,true,t);
  const existingGroup=p.base[r.grade][k];
  const intro='<b>同家族换法</b><small> · 点击亲本可比较全部送出路线。每次只选一种。</small>'+
    r.options.map(o=>'<div class="epOption"><button class="link" data-ep-want="'+o.parent+'">'+epName(o.parent)+' ↗</button>'+
      '<span>'+EX_GRADES[o.tier]+' '+exValue(o.price)+'</span><div>'+
      ([o.source,o.altEgg].filter(Boolean).map(x=>(x.egg?'孵 ':'')+exNames(x,false)+' '+exNeed(x.demand)).join('　')||'暂无合适路线')+'</div></div>').join('');
  const trend='<p>子代评分从今天到长期依次为 '+r.stats.map(x=>exValue(x.score)).join(' → ')+'。'+
    (existingGroup.leader?'现有同档子代中，'+epName(existingGroup.leader)+' 评分最高。':'当前没有可比较的同档亲本。')+
    (m.after<m.high?'若先换到推荐亲本，剩余高需求目标为 '+m.after+' 个。':'')+'</p>';
  const extra=new Set(m.extra),sorted=m.targets.slice().sort((a,b)=>price(b,p.times[k])-price(a,p.times[k])||a-b);
  const chips=(arr,cls)=>arr.map(id=>'<button class="'+cls+'" data-ep-want="'+id+'">'+epName(id)+'</button>').join('');
  return intro+trend+'<div class="epExtraTrend">比现有亲本多覆盖 '+r.stats.map(x=>x.gain).join(' → ')+' 个</div><div class="epCaption">'+epWhen[k]+' · 额外覆盖 '+m.gain+' 个</div>'+
    (m.gain?'<div class="epChips">'+chips(sorted.filter(i=>extra.has(i)),'epNew')+'</div>':'<small>这条路线没有新增高需求目标。</small>')+
    (m.high>m.gain?'<details class="exDetails"><summary>已能高需求换的 '+(m.high-m.gain)+' 个重合目标</summary><div class="epChips">'+chips(sorted.filter(i=>!extra.has(i)),'')+'</div></details>':'')+
    '<small>点击目标可查看当前库存能否换到。高需求按初始子代直接送出估算，仍需先孵出闪光。</small>';
}
function setupParentPicks(){
  function mode(on){
    ep.active=on;show('exchange');
    $('exchange').scrollIntoView?.({block:'start'});
  }
  $('epDiscover').onclick=()=>mode(true);
  $('epDirect').onclick=()=>mode(false);
  $('exNursery').addEventListener('click',e=>{
    const b=e.target.closest?.('[data-ep-go]');if(b)mode(b.dataset.epGo==='missing');
  });
  const reset=()=>{ep.limit=8;ep.open=null;epList()};
  $('epSearch').oninput=reset;
  for(const key of ['epTier','epSort','epReady'])$(key).onchange=reset;
  $('epCountMode').onchange=()=>{ep.limit=8;renderParentPicks()};
  $('epPage').addEventListener('click',e=>{
    const b=e.target.closest?.('button');if(!b)return;
    if(b.dataset.epTime!=null){ep.k=+b.dataset.epTime;renderParentPicks()}
    if(b.dataset.epTier!=null){
      $('epTier').value=val('epTier')===b.dataset.epTier?'':b.dataset.epTier;
      $('epSearch').value='';$('epReady').checked=false;reset();
    }
    if(b.id==='epMore'){ep.limit+=16;epList()}
    if(b.dataset.epDetail){
      const root=+b.dataset.epDetail;
      const close=ep.open===root;
      ep.open=close?null:root;
      epList();const row=$('epRow'+root);
      row?.querySelector('.epDetails')?.focus({preventScroll:true});
      row?.scrollIntoView?.({block:close?'nearest':'start'});
    }
    if(b.dataset.epWant){
      ep.active=false;exUI.shiny=true;$('exSort').value='value';exChoose(+b.dataset.epWant);
      $('exchange').scrollIntoView?.({block:'start'});
    }
  });
}
