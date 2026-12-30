const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=name=>fs.readFileSync(path.join(__dirname,'..','src',name+'.js'),'utf8');
const scope={};
vm.runInNewContext(['catalog','facts','training','daily','elite','model','hunt','mines','breeding',
  'nursery','hunt-read','exchange-read','capture'].map(source).join('\n')+
  '\nconst PC_MOVE_KEYS=new Set(Object.keys(PC_FACTS.moves)),PC_LABELS={};',scope);
const clean=x=>JSON.parse(JSON.stringify(x));
function capture(s){
  const before=clean(s),out=clean(scope.extractPC(s,Date.UTC(2026,11,1)));
  assert.deepEqual(clean(s),before);
  assert.doesNotMatch(JSON.stringify(out),/PRIVATE/);
  assert.deepEqual(clean(scope.validCopy(out)).trade,out.trade);
  return out;
}
test('exchange projection follows the filtered roster for compressed and plain layouts',()=>{
  const pack=(uid,id,data={})=>['PRIVATE-'+uid,id,80,0,null,null,0,data];
  const rows=[pack('a',4,{fav:true,ivs:{hp:31,atk:30,def:28,spa:23,spd:5,spe:2},nickname:'PRIVATE'}),
    pack('a',4,{noEgg:true}),pack('b',4,{ivs:[0,0,0,0,0,0],noEgg:1,hp:0}),
    pack('c',6,{lent:true}),['f:PRIVATE-d',7,90],pack('e',656,{ivs:{hp:30,atk:30}})];
  const fixture={adv:{},team:['PRIVATE-a','PRIVATE-b'],dex:{4:{n:2}},
    pension:{mons:[{mon:{id:132,level:100}},{mon:{id:537,uid:'PRIVATE-p',fav:1}}]},
    under:{slots:[{mons:[{uid:'PRIVATE-u',id:610,shiny:1}]}]},
    link:{stash:{mons:[{id:280,uid:'PRIVATE-z',noEgg:true}]}}};
  const packed=capture({...fixture,fmt:2,mz:{m:rows}});
  const plain=capture({...fixture,mons:rows.map(a=>({uid:a[0],id:a[1],level:a[2],...a[7]}))});
  assert.deepEqual(packed.trade,plain.trade);
  assert.deepEqual(packed.trade,{iv:{0:119,1:0},fav:[0,4],noEgg:[1,6],blocked:{0:'last',5:'quest'},
    split:true,quest:[],solo:[],eggQuest:[]});
});
test('egg quests, shiny trades and the one-entry exception use distinct checks',()=>{
  const s={adv:{gifts:{'rotom-heat':true,'axew-nest':true}},fmt:2,dex:{442:[1,null,null,true,1],637:{n:1}},
    mz:{m:[47901,442,610,610,637].map((id,i)=>['PRIVATE-'+i,id,88,0,null,null,0,{shiny:i!==3}])}};
  const a=capture(s).trade;
  assert.deepEqual(a.noEgg,[0,1]);
  assert.deepEqual(a.solo,[442,637]);
  assert.deepEqual(a.quest,[442,610,611,612,637,47901]);
  assert.deepEqual(a.blocked,{3:'quest'});
  s.adv.gifts['rotom-tv']=1;
  s.adv.gifts.spiritomb=1;
  s.adv.gifts['egg:636']=1;
  s.dex[637].n=2;
  const b=capture(s).trade;
  assert.deepEqual(b.eggQuest,[442,479,47901]);
  assert.deepEqual(b.quest,[442,479,610,611,612,636,637,47901]);
  assert.deepEqual(b.noEgg,[]);
});
test('only anonymous fields, known species unlocks and valid roster indices survive import',()=>{
  const s=capture({mons:[{id:656,uid:'PRIVATE-a'}],adv:{},dex:{},team:['PRIVATE-a']});
  assert.deepEqual(s.trade.blocked,{0:'last'});
  const dirty={tokens:'PRIVATE',iv:{0:187,1:40},fav:[0,0,-1,1,'PRIVATE'],blocked:{0:'PRIVATE',1:'quest'},
    noEgg:[0.2],quest:[137,442,910],solo:[637,637],eggQuest:[47905,636],split:'true'};
  assert.deepEqual(clean(scope.validCopy({...s,trade:dirty})).trade,{
    iv:{},fav:[0],noEgg:[],blocked:{},split:false,quest:[442],solo:[637],eggQuest:[47905]});
  assert.equal(scope.validCopy({...s,extractVersion:17}).trade,undefined);
  assert.equal(scope.validCopy({...s,mons:[null,...s.mons]}).trade,undefined);
});
