const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const capture=new vm.Script(read('Chrome扩展/read.js'));
const model={};
vm.runInNewContext(['catalog','facts','sched','training','daily','elite','model','planner','dispatch'].map(f=>read('src/'+f+'.js')).join('\n')+'\nconst PC_MOVE_KEYS=new Set(PC_MOVE_LIST);',model);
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
  assert.equal(preserved.eggPlan,null);assert.deepEqual(preserved.eggNext,[75,376]);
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
    assert.equal(el('intro').hidden,false);assert.match(el('eggForecast').textContent,/1\.3/);assert.equal(el('eggDetail').hidden,true);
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
