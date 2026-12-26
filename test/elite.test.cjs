const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const pc={};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','src','elite.js'),'utf8'),pc);
const plain=x=>JSON.parse(JSON.stringify(x));
const sample=(over={})=>({
  adv:{badges:['Forêt','Maître Kalos','Maître'],unlocked:48},fmt:2,
  mz:{m:[['PRIVATE',484],['SELF',245],['f:FOO',382],['B',493],['C',64901],['D',490]]},
  dex:{484:1,245:1,382:1,493:1,64901:1,490:1,483:1,64602:1},
  pension:{mons:[{mon:{id:483,uid:'SECRET'}}]},
  under:{slots:[{mons:[{id:64602},{id:382,lent:true}]}]},
  eliteLeague:{
    kalos:{t:4,at:1700000000000,team:[{uid:'SECRET'}],gems:{1:'dragon',2:null,3:'SECRET',5:null}},
    kanto:{t:1,gems:{1:null}},unknown:{t:4,gems:{1:null}}
  },
  elite:{
    484:{t:4,r:{t:2,ats:{1:1700000000000}},got:{1:'gem',2:'gem',3:'frame'}},
    245:{t:4,r:{t:1},got:{1:'gem',2:'gem',3:'frame',4:'gem'}},
    382:{t:2,got:{1:'gem',2:'gem'}},
    73821:{r:{t:1},got:{1:'gem'}},
    99999:{t:2},493:{t:1},64901:{t:5},490:{t:4}
  },...over
});
test('elite league choices require an explicit pending value, with no future, missing or selected tier double-counted',()=>{
  const e=pc.readElite(sample());
  const kalos=e.leagues.find(l=>l.region==='kalos');
  assert.deepEqual(plain(kalos),{region:'kalos',tier:4,open:true,pending:[2],picked:[[1,'dragon']]});
  assert.deepEqual(plain(e.leagues.filter(l=>l.open).map(l=>l.region)),['kanto','johto','hoenn','kalos']);
  const w=pc.eliteSources(e,'water');
  assert.deepEqual(plain(w.pending),[{region:'kalos',tier:2}]);
  assert.deepEqual(plain(w.leagues),[{region:'kalos',tier:5}]);
  assert.equal(pc.eliteSources(e,'dragon').pending.length,2);
  assert.equal(pc.eliteSources(e,'ice').leagues.length,9);
  assert.equal(pc.eliteLeagueTypes('unova').length,5);
  assert.equal(pc.eliteLeagueTypes('unknown').length,0);
  const locked=pc.readElite(sample({adv:{badges:['Maître Kalos']},eliteLeague:{}}));
  assert.equal(pc.eliteSources(locked,'water').leagues.length,0);
  assert.equal(pc.eliteSources(locked,'water').bosses.length,0);
  assert.match(pc.eliteLines(e).join('\n'),/传说水 · 待选 卡洛斯Ⅱ · 联盟待首通 卡洛斯Ⅴ/);
});
test('regular and rotating elite tracks, strict ownership, transferred forms, historical reward reset and time gates',()=>{
  const e=pc.readElite(sample());
  assert.deepEqual(plain(pc.eliteLimits()),{regular:60,mega:8});
  assert.deepEqual(plain(e.bosses.map(b=>b.id)),[245,382,483,484,64602,73821]);
  assert.equal(e.bosses.find(b=>b.id===382).eligible,false);
  assert.deepEqual(plain(pc.eliteSources(e,'water').bosses),[
    {id:245,tier:3,next:false},{id:484,tier:4,next:false}
  ]);
  const find=id=>pc.eliteRewards(e.bosses.find(b=>b.id===id));
  assert.deepEqual(plain(find(484)),[
    {tier:3,kind:'gem',type:'dragon',grade:3},
    {tier:4,kind:'gem',type:'water',grade:3},
    {tier:5,kind:'frame',type:null,grade:null}
  ]);
  assert.deepEqual(plain(find(245).map(r=>r.kind)),['repeat','gem','repeat','frame']);
  assert.equal(find(73821)[0].grade,4);
  assert.equal(pc.eliteWindow(484),'夜间');
  assert.equal(pc.eliteWindow(483),'白天');
  assert.equal(pc.eliteWindow(491),'新月夜');
  assert.equal(pc.eliteWindow(488),'满月夜');
  assert.equal(pc.eliteWindow(73821),'轮换团战');
  assert.equal(pc.eliteWindow(382),'');
  assert.equal(pc.eliteSources(e,'dragon').bosses[0].next,true);
  assert.deepEqual(plain(pc.eliteSources(e,'ice').bosses),[{id:64602,tier:3,next:false}]);
  assert.deepEqual(plain(pc.validElite(e)),plain(e));
  assert.doesNotMatch(JSON.stringify(e),/PRIVATE|SELF|SECRET|1700000000000|uid|team|ats/);
});
test('regular items and frames never count as legendary gems; mega frames and secondary types use a different schedule',()=>{
  const at=id=>pc.eliteRewards({id,tier:0,claimed:[]});
  for(const id of [487,720])assert.equal(at(id)[0].kind,'item');
  assert.deepEqual(plain(at(649).map(x=>x.kind)),['item','item','item','item','frame']);
  assert.deepEqual(plain(at(73831).map(x=>[x.kind,x.type,x.grade])),[
    ['gem','ground',4],['gem','ground',4],['frame',null,null],['gem','ground',4],['gem','fire',4]
  ]);
  assert.equal(at(643)[0].kind,'gem');
  assert.equal(at(64901).length,0);
  assert.deepEqual(plain(at(245).map(x=>x.type)),['water','water','water','water',null]);
  const withForms=pc.readElite(sample({link:{stash:{items:{auroraticket:1}}},fmt:undefined,mons:[{id:382}],dex:{382:1,386:1,38601:1,38602:1,38603:1}}));
  assert.deepEqual(plain(withForms.bosses.filter(b=>b.eligible).map(b=>b.id)),[382,386]);
});
test('elite import limits arrays, strips foreign fields and never promotes rotating battles into ordinary gem sources',()=>{
  assert.equal(pc.validElite(undefined),null);
  assert.match(pc.eliteLines(null)[0],/未读取/);
  const e=pc.validElite({leagues:[
    {region:'__proto__',tier:4},{region:'kalos',tier:1,open:true,pending:[1,2,3],picked:[[1,'water','SECRET']]},
    {region:'kalos',tier:2,pending:[1]},{region:'kanto',tier:8}
  ],bosses:[{id:73821,tier:2,eligible:true,mega:false,claimed:[5,5,-1,6]},{id:73821,tier:2},
    {id:11111,tier:2},{id:'382',tier:1},{id:484,tier:1,eligible:'SECRET',claimed:['SECRET']} ]});
  assert.deepEqual(plain(e.leagues),[{region:'kalos',tier:1,open:true,pending:[],picked:[[1,'water']]}]);
  assert.deepEqual(plain(e.bosses),[{id:73821,tier:2,eligible:false,mega:true,claimed:[5]},{id:484,tier:1,eligible:false,mega:false,claimed:[]}]);
  assert.equal(pc.eliteSources(e,'water').bosses.length,0);
  assert.doesNotMatch(JSON.stringify(e),/SECRET/);
});
