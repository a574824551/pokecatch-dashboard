const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const capture=new vm.Script(read('Chrome扩展/read.js'));
const model={};
vm.runInNewContext(['breeding','catalog','facts','sched','training','daily','elite','model','hunt','planner','pit-data','pit-sim','dispatch'].map(f=>read('src/'+f+'.js')).join('\n')+'\nconst PC_MOVE_KEYS=new Set(PC_MOVE_LIST);',model);
const plain=x=>JSON.parse(JSON.stringify(x));
const family=(...ids)=>ids.map(id=>({mon:{id,shiny:id!==132}}));
// Synthetic regression case. The first natural hit is at 75, with a berry hit at 74.
function sample(pension={},other={}){
  return {fmt:2,trainer:{since:123,id:'synthetic1'},mz:{m:[]},adv:{},dex:{},
    items:{'belue-berry':3,'starf-berry':91},
    pension:{laid:3102,mons:family(132,376,437,365),eggs:[{id:374,k:3101,sp:2}],...pension},...other};
}
const ctx=f=>({location:{origin:'https://pokecatch-online.app'},localStorage:{getItem:()=>JSON.stringify(f)}});
const get=(...args)=>plain(capture.runInNewContext(ctx(sample(...args))).result);
test('the 75th natural egg is included, only incremental hits need berries, and 100 remains accessible',()=>{
  const s=get(),p=s.eggPlan;
  assert.deepEqual(s.eggNext,[75,376]);assert.deepEqual(p.natural,s.eggNext);assert.deepEqual(p.boosted,[1,376]);
  assert.equal(p.stock,3);assert.equal(p.queued,0);assert.equal(p.rows.length,100);
  assert.deepEqual(p.rows[73],[2,436,1]);assert.deepEqual(p.rows[74],[1,374,2]);
  assert.deepEqual(plain(model.eggAdvice(s).feed.map(x=>x.no)),[1,2,14,74]);
  assert.equal(model.eggAdvice(s).shortage,1);
  assert.deepEqual(plain(model.eggAdvice(s,100).feed.map(x=>x.no)),[1,2,14,74,95]);
  assert.match(model.report(s,null),/前 75 颗建议补喂 .*74 ★青铜钟→铜镜怪/);
  assert.deepEqual(plain(model.validCopy(model.validCopy(s))).eggPlan,p);
  assert.doesNotMatch(JSON.stringify(s),/synthetic|trainer|seed|roll|\.shiny/);
});
test('a queue affects only the next new parent eggs and never changes the draw order',()=>{
  const a=get(),b=get({bx:1}),c=get({bx:4}),d=get({laid:3103,bx:3});
  assert.deepEqual(b.eggNext,[1,376]);assert.deepEqual(b.eggPlan.rows,a.eggPlan.rows);
  assert.deepEqual(plain(model.eggAdvice(b).feed.map(x=>x.no)),[2,14,74]);
  assert.deepEqual(plain(model.eggAdvice(c).feed.map(x=>x.no)),[14,74]);
  assert.deepEqual(c.eggPlan.rows.slice(1),d.eggPlan.rows.slice(0,99));
  assert.deepEqual(get({eggs:[]}).eggPlan,a.eggPlan);
  assert.deepEqual(get({laid:3101,bx:4,wait:[{id:636}]}).eggPlan.rows,c.eggPlan.rows);
  assert.deepEqual(get({laid:undefined},{stats:{hatched:3101}}).eggPlan.rows,a.eggPlan.rows);
  const next=get({laid:3176,bx:1});assert.equal(next.eggPlan.rows[0][2],2);
  assert.equal(model.eggAdvice(next).rows[0].need,false);
});
test('server flags override saved colors, old summaries stay readable, invalid inputs never become instructions',()=>{
  const s=get({eggs:[{id:374,so:0,shiny:true},{id:436,so:1},{id:363,shiny:false}]});
  assert.deepEqual(s.eggs,[[374,false,true],[436,true,true],[363,false,true]]);
  const preserved=plain(model.validCopy({...s,eggPlan:undefined}));
  assert.equal(preserved.eggPlan,null);assert.equal(preserved.eggNext,null);
  assert.match(model.report(preserved,null),/旧摘要没有逐蛋记录/);
  assert.equal(get({mons:family(376)}).eggPlan.reason,'ditto');
  assert.equal(get({mons:family(132,707,150,474,17201,442,47901)}).eggPlan.reason,'parent');
  assert.equal(get({},{trainer:null}).eggPlan.reason,'counter');
  assert.equal(get({bx:5}).eggPlan.reason,'counter');
  s.eggPlan.rows[0]=[1,'<img>',1];
  assert.equal(model.validCopy(s).eggPlan,null);
  assert.equal(model.validCopy({...s,eggNext:['<img>',1,2]}).eggNext,null);
});
test('actual selected parent determines the threshold, family and exceptions',()=>{
  const a=get(),swapped=get({mons:family(132,437,376,365)});
  assert.deepEqual(swapped.eggNext,[75,437]);
  const plainParents=family(132,376,437,365);plainParents[1].mon.shiny=false;
  assert.equal(get({mons:plainParents}).eggPlan.rows[0][2],0);
  assert.equal(get({mons:family(132,73761)}).eggPlan.rows[0][1],374);
  assert.equal(get({mons:family(132,490)}).eggPlan.rows[0][1],489);
  const quest=get({mons:family(132,47901)},{adv:{gifts:{'rotom-tv':1,'rotom-heat':1}}});
  assert.equal(quest.eggPlan.reason,null);
  assert.deepEqual(get({mons:family(132,376,437,365,531)},{adv:{badges:['Maître Kalos']}}).eggPlan.rows,a.eggPlan.rows);
  const block=family(132,376,437,365,6);block[4].mon.noEgg=true;
  assert.deepEqual(get({mons:block}).eggPlan.rows,a.eggPlan.rows);
});
test('strict threshold comparisons for shiny and normal parents',()=>{
  const scope={};vm.runInNewContext(read('src/breeding.js')+'\n'+read('src/nursery.js'),scope);
  for(const shiny of [true,false]){
    const s=sample({mons:family(132,376),eggs:[]}),out={eggs:[]},rate=shiny?1/16:1/512;
    s.pension.mons[1].mon.shiny=shiny;
    scope.readNursery(s,out,(_,i,lane)=>lane?0:[rate*2,rate,rate*.5][i-3102]??.6);
    assert.deepEqual(plain(out.eggPlan.rows.slice(0,3).map(r=>r[2])),[0,1,2]);
    assert.equal(out.eggPlan.natural[0],3);assert.equal(out.eggPlan.boosted[0],2);
  }
});
test('the bookmark, extension, old-summary upgrade and UI filters agree',async()=>{
  const html=read('挂机看板.html'),link=decodeURIComponent(html.match(/href="javascript:([^"]+)"/)[1]);
  let blob;
  vm.runInNewContext(link,{...ctx(sample()),Blob,URL:{createObjectURL(b){blob=b;return 'blob:nursery'}},document:{createElement(){return {click(){}}}},setTimeout(){}});
  const s=JSON.parse(await blob.text());assert.deepEqual(s.eggPlan,get().eggPlan);
  const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e));
  const w=new JSDOM(html,{url:'file:///dashboard.html',runScripts:'dangerously',virtualConsole:vc}).window;
  const el=id=>w.document.getElementById(id);
  try{
    w.accept({...s,eggPlan:undefined});el('openNursery').click();
    assert.equal(el('intro').hidden,false);assert.match(el('eggForecast').textContent,/2\.1/);assert.equal(el('eggDetail').hidden,true);
    w.accept(s);assert.equal(el('eggRows').children.length,5);
    assert.match(el('eggAction').textContent,/第 1、2、14、74 颗/);assert.match(el('eggRows').textContent,/第 75 颗.*自然闪不用喂/);
    el('eggFilter').value='feed';el('eggFilter').dispatchEvent(new w.Event('change'));
    assert.equal(el('eggRows').children.length,4);
    el('eggRange').value='100';el('eggRange').dispatchEvent(new w.Event('change'));
    assert.equal(el('eggRows').children.length,5);
    el('eggFilter').value='all';el('eggFilter').dispatchEvent(new w.Event('change'));
    assert.equal(el('eggRows').children.length,100);
    w.accept(get({bx:4}));assert.match(el('eggRows').textContent,/已覆盖，别补喂/);
    w.accept(get({mons:[]}));assert.equal(el('eggRows').children.length,0);assert.deepEqual(errors,[]);
  }finally{w.close()}
});

