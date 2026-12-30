const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM,VirtualConsole}=require('jsdom');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const project=new vm.Script(read('Chrome扩展/read.js')),model={};
vm.runInNewContext(['catalog','facts','sched','training','daily','elite','model','hunt','planner','pit-data','pit-sim','dispatch'].map(k=>read('src/'+k+'.js')).join('\n')+'\nconst PC_MOVE_KEYS=new Set(PC_MOVE_LIST);',model);
const clean=x=>JSON.parse(JSON.stringify(x));
function fixture(){
  const rows=[[282,4],[376,2],[445,1],[382,3],[64602,4],[72481,5],[286,5],[70801,5],[462,5],[589,5],[250,3],[609,3],[272,5],[279,5],[485,0],[483,2],[383,0],[379,0],[435,5],[464,5],[226,5],[3,2],[73801,2],[25,0],[4,0],[77,0]];
  return {fmt:2,trainer:{id:'TEST-PRIVATE',since:123},adv:{chapter:51,badges:['Forêt','Maître Kalos','Maître Hoenn','Maître Unys']},
    dex:{382:[1],250:[1],64602:[1]},mz:{m:rows.map(([id,rank],i)=>['private-'+i,id,100,null,null,null,null,{rank,shiny:true,...(id===286?{
    taste:{h:'spa',up:{spd:25,nickname:100,atk:0}},ban:['close-combat','PRIVATE-SECRET',{},'close-combat'],nickname:'SECRET'}:{})}])},
    team:['private-6','private-4'],candy:{run:{mons:[{src:'private-11'}]}},
    items:{soul:54,'zygarde-cell':76,'taste-spicy':21},mega:{s:{},g:{}},
    eliteLeague:{kalos:{t:2,gems:{1:'dragon',2:null}}},elite:{382:{t:1,got:{1:'gem'}}},
    under:{extra:3,sent:0,next:['crystal','dark','ancient','flooded'],gems:{'psychic:2':6,'steel:2':6,'fairy:2':3,'dragon:2':7,'ground:2':7,'water:2':30,'water:3':0,'water:1':4,'water:0':6},used:{'private-9':1}}};
}
function snapshot(){
  const raw=fixture();
  const ctx={location:{origin:'https://pokecatch-online.app'},localStorage:{getItem:()=>JSON.stringify(raw)}};
  return clean(project.runInNewContext(ctx).result);
}
test('projection strips identifiers, handles SaveWire, tastes, active factory, and unknown disabled moves',()=>{
 const s=snapshot(),copy=clean(model.validCopy(s));
 assert.doesNotMatch(JSON.stringify(s),/private-|PRIVATE|SECRET|nickname/);
 assert.deepEqual(copy.training,s.training);assert.deepEqual(copy.elite,s.elite);assert.deepEqual(copy.daily,s.daily);
 assert.equal(s.training[11].factory,true);assert.equal(s.training[6].down,'spa');
 assert.deepEqual(s.training[6].off,['close-combat']);assert.equal(model.tastePct(25),20);assert.equal(model.tastePct(12.5),13);
 assert.match(model.trainingText(copy,6),/特防 \+20%.*特攻 −20%.*近身战/);
 assert.match(model.report(copy,null),/方块库存.*辣 21[\s\S]*传说水[\s\S]*近身战/);
 const bad=clean(model.validCopy({...s,training:{6:{off:['<svg>'],down:'nickname',factory:'true'},1000:{down:'atk'}}}));
 assert.deepEqual(bad.training,{});
});
test('priority budgets reassign dual types, never double spend, handle mixed rarity and non-final stages',()=>{
 const s=snapshot(),q=[0,1,2,3,22].map(index=>({index,goal:5})),{result:r,stock}=model.rankBudget(s,q,true);
 assert.equal(r[0].stone,true);assert.equal(r[0].missing,0);
 assert.deepEqual(clean(r[0].parts),[{type:'psychic',n:2},{type:'fairy',n:3}]);
 assert.equal(r[1].need,12);assert.equal(r[1].missing,2);
 assert.equal(r[2].need,14);assert.equal(r[2].missing,0);
 assert.equal(r[3].missing,9);assert.equal(r[4].grade,4);
 assert.ok(Object.values(stock).every(x=>x>=0));assert.equal(stock['water:2'],30);
 assert.equal(s.gems['psychic:2'],6);assert.equal(s.gems['fairy:2'],3);
 assert.equal(model.rankInfo(s,24).evolves,true);
 assert.equal(model.rankBudget(s,[q[0],q[0]]).result.length,1);
 assert.equal(model.rankBudget({...s,gems:null},q).result[0].missing,null);
});
test('three-to-one fusion only to rare and only on request',()=>{
 const s=snapshot();s.mons[20][2]=1;delete s.gems['water:2'];
 const q=[{index:20,goal:2}];
 assert.equal(model.rankBudget(s,q,false).result[0].missing,2);
 const b=model.rankBudget(s,q,true);assert.equal(b.result[0].missing,0);
 assert.deepEqual(clean(b.result[0].conversions),[{type:'water',from:0,n:2},{type:'water',from:1,n:2}]);
 assert.equal(b.stock['water:0'],0);assert.equal(b.stock['water:1'],0);
});
const offer=(id,no)=>({id,level:100,rank:5,shiny:1,state:'ready',no,bonus:3});
test('draft respects occupancy, day rollover, one loan and Mega per party, and local reservations',()=>{
 const s=snapshot();s.mines.friends=[offer(376,4),offer(72481,1),offer(72481,2),offer(289,3),offer(55501,5)];
 const q=model.proposeMines(s,{now:s.at});assert.equal(q.picks.length,4);
 assert.deepEqual(clean(model.tripWaves(s.mines)),[4,4,2]);
 const team=q.picks.flatMap(x=>x.team);
 assert.equal(new Set(team.map(x=>x.key)).size,12);
 assert.ok(team.every(x=>!['m6','m4','m11','m9','m5','f0'].includes(x.key)));
 assert.ok(q.picks.every(g=>g.team.filter(x=>x.loan).length<=1&&g.team.filter(x=>x.ident==='mega').length<=1));
 s.mines.slots[0].theme='galleries';
 const core=model.proposeMines(s,{now:s.at,hold:false}).picks.find(x=>x.theme==='galleries');
 assert.deepEqual(clean(core.team.map(t=>t.id)),[72481,64602,376]);
 assert.equal(model.proposeMines(s,{now:s.mines.resetAt}).picks.length,0);
 assert.equal(model.proposeMines(s,{now:s.at,borrow:false}).picks.some(x=>x.team.some(z=>z.loan)),false);
 s.mines.slots[1]={index:2,status:'active',end:s.at+192000};
 assert.match(model.collectTime(s.mines,s.at),/4 分钟/);
 assert.deepEqual(clean(model.tripWaves(s.mines)),[3,4,3]);
});
test('1.3 views link budget to rewards, support old files, and refresh without stale rows',()=>{
 const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e));
 const w=new JSDOM(read('挂机看板.html'),{url:'file:///board.html',runScripts:'dangerously',virtualConsole:vc}).window;
 const el=id=>w.document.getElementById(id);
 try{
  const s=snapshot();w.accept(s);w.show('today');
  assert.match(el('todayDex').textContent,/54 \/ 108/);assert.match(el('eliteSources').textContent,/卡洛斯/);
  w.show('budget');el('rankChoices').querySelector('[data-idx="0"][data-act="next"]').click();
  assert.match(el('planned').textContent,/沙奈朵.*材料够用/);
  el('rankSearch').value='盖欧卡';el('rankSearch').dispatchEvent(new w.Event('input'));
  el('rankChoices').querySelector('[data-act="next"]').click();
  assert.match(el('planned').textContent,/还差 4 颗/);
  assert.match(el('planned').textContent,/卡洛斯Ⅱ 选水 · 领取后还差 3 颗/);
  el('planned').querySelector('[data-type="water"]').click();assert.equal(el('today').hidden,false);
  w.show('mines');assert.equal(el('draftLines').querySelectorAll('.pcCard').length,4);
  assert.equal(el('lockCount').textContent,'2');assert.equal(el('holdPlan').checked,true);
  assert.doesNotMatch(el('draftLines').textContent,/沙奈朵|盖欧卡/);
  w.show('box');el('pick').value='ban';el('pick').dispatchEvent(new w.Event('input'));
  assert.match(el('roster').textContent,/斗笠菇.*近身战/);
  w.accept({...s,training:undefined,daily:undefined,elite:undefined});w.show('today');
  assert.match(el('todayRuns').textContent,/重新提取/);assert.equal(el('todayDex').textContent,'');
  assert.equal(el('intro').hidden,false);assert.deepEqual(errors,[]);
 }finally{w.close()}
});
test('pending choices stay separate, are reassigned to compatible regions, and never double count',()=>{
 const s=snapshot(),l=s.elite.leagues.find(x=>x.region==='kalos');
 const dragon={grade:3,missing:1,types:['dragon']},water={grade:3,missing:1,types:['water']};
 const rows=[dragon,water,{grade:4,missing:1,types:['dragon']}];
 assert.deepEqual(clean(model.rankClaims({leagues:[l]},rows)),[[{region:'kalos',tier:2,type:'dragon'}],[],[]]);
 const e={leagues:[l,{region:'kanto',pending:[1]}]};
 assert.deepEqual(clean(model.rankClaims(e,rows)),[[{region:'kanto',tier:1,type:'dragon'}],[{region:'kalos',tier:2,type:'water'}],[]]);
 assert.deepEqual(clean(model.rankClaims(null,rows)),[[],[],[]]);assert.equal(water.missing,1);
 assert.equal(model.rankInfo({...s,mega:null},0).stone,false);
});

test('short rosters fill a complete party first and the upgrade list can protect specific individuals',()=>{
 const s=snapshot();s.mons=s.mons.slice(0,4);
 const options={hold:false,now:s.at,protect:[0],reserve:false};
 const d=model.proposeMines(s,options);
 assert.equal(d.picks.length,1);assert.match(d.reason,/凑不齐/);
 assert.deepEqual(clean(d.picks[0].team.map(x=>x.ix).sort()),[1,2,3]);
});
