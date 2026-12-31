const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'../src',f+'.js'),'utf8');
const api=vm.runInNewContext(['breeding','nursery'].map(read).join('\n')+'\n;({readNursery,validNursery,nurseryFeed})');
const plain=v=>JSON.parse(JSON.stringify(v));
const guest=(id,shiny=false,rank=0)=>({mon:{id,shiny,rank,uid:'PRIVATE-member'},tag:'PRIVATE-field'});
const at=Date.UTC(2026,11,31,2);
const help=(id,rank=0,shiny=false)=>({...guest(id,shiny,rank),sup:1,at});
const draw=(kinds={})=>(name,k,l=0)=>kinds[name+':'+k+':'+l]??.8;
function project(mons,p={},roll=draw(),rest={}){
  const s={adv:{},items:{'belue-berry':12},pension:{supIn:1,pts:55000,mons,laid:40,...p},...rest};
  const before=JSON.stringify(s),out={eggs:[]};
  api.readNursery(s,out,roll);
  assert.equal(JSON.stringify(s),before);
  const result=plain(out);
  assert.deepEqual(plain(api.validNursery(result.nursery,result.parents,result.eggs,result.eggPlan)),result.nursery);
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE|trainer|\buid\b|nickname|seed|signature/);
  return result;
}
test('four guests and two helpers, rank-zero Chansey saves five minutes with a five percent second-egg chance',()=>{
  const s=project([guest(445,true),guest(6,true),guest(71301,true),guest(94,true),help(132),help(113)],{egg:3000});
  const p=s.nursery;
  assert.deepEqual([p.level,p.slots,p.nests,p.supportSlots,p.progressMs,p.layMinutes,p.hatchMinutes,p.twinPct,p.shinyMult],[8,4,4,2,3000,240,265,5,1]);
  assert.deepEqual(p.supports.map(r=>[r.slot,r.rank,r.until]),[[4,0,at+21600000],[5,0,at+21600000]]);
  assert.ok(s.eggPlan.rows.every(([slot,baby])=>slot===3&&baby===92));
  assert.equal(project([guest(132),guest(6,true)]).eggPlan.reason,'ditto');
  assert.equal(project([help(132),help(113)]).eggPlan.reason,'parent');
  assert.equal(project([guest(6),help(132),guest(445)],{pts:2500}).nursery.level,4);
  const a=project([guest(6),help(132)],{pts:0,open:{slots:4}});
  assert.equal(a.nursery.level,7);assert.equal(a.nursery.slots,4);
  assert.equal(project([guest(6),help(132,5)]).nursery.shinyMult,1);
  assert.equal(project([guest(6),help(132,5,true),help(494)]).nursery.shinyMult,1.3);
  assert.equal(project([guest(6),help(132),help(492,3)]).nursery.autoBerry,false);
  assert.equal(project([guest(6),help(132),help(492,4)]).nursery.autoBerry,true);
});
test('paired eggs use the same guest, advance twice and cannot be fed between births',()=>{
  const mons=[guest(6,true),guest(445,true),help(132),help(113,5)];
  const roll=draw({'egg:40:1':0,'egg:40:0':.7,'egg:41:0':.07,'egg:42:0':.03,
    'egg:41:2':0,'egg:42:2':.001,'two:40:0':.19999,'two:42:0':.2});
  const s=project(mons,{},roll);
  assert.deepEqual(s.eggPlan.rows.slice(0,3),[[0,4,0],[0,4,1],[1,443,2]]);
  assert.deepEqual(s.nursery.twins,[2]);assert.deepEqual(s.eggPlan.spiky.windows,[[3,1]]);
  assert.deepEqual(s.eggPlan.natural,[3,445]);assert.deepEqual(s.eggPlan.boosted,[2,6]);
  assert.deepEqual(plain(api.nurseryFeed(s)),[{no:1,count:2,targets:[2]}]);
  assert.deepEqual(plain(api.nurseryFeed(project(mons,{bx:1},roll))),[{no:1,count:1,targets:[2]}]);
  assert.deepEqual(plain(api.nurseryFeed(project(mons,{bx:2},roll))),[]);
  assert.deepEqual(project(mons,{bx:2},roll).eggNext,[2,6]);
  assert.deepEqual(plain(api.nurseryFeed(project(mons,{},draw({'two:40:0':0,'egg:40:0':.07,'egg:41:0':.07})))),[{no:1,count:2,targets:[1,2]}]);
  const sp=project([guest(25,true),help(132),help(242)],{},draw({'egg:40:2':.002,'two:40:0':0}));
  assert.equal(sp.eggPlan.rows[0][1],17201);assert.deepEqual(sp.nursery.twins,[]);
  assert.deepEqual(sp.eggPlan.spiky.current,[1,0]);
});
test('existing twins use their own flags and counters, inheriting only the saved parent modifier',()=>{
  const s=project([guest(445,true),help(132),help(440)],{eggs:[
    {id:443,sp:2,k:37,bx:1,sd:1.25,hatchAt:at,so:0,two:{k:38,uid:'PRIVATE-egg'}},
    {id:4,sp:2,k:39,bx:1,hatchAt:at+1000,two:{k:40}}]},
    draw({'egg:38:0':.07,'egg:39:0':.08,'egg:40:0':.08}));
  assert.deepEqual(s.eggs,[[443,false,true],[443,true,false],[4,true,false],[4,false,false]]);
  assert.deepEqual(s.nursery.eggs.map(e=>[e.slot,e.at,e.twin]),[[0,at,false],[1,at,true],[2,at+1000,false],[3,at+1000,true]]);
});
test('a second ordinary Ditto can be a guest; single-species plan checks unblocked box candidates',()=>{
  const roll=draw({'egg:40:0':.06,'egg:41:0':.003,'egg:42:0':.001,'two:40:0':0});
  const s=project([guest(132),help(132),help(113)],{},roll);
  assert.deepEqual(s.eggPlan.rows.slice(0,3),[[0,132,0],[0,132,1],[0,132,2]]);
  assert.deepEqual(s.nursery.dittoPlan,{eligible:true,natural:3,naturalTwin:false,boosted:2,boostedTwin:true});
  const box=project([guest(6,true),help(132),help(113)],{},roll,{fmt:2,mz:{m:[['PRIVATE-owner',132,73]]}});
  assert.deepEqual(box.nursery.dittoPlan,s.nursery.dittoPlan);
  assert.equal(box.eggPlan.natural[0],1);
  for(const unavailable of [{shiny:1},{noEgg:true},{lent:true}]){
    assert.equal(project([guest(6),help(132)],{},roll,{mons:[{id:132,...unavailable}]}).nursery.dittoPlan.eligible,false);
  }
  const shiny=project([guest(132),help(132,5,true)],{},draw({'egg:40:0':.0021,'egg:41:0':.004}));
  assert.deepEqual(shiny.eggPlan.rows.slice(0,2),[[0,132,2],[0,132,1]]);
  assert.equal(shiny.nursery.dittoPlan.natural,1);
});
test('nursery reimport rejects conflicting helpers, nested eggs, timing and feed projections',()=>{
  const s=project([guest(6,true),help(132),help(113)],{eggs:[{k:39,id:4,hatchAt:at}]});
  const check=n=>api.validNursery(n,s.parents,s.eggs,s.eggPlan);
  for(const delta of [{supports:[{slot:1,rank:6,until:null}]},{supports:[{slot:0,rank:0,until:null},...s.nursery.supports]},
    {twins:[1]},{twins:[2,3]},{twins:[0]},{twins:[999999]},{shinyMult:1.25},{twinPct:40},{hatchMinutes:2},
    {eggs:[{slot:0,at:at,twin:true}]},{progressMs:14400001},{dittoPlan:{...s.nursery.dittoPlan,natural:1}},
    {dittoPlan:{eligible:true,natural:6001,naturalTwin:false,boosted:3,boostedTwin:false}}]){
    assert.equal(check({...s.nursery,...delta}),null);
  }
  const raw=structuredClone(s.nursery);raw.private='PRIVATE';raw.supports[0].name='PRIVATE';raw.dittoPlan.uid='PRIVATE';
  assert.deepEqual(plain(check(raw)),s.nursery);
});
