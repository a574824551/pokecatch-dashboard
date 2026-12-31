const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{JSDOM,VirtualConsole}=require('jsdom');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const time=Date.UTC(2026,11,31,4);
const fake=(version=21)=>({
  at:time,schema:'pc-view-1',extractVersion:version,chapter:3,dex:[],spark:[],gems:{},training:{},
  mons:[6,9,65,130,143,149].map(id=>[id,100,5,0,0]),
  mines:{slots:[],resetAt:time+3600000,friends:[
    {no:1,id:212,shiny:1,level:100,rank:5,bonus:15,state:'ready',left:3}
  ]},
  hunts:{rows:[{kind:'normal',id:150,caught:true},{kind:'shiny',id:717,caught:false,tries:5}]}
});
async function check(cb,extension=false){
  const errors=[],vc=new VirtualConsole();
  vc.on('jsdomError',e=>errors.push(e.message));
  const html=extension?read('Chrome扩展/index.html').replace('<script src="app.js"></script>',()=>'<script>'+read('Chrome扩展/app.js')+'</script>'):read('挂机看板.html');
  const w=new JSDOM(html,{runScripts:'dangerously',url:'file:///dashboard.html#duel',virtualConsole:vc,beforeParse:w=>w.Date.now=()=>time}).window;
  try{await cb(w,id=>w.document.getElementById(id));assert.deepEqual(errors,[])}finally{w.close()}
}
test('standalone UI loads 2.0 and 2.1, compares two real six-member teams and forgets removed loans on import',()=>check(async(w,get)=>{
  assert.equal(get('duel').hidden,false);
  assert.equal(get('duelGo').disabled,true);
  const sample=fake(20);
  w.accept(sample);
  assert.equal(get('duelTarget').value,'717');assert.equal(get('duelStage').value,'6');
  assert.equal(get('duelTarget').options.length,75);
  get('duelRuns').value='300';get('duelTrade').checked=false;
  get('duelTarget').value='144';get('duelTarget').onchange();
  assert.equal(get('duelStage').value,'0');
  await get('duelGo').onclick();
  const result=get('duelResult');
  assert.equal(result.querySelectorAll('.duelMember').length,12,get('duelProgress').textContent);
  assert.equal(result.querySelectorAll('.borrowed').length,1);
  assert.match(result.textContent,/95% 区间/);
  assert.match(result.textContent,/闪图 \+0%（假设）/);
  assert.doesNotMatch(result.textContent,/闪图 \+15%/);
  result.querySelector('[data-omit]').click();
  assert.equal(get('duelRestore').hidden,false);
  const newer=fake();newer.mines.friends=null;newer.at+=1000;
  w.accept(newer);
  assert.equal(result.textContent,'');
  assert.match(get('duelProgress').textContent,/未读到借宠/);
  assert.equal(get('duelRestore').hidden,true);
  await get('duelGo').onclick();
  assert.equal(result.querySelectorAll('.duelMember').length,6);
  assert.equal(result.querySelectorAll('.borrowed').length,0);
}));
test('extension assets support the boss shortcut, stage filters, cancellation and a daily reset',()=>check(async(w,get)=>{
  w.accept(fake());w.show('boss');
  get('bossType').value='shiny';get('bossType').onchange();get('huntTarget').value='71502';get('huntTarget').onchange();
  get('duelFromHunt').click();
  assert.equal(get('duel').hidden,false);
  assert.equal(get('duelTarget').value,'71502');assert.equal(get('duelStage').value,'6');
  get('duelQuery').value='超梦';get('duelQuery').oninput();
  assert.equal(get('duelTarget').options.length,3);
  get('duelTarget').value='71501';get('duelTarget').onchange();
  assert.equal(get('duelStage').value,'7');assert.ok(![...get('duelStage').options].find(o=>o.value==='0'));
  const run=get('duelGo').onclick();get('duelGo').click();await run;
  assert.match(get('duelProgress').textContent,/已停止/);
  assert.equal(get('duelResult').textContent,'');
  get('duelQuery').value='zzzzz';get('duelQuery').oninput();assert.equal(get('duelGo').disabled,true);
  get('duelQuery').value='150';get('duelQuery').oninput();
  assert.equal(get('duelStage').value,'1');
  w.Date.now=()=>time+3600001;
  w.show('duel');assert.match(get('duelProgress').textContent,/重置/);
},true));
test('joint training reserves the same gem once and can price a hypothetical shiny',()=>check((w,get)=>{
  const s=fake();s.gems={'electric:rare':5};
  s.mons=[[181,100,4,1,0],[604,100,4,1,0]];
  const changes=s.mons.map(([id],index)=>({mon:{id,index,rank:4},goal:{rank:5}}));
  const [first,second]=w.duelCombinedCosts(s,changes);
  assert.equal(first.missing,0);assert.equal(second.missing,5);
  const [trade]=w.duelCombinedCosts(s,[{mon:{id:442,trade:true,rank:0},goal:{rank:5}}]);
  assert.equal(trade.need,15);assert.equal(s.mons.length,2);
  assert.equal(s.gems['electric:rare'],5);
}));
