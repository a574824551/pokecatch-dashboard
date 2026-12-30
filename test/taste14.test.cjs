const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom');
const src=k=>fs.readFileSync(path.join(__dirname,'..','src',k),'utf8');
const js=['catalog','facts','training','daily','model','planner','taste'].map(k=>src(k+'.js')).join('\n');
const ctx={};vm.runInNewContext(js,ctx);
function save(){
  return {mons:[[103,58,4,1,1],[286,100,5,1,0],[598,100,4,1,0],[286,12,0,0,0]],
    training:{0:{down:'atk',up:{spd:9.0377},off:[]},1:{down:'spa',up:{atk:9.0377},off:[]}},
    daily:{blocks:{atk:13,def:0,spa:0,spd:24,spe:0,rainbow:1}},bp:2495};
}
test('口味规划按已有点数区分同味、转向、不可喂与未解锁',()=>{
  const s=save(),step=(i,k,n=20)=>ctx.tasteStep(s,i,k,n);
  assert.equal(step(0,'spd').need,16);assert.equal(step(0,'spd',15).need,6);
  assert.equal(step(0,'spa').need,25);assert.equal(step(0,'spa',15).need,15);
  assert.equal(step(0,'spd',10).need,0);
  assert.equal(step(0,'atk').reason,'blocked');assert.equal(step(2,'atk').reason,'new');
  s.training[1].up={atk:17.0377,def:1};
  assert.equal(step(1,'atk').need,8);assert.equal(step(1,'atk').mixed,true);
  s.training[1].up={atk:25};assert.equal(step(1,'atk').reason,'done');
  assert.equal(step(1,'__proto__'),null);
  s.training=null;assert.equal(step(2,'atk'),null);
});
test('同名个体独立，不重复扣库存，不提前算随机加项，保留未知的 BP 和库存',()=>{
  const s=save(),before=JSON.stringify(s);
  const plans=[{index:1,stat:'atk'},{index:1,stat:'atk'},{index:3,stat:'atk'},{index:2,stat:'spd'}];
  const b=ctx.tasteBudget(s,plans);
  assert.equal(b.count,3);assert.equal(b.draws,2);
  assert.equal(b.rows.find(k=>k.key==='atk').short,3);
  assert.equal(b.cost,210);assert.equal(b.left,2285);
  assert.equal(JSON.stringify(s),before);
  s.bp=null;assert.equal(ctx.tasteBudget(s,plans).left,null);
  s.daily=null;assert.equal(ctx.tasteBudget(s,plans).cost,null);
});
test('本轮矿队按摘要和个体索引定位，排除借宠和过期计划，单色筛选不改预算',()=>{
  const dom=new JSDOM(src('taste-panel.html'));
  const d=dom.window.document,by=id=>d.getElementById(id);
  const ui={document:d,$:by,put:(id,s)=>by(id).innerHTML=s,esc:x=>String(x),empty:x=>String(x),snap:save()};
  try{
    vm.runInNewContext(js,ui);
    const plan={picks:[{index:2,theme:'crystal',team:[{id:103,ix:0,loan:{}},{id:286,ix:1},{id:286,ix:3}]}]};
    ui.snap.mines={resetAt:null};ui.setTasteDraft(ui.snap,plan);
    by('tasteFilter').value='mines';ui.renderTaste();
    const indices=()=>[...d.querySelectorAll('.tasteRow')].map(e=>e.dataset.ix);
    assert.deepEqual(indices(),['1','3']);assert.match(by('tasteRows').textContent,/2 号水晶/);
    d.querySelector('[data-ix="3"] input').click();by('tasteSingle').click();
    assert.deepEqual(indices(),['1']);assert.match(by('tasteTotal').textContent,/已选 1 只/);
    by('tasteSingle').click();ui.snap=save();ui.renderTaste();assert.deepEqual(indices(),[]);
    ui.setTasteDraft(ui.snap,plan);ui.snap.mines={resetAt:Date.now()-500};
    ui.renderTaste();assert.deepEqual(indices(),[]);
  }finally{dom.window.close()}
});
test('筛选、切换建议与修改 BP 均保留勾选。换档时不串到另一只精灵',()=>{
  const dom=new JSDOM(src('taste-panel.html'));
  const d=dom.window.document,by=id=>d.getElementById(id);
  const ui={document:d,$:by,put:(id,s)=>by(id).innerHTML=s,esc:x=>String(x),empty:x=>String(x),snap:null};
  try{
    vm.runInNewContext(js,ui);ui.renderTaste();assert.match(by('tasteRows').textContent,/导入/);
    ui.snap=save();ui.renderTaste();
    const edit=(e,v)=>{e.value=v;e.dispatchEvent(new dom.window.Event('change',{bubbles:true}))};
    edit(by('tasteMode'),'kyogre');assert.equal(by('tasteRows').querySelector('[data-ix="0"] select').value,'spd');
    by('tasteRows').querySelector('[data-ix="1"] input').click();assert.match(by('tasteTotal').textContent,/60 BP.*余 2435 BP/);
    by('tasteBP').value='10';by('tasteBP').oninput();assert.match(by('tasteTotal').textContent,/还差 50 BP/);
    edit(by('tasteFilter'),'picked');assert.equal(d.querySelectorAll('.tasteRow').length,1);
    edit(d.querySelector('.tasteRow select'),'spa');assert.match(by('tasteTotal').textContent,/重抽/);
    edit(by('tasteMode'),'white');assert.equal(d.querySelector('.tasteRow select').value,'spa');
    ui.snap=save();ui.snap.mons.reverse();ui.renderTaste();assert.equal(d.querySelectorAll('.tasteRow').length,0);
    edit(by('tasteFilter'),'all');ui.snap={mons:[],bp:null};ui.renderTaste();assert.match(by('tasteRows').textContent,/缺少/);
  }finally{dom.window.close()}
});
