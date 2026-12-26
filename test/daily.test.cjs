const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const api={};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/daily.js'),'utf8'),api);
const clean=x=>JSON.parse(JSON.stringify(x));
const day='2026-12-26',time=Date.parse(day+'T00:58:00Z');
const read=(save,at=time)=>clean(api.readDaily(save,at));
const ghostIds=[92,93,94,200,429,302,353,354,355,356,477,292,425,426,478,479];
function save(){
  return {adv:{unlocked:101,badges:['Maître Hoenn','Maître Unys','Maître Kalos']},dex:Object.fromEntries(ghostIds.map(id=>[id,[1]])),
    fmt:2,mz:{m:[['hidden',716,100],['borrowed',717,100,0,0,0,0,{lent:true}]]},
    items:{soul:107,'zygarde-cell':60,'taste-spicy':50,'taste-sour':3,'taste-dry':17,'taste-bitter':2,'taste-sweet':1,'mystery-candy':5},
    link:{stash:{items:{soul:1,'zygarde-cell':40}}},under:{slots:[],geodes:[1,2,3,4,5],offer:{at:day+'/0',ids:['water:2','dragon:3','dragon:4']}},
    candy:{played:day,runs:2,run:{day}},bloc:{played:day,last:{day,boss:71,taste:'all'}},
    raids:{tried:{['kanto|'+day]:159,'hoenn|2026-12-25':55},pity:{kanto:{date:day,n:149},hoenn:{date:'2026-12-25',n:55}},
      done:{['johto|'+day]:time},doneBoss:{['johto|'+day]:214}}};
}
test('souls check all 16 dex flags and only the local bag, cells count both wallets and owned legends',()=>{
  const s=save(),d=read(s);
  assert.equal(d.souls,107);assert.equal(d.cells,100);
  assert.deepEqual(d.ghostMissing,[]);assert.deepEqual(d.cellMissing,[717]);
  s.under.slots=[{mons:[{id:717,lent:true}]}];
  assert.deepEqual(read(s).cellMissing,[717]);
  s.under.slots[0].mons[0].lent=false;
  assert.deepEqual(read(s).cellMissing,[]);
  s.under.slots=[];s.pension={mons:[{mon:{id:717}}]};delete s.dex[292];
  assert.deepEqual(read(s).cellMissing,[]);assert.deepEqual(read(s).ghostMissing,[292]);
  s.adv.gifts={spiritomb:1};s.dex[718]={caught:1};
  assert.ok(read(s).spiritDone&&read(s).zygardeDone);
  const legacy=read({mons:[{id:716},{id:717}],items:{},adv:{badges:[]},dex:{}});
  assert.deepEqual(legacy.cellMissing,[]);assert.equal(legacy.souls,0);assert.equal(legacy.cells,0);
});
test('daily usage is distinct from capture pity, and prior-day flags do not leak into today',()=>{
  const s=save(),d=read(s);
  assert.equal(d.weekend,true);assert.deepEqual(d.candy,{open:true,used:2,limit:2,left:0,active:true});
  assert.deepEqual(d.bloc,{open:true,used:1,limit:2,left:1,boss:71,taste:'all'});
  assert.deepEqual(d.blocks,{atk:50,def:3,spa:17,spd:2,spe:1,rainbow:5});
  assert.deepEqual(d.raids,[{region:'kanto',done:false,boss:null,tries:159,misses:149},
    {region:'johto',done:true,boss:214,tries:0,misses:0}]);
  assert.match(api.dailyLines(d).join('\n'),/下次捕获判定保底/);
  s.adv.event={date:day,reg:'kanto',id:107,raid:true};
  assert.equal(read(s).raids[0].boss,107);
  const fresh=read(s,d.resetAt);
  assert.deepEqual(fresh.raids,[]);assert.equal(fresh.bloc.left,2);assert.equal(fresh.bloc.boss,null);
  assert.equal(fresh.candy.used,0);assert.equal(fresh.candy.active,true);
});
test('unknown, locked, partially cleared, and extra daily runs stay distinguishable',()=>{
  const minimal=read({});assert.equal(minimal.bloc.left,null);assert.equal(minimal.candy.open,null);
  assert.equal(minimal.cells,null);assert.equal(minimal.souls,null);assert.equal(minimal.geodes,null);
  const s={adv:{badges:[],unlocked:82},items:{},dex:{}};
  assert.equal(read(s).bloc.open,false);assert.equal(read(s).bloc.left,null);
  s.adv.unlocked=83;s.adv.badges.push('Maître Hoenn');
  assert.equal(read(s).candy.left,1);assert.equal(read(s).bloc.left,1);
  s.adv.unlocked=101;assert.equal(read(s).candy.left,2);assert.equal(read(s).bloc.left,2);
  s.bloc={played:'2026-12-27',runs:1};assert.equal(read(s).bloc.left,null);
  s.candy={played:day,runs:'oops'};assert.equal(read(s).candy.used,null);assert.equal(read(s).candy.left,null);
});
test('Paris reset, geodes and current three-hour shop slot remain correct through both DST transitions',()=>{
  const s=save(),d=read(s);
  assert.deepEqual(d.geodes,[1,2,3,4,5]);
  assert.deepEqual(d.shop,{ends:Date.parse(day+'T02:00:00Z'),ids:['water:2','dragon:3']});
  assert.equal(d.resetAt,Date.parse(day+'T23:00:00Z'));assert.equal(read(s,d.shop.ends).shop,null);
  for(const [date,offset,hours,first] of [['2026-03-29','+01:00',23,2],['2026-10-25','+02:00',25,4]]){
    const at=Date.parse(date+'T00:00:00'+offset);
    s.under.offer.at=date+'/0';
    const value=read(s,at);assert.equal(value.resetAt,at+hours*3600000);
    assert.equal(value.shop.ends,at+first*3600000);
    assert.equal(read(s,value.shop.ends).shop,null);
  }
});
test('import keeps only whitelisted fields, validates types and reconstructs remaining runs',()=>{
  assert.equal(api.validDaily(null),null);assert.equal(api.validDaily({day:'2026-02-30',resetAt:10}),null);
  const d=read(save());assert.deepEqual(clean(api.validDaily(d)),d);
  const mark='fake-secret';
  d.blocks.raw=mark;d.cells=-10;d.geodes[0]=mark;d.bloc.taste=mark;d.candy.left=99;d.candy.run={uid:mark};
  d.shop.ids.push('water:2','dragon:4',mark,{});d.raids.push({region:mark,boss:mark});
  d.raids[0].trainer=mark;d.ghostMissing.push(mark,1);d.token=mark;
  const copy=clean(api.validDaily(d));
  assert.doesNotMatch(JSON.stringify(copy),/fake-secret|hidden|borrowed|trainer|token/);
  assert.equal(copy.cells,null);assert.equal(copy.bloc.taste,null);assert.equal(copy.candy.left,0);
  assert.deepEqual(copy.shop.ids,['water:2','dragon:3']);assert.deepEqual(copy.ghostMissing,[]);
});