test('Manaphy uses the explicit saved result, never the ordinary egg roll',()=>{
  const s=get({eggs:[{id:490,so:1},{id:490,shiny:true,so:0}]},{tower:{best:{floor:36},top:160}});
  assert.deepEqual(s.eggs,[[490,false,true],[490,true,true]]);
  assert.equal(s.tower,160);
});

test('刺刺耳只看独立形态位，命中可以超过 100 颗，提前换目标槽不改变序号',()=>{
  const scope={};vm.runInNewContext(read('src/breeding.js')+'\n'+read('src/nursery.js'),scope);
  const run=(ids,delta={})=>{
    const out={eggs:[]};
    const roll=(_,k,lane)=>lane===2?(k===3102?.01:[3103,3203,3257,3299].includes(k)?.00999:.7):
      lane===1?(k===3103?.05:.99):.9;
    scope.readNursery(sample({mons:family(...ids),eggs:[],...delta}),out,roll);
    return plain(out.eggPlan);
  };
  const off=run([132,445,6,74481]);
  assert.deepEqual(off.spiky,{active:false,windows:[[2,1],[102,3],[156,3]],current:null});
  const active=run([132,445,6,26]);
  assert.deepEqual(active.spiky.current,[102,3]);
  assert.ok(active.rows.every(row=>row[1]!==17201));
  const on=run([132,25,6,74481],{bx:4});
  assert.deepEqual(on.spiky.current,[2,1]);assert.deepEqual(on.rows[1],[1,17201,0]);
  assert.deepEqual(run([132,26]).rows[1],[1,17201,0]);
  assert.equal(run([132,172]).spiky.current,null);
  assert.equal(run([132,25],{laid:3103}).spiky.current[0],1);
  assert.equal(run([132,25],{wait:[{id:636}]}).spiky.current[0],1);
  assert.equal(run([132,25],{eggs:[{id:447,so:1}]}).spiky.current[0],2);
  assert.deepEqual(run([25]).spiky.windows[0],[2,null]);
  assert.deepEqual(run([132]).spiky.windows[0],[2,null]);
  assert.equal(run([132,25],{laid:3104}).spiky.current[0],100);
  assert.equal(run([132,25],{laid:3300}).spiky.windows.length,0);
});
test('新版摘要只存刺刺耳预测结果，导回两次一致，混入无效位置不影响闪蛋',()=>{
  const a=get({mons:family(132,445,6,74481),laid:217});
  assert.equal(a.extractVersion,21);
  const {windows}=a.eggPlan.spiky;
  assert.ok(windows.length===3&&windows[0][0]>100);
  const [n,slot]=windows[0],parents=family(132,445,6,74481);
  parents[slot].mon.id=25; parents[slot].mon.shiny=false;
  const b=get({mons:parents,laid:217});
  assert.deepEqual(b.eggPlan.spiky.current,windows[0]);
  const c=get({mons:parents,laid:217+n-1});
  assert.deepEqual(c.eggPlan.spiky.current,[1,slot]);assert.equal(c.eggPlan.rows[0][1],17201);
  assert.ok(model.spikyAdvice(c).title.includes('#'+(217+n)));
  assert.match(model.report(c,null),/刺刺耳皮丘 · 最早第 1 颗/);
  assert.doesNotMatch(JSON.stringify(c),/synthetic|trainer|seed|roll|\.shiny/);
  for(const o of [a,b,c,get({mons:family(132)}),get({mons:family(25)})]){
    assert.deepEqual(plain(model.validCopy(model.validCopy(o))).eggPlan,o.eggPlan);
  }
  for(const windows of [[[0,1]],[[6001,2]],[[5,0]],[[5,-1]],[[3,1],[3,1]],[[2,'<img>']],[[5,1,55]],null]){
    const bad=structuredClone(a);bad.eggPlan.spiky.windows=windows;
    const out=model.validCopy(bad);assert.equal(out.eggPlan.spiky,undefined);assert.equal(out.eggPlan.rows.length,100);
  }
  assert.equal(get({},{trainer:null}).eggPlan.spiky,undefined);
  const old=structuredClone(c);delete old.eggPlan.spiky;
  assert.match(model.spikyAdvice(model.validCopy(old)).title,/现阵容预计第 1 颗/);
  assert.match(model.spikyAdvice(get({eggs:[{id:17201,so:0}]})).status,/孵化器里已有 1 颗/);
});
test('看板在没有电鼠亲本时也显示可换位置，缺记录时提示更新，逐蛋表不把形态当出闪',()=>{
  const html=read('挂机看板.html');
  const w=new JSDOM(html,{url:'file:///dashboard.html',runScripts:'dangerously'}).window;
  const el=id=>w.document.getElementById(id);
  try{
    const a=get({mons:family(132,445,6,74481),laid:217});
    const [n,slot]=a.eggPlan.spiky.windows[0];
    w.accept(a);assert.match(el('eggs').textContent,/刺刺耳皮丘/);el('openNursery').click();
    assert.match(el('spiky').textContent,/原阵容不会出/);
    assert.ok(el('spiky').textContent.includes('先产 '+(n-1)+' 颗'));
    // In this save slot 0 is the helper. Guest positions start at 1.
    assert.ok(el('spiky').textContent.includes('第 '+slot+' 个寄放位'));
    w.accept(get({mons:family(132,445,6,74481),laid:217+n-1}));
    el('eggFilter').value='spiky';el('eggFilter').dispatchEvent(new w.Event('change'));
    assert.match(el('eggRows').textContent,/第 1 颗.*需换亲本/);
    w.accept(get({mons:family(132,25),laid:217+n-1}));
    assert.match(el('eggRows').textContent,/刺刺耳皮丘.*保持阵容/);
    assert.match(el('spiky').textContent,/维持现阵容预计第 1 颗/);
    w.accept(get({mons:family(132),laid:217+n-1}));
    assert.equal(el('eggDetail').hidden,true);assert.match(el('spiky').textContent,/最早第 1 颗/);
    delete a.eggPlan.spiky;a.extractVersion=14;w.accept(a);
    assert.equal(el('intro').hidden,false);assert.match(el('spiky').textContent,/2\.1 版/);
    assert.equal(el('spiky').querySelectorAll('.spikyList').length,0);
  }finally{w.close()}
});
