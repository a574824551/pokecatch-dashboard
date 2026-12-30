const xr={shiny:true,all:[],rows:[],snap:null,day:-1,asc:false,stamp:'',max:1};
const xrOwned=r=>r.owned?'持有 ×'+r.owned:r.registered?'已登记':'未开';
const xrIV=r=>r.ivHigh==null?'—':exValue(r.ivLow)+(exValue(r.ivLow)!==exValue(r.ivHigh)?'–'+exValue(r.ivHigh):'');
const xrDiff=r=>r.best?r.best.score-r.scores[0]:null;
const xrField=(r,k)=>k==='number'?r.number:k==='high'?r.high:k==='baby'?r.baby?.score:k==='iv'?r.ivHigh:k==='gain'?xrDiff(r):k==='evo'?(xr.tierUp?r.upgrade:r.best)?.score:r.scores[k];
function xrColumns(){
  return [['number','图鉴 / 名称'],['','稀有度'],['0','今天'],...(xr.iv?[['iv','我的分']]:[]),...(xr.snap?[['high','高需求']]:[]),
    ...(xr.shiny?[['1','18 天后'],['2','36 天后'],['3','长期']]:[]),['evo',xr.tierUp?'升档后最高':'进化后最高'],['baby','子代']];
}
function xrCompare(a,b,k,asc){
  const x=xrField(a,k),y=xrField(b,k);
  return (x==null)-(y==null)||(x!=null&&y!=null?(asc?x-y:y-x):0)||a.number-b.number||a.id-b.id;
}
function renderExScores(){
  const s=exUsable(),now=Date.now(),day=Math.floor(now/86400000),star=xr.shiny;
  $('xrStar').setAttribute('aria-pressed',String(star));$('xrPlain').setAttribute('aria-pressed',String(!star));
  if(xr.snap===s&&xr.day===day&&xr.color===star)return;
  xr.snap=s;xr.day=day;xr.color=star;
  xr.all=exScoreRows(s,star,now);
  xr.iv=xr.all.some(r=>r.ivCount>0);
  xr.max=Math.max(1,...xr.all.map(r=>r.scores[0]));
  for(const [id,keys,disable] of [['xrScope',['own','missing','hatch','family'],!s],['xrSort',['high'],!s],['xrSort',['iv'],!xr.iv],['xrSort',['1','2','3'],!star]]){
    for(const opt of $(id).options)if(keys.includes(opt.value))opt.disabled=disable;
    if(disable&&keys.includes(val(id))){$(id).selectedIndex=0;xr.asc=false}
  }
  $('xrNote').textContent=(star?'今天卡洛斯异色热度 ×'+exValue(exKalos(now))+'。':'普通色无卡洛斯热度加成。')+
    (s?' 高需求按今天的中性分计算，分母为同档未开形态。'+(xr.iv?'我的分按已知个体值计算。':'摘要没有该颜色的个体值，按中性值估算。'):' 导入摘要可查持有、个体评分和高需求数量。');
  xrDraw(false);
}
function xrVisible(rows,q){
  const terms=q.split(/[\s,，、\/]+/).map(exStrip).filter(Boolean),scope=val('xrScope'),region=val('xrRegion');
  const match=r=>terms.some(word=>exMatch(r.id,word));
  const related=terms.length&&$('xrFamily').checked?new Set(rows.filter(match).map(r=>r.root)):null;
  return rows.filter(r=>(region===''||r.region===+region)&&
    (!terms.length||(related?related.has(r.root):match(r)))&&
    (scope===''||scope==='own'&&r.owned||scope==='missing'&&!r.registered||scope==='hatch'&&r.canHatch||
     scope==='family'&&!r.family||scope==='gain'&&xrDiff(r)>0||
     scope==='tier'&&r.upgrade));
}
function xrDraw(reset=true){
  const tier=val('xrTier'),k=val('xrSort'),s=xr.snap;
  xr.tierUp=val('xrScope')==='tier';
  const matches=xrVisible(xr.all,val('xrQ'));
  const top=[2,1,0].map(g=>{
    const best=matches.filter(r=>r.grade===g).sort((a,b)=>xrCompare(a,b,'0',false));
    const txt=best.slice(0,3).map(r=>'<span>'+esc(cn(r.id))+' <b>'+exValue(r.scores[0])+'</b></span>').join('');
    return '<button data-xr-tier="'+g+'" aria-pressed="'+(tier===String(g))+'"><strong>'+EX_GRADES[g]+' <small>'+best.length+'</small></strong><div>'+(txt||'—')+'</div></button>';
  });
  put('xrLeaders',top.join(''));
  const rows=xr.rows=matches.filter(r=>tier===''||r.grade===+tier).sort((a,b)=>xrCompare(a,b,k,xr.asc));
  const cols=xrColumns();
  put('xrHead','<tr>'+cols.map(([field,name])=>'<th scope="col"'+(field===k?' aria-sort="'+(xr.asc?'ascending':'descending')+'"':'')+'>'+
    (field?'<button data-xr-field="'+field+'">'+name+(field===k?xr.asc?' ↑':' ↓':'')+'</button>':name)+'</th>').join('')+'</tr>');
  $('xrCount').textContent=rows.length+' / '+xr.all.length+' 个可指定形态'+(s?' · 持有 '+rows.filter(r=>r.owned).length+' 种 · 未开 '+rows.filter(r=>!r.registered).length+' 种':'')+
    ' · 按'+$('xrSort').selectedOptions[0].textContent+(xr.asc?'升序':'降序')+' · 点击名称查换法';
  const line=(o,r)=>o?esc(cn(o.id))+' <b>'+exValue(o.score)+'</b>'+(o.grade!==r.grade?' <small>'+EX_GRADES[o.grade]+'</small>':''):'—';
  const body=rows.map(r=>{
    const name='<button class="link" data-xr-id="'+r.id+'"><small>'+String(r.number).padStart(3,'0')+'</small>'+esc(cn(r.id))+'</button>';
    const state=s?'<small class="xrState'+(r.owned?' mine':'')+'">'+xrOwned(r)+'</small>':'';
    const info='<td>'+name+state+(r.quest?'<small class="xrAlert">任务</small>':'')+'</td><td><span class="xrG'+r.grade+'">'+EX_GRADES[r.grade]+'</span></td>';
    const today='<td><div class="xrBar"><b>'+exValue(r.scores[0])+'</b><progress value="'+r.scores[0]+'" max="'+xr.max+'"></progress></div></td>';
    const personal=s?(xr.iv?'<td>'+xrIV(r)+'</td>':'')+'<td><b>'+r.high+'</b><small> / '+r.total+'</small></td>':'';
    const later=xr.shiny?r.scores.slice(1).map((x,i)=>'<td'+(k===String(i+1)?' class="xrOn"':'')+'>'+exValue(x)+'</td>').join(''):'';
    const evo=xr.tierUp?r.upgrade:r.best,d=evo?evo.score-r.scores[0]:null;
    return '<tr>'+info+today+personal+later+'<td>'+line(evo,r)+(d>0?' <small class="xrUp">+'+exValue(d)+'</small>':'')+'</td><td>'+line(r.baby,r)+'</td></tr>';
  });
  put('xrBody',body.join(''));
  $('xrExport').disabled=!rows.length;$('xrEmpty').hidden=!!rows.length;
  if(reset){$('xrScroll').scrollTop=0;$('xrScroll').scrollLeft=0}
}
function xrCSV(){
  const star=xr.shiny;
  const lines=[['图鉴编号','形态编号','名称','颜色','地区','稀有度','今日分','18天后','36天后','长期分','持有数','已登记','我的最低分','我的最高分','高需求数','同档未开',xr.tierUp?'升档后最高形态':'进化后最高形态','进化后档位','进化后评分','初始子代','子代档位','子代评分','任务条件']];
  const part=x=>x?[cn(x.id),EX_GRADES[x.grade],exValue(x.score)]:['','',''];
  for(const r of xr.rows)lines.push([r.number,r.id,cn(r.id),star?'异色':'普通色',REG[r.region],EX_GRADES[r.grade],...r.scores.map(exValue),
    xr.snap?r.owned:'',xr.snap?(r.registered?'是':'否'):'',r.ivLow==null?'':exValue(r.ivLow),r.ivHigh==null?'':exValue(r.ivHigh),
    r.high??'',r.total??'',...part(xr.tierUp?r.upgrade:r.best),...part(r.baby),r.quest]);
  return '\ufeff'+lines.map(line=>line.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n');
}
function setupExScores(){
  for(const [i,region] of REG.entries())$('xrRegion').add(new Option(region,i));
  const jump=p=>{show(p);$('scores').closest('main').querySelector('nav').scrollIntoView?.({block:'start'})};
  $('xrShortcut').onclick=()=>jump('scores');
  $('xrParents').onclick=()=>{ep.active=true;jump('exchange')};
  for(const id of ['xrStar','xrPlain'])$(id).onclick=()=>{
    if(xr.shiny===(id==='xrStar'))return;
    xr.shiny=id==='xrStar';renderExScores();$('xrScroll').scrollTop=0;
  };
  $('xrQ').oninput=()=>xrDraw();
  for(const id of ['xrScope','xrRegion','xrTier','xrFamily','xrSort'])$(id).onchange=()=>{
    if(id==='xrSort')xr.asc=val(id)==='number';xrDraw();
  };
  $('xrReset').onclick=()=>{
    for(const id of ['xrScope','xrRegion','xrTier','xrSort'])$(id).selectedIndex=0;
    $('xrQ').value='';$('xrFamily').checked=false;xr.asc=false;xrDraw();
  };
  $('xrSection').addEventListener('click',e=>{
    const b=e.target.closest?.('button');if(!b)return;
    if(b.dataset.xrField){
      const key=b.dataset.xrField;xr.asc=key===val('xrSort')?!xr.asc:key==='number';
      $('xrSort').value=key;const left=$('xrScroll').scrollLeft;xrDraw();$('xrScroll').scrollLeft=left;
    }
    if(b.dataset.xrTier){$('xrTier').value=val('xrTier')===b.dataset.xrTier?'':b.dataset.xrTier;xrDraw()}
    if(b.dataset.xrId){ep.active=false;exUI.shiny=xr.shiny;exChoose(+b.dataset.xrId);jump('exchange')}
  });
  $('xrExport').onclick=()=>{
    const a=document.createElement('a');a.download='PokeCatch-'+(xr.shiny?'异色':'普通色')+'评分-'+new Date().toISOString().slice(0,10)+'.csv';
    a.href=URL.createObjectURL(new Blob([xrCSV()],{type:'text/csv;charset=utf-8'}));
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000);
  };
}
