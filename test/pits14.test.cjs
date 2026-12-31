const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const api=Function(['catalog','facts','sched','training','daily','elite','model','hunt','planner','pit-data','pit-sim','dispatch']
  .map(k=>read('src/'+k+'.js')).join('\n')+
  '\nconst PC_MOVE_KEYS=new Set(PC_MOVE_LIST);return {proposeMines,pitPool,pitStarts,pitReward,pitBest,pitStrike,pitMoves,pitHpPower,pitLoot,mineCompatible,mineRoster,pitJoint,validCopy,MINE_NAMES,PC_PITS,PC_MOVE_LIST,PC_FACTS,DB};')();
const {proposeMines,pitPool,pitStarts,pitReward,mineRoster,pitJoint,validCopy}=api;
const ids=[3,272,279,481,445,609,462,250,226,80,80,70801,376,485,382,72481,589,282,598];
function sample(){
  const at=Date.now(),mons=ids.map((id,i)=>[id,100,5,+(i!==9),0]);
  return {at,schema:'pc-view-1',mons,dex:[3,272],spark:[272],training:{},bp:72,underBest:250,
    mines:{slots:['meteor','frozen','industrial','lush'].map((theme,i)=>({index:i+1,status:'idle',theme})),
      remaining:2,limit:10,resetAt:at+86400000,used:[],usedIndices:[],deepest:311,progressDex:721,
      records:{meteor:{best:284,from:100,runs:25,team:[[3,1,0],[272,1,0],[376,1,1]]}},
      friends:[72481,445,376,289].map(id=>({id,state:'ready',no:1,left:1,bonus:10,shiny:1,rank:5,level:100}))}};
}
test('v0.6.401 tables cover 12 themes, all regional progression levels and every move',()=>{
  assert.equal(api.PC_PITS.version,'0.6.401');
  assert.equal(api.PC_PITS.moves.length,api.PC_MOVE_LIST.length);
  assert.equal(Object.keys(api.MINE_NAMES).length,12);
  for(const [i,key] of api.PC_MOVE_LIST.entries()){
    const [power,rate]=api.PC_PITS.moves[i];
    assert.ok(Math.abs(power*rate-api.PC_FACTS.moves[key][3])<.02,key);
  }
  for(const theme of Object.keys(api.MINE_NAMES))for(const progressDex of [151,251,386,493,649,721]){
    const pool=pitPool(theme,{mines:{progressDex}});
    assert.ok(pool.wild.length&&pool.guard.length);
    assert.ok([...pool.wild,...pool.guard].every(id=>api.PC_FACTS.species[id]));
  }
  assert.ok(api.DB.mon[90125]);assert.equal(pitPool('unknown',{}),null);
});
test('joint allocation compares non-adjacent bays, conflicts and shared lender quota before raw score',()=>{
  const mk=(index,score,key,loan)=>({index,minutes:70,score,team:[{key,loan},{key:'x'+index},{key:'y'+index}]});
  const groups=[[mk(1,1,'g')],[mk(2,60,'b',{no:4,left:1}),mk(2,40,'d')],[mk(3,99,'b'),mk(3,44,'k')],[mk(4,80,'c',{no:4,left:1})]].map(choices=>({choices}));
  assert.deepEqual(pitJoint(groups,2,'depth').map(r=>r.index),[3,4]);
  assert.deepEqual(pitJoint(groups,3,'depth').map(r=>r.score),[40,99,80]);
  const quota=[{choices:[mk(1,92,'a',{no:5,left:1})]},{choices:[mk(2,95,'b',{no:5,left:1}),mk(2,70,'c')]}];
  assert.deepEqual(pitJoint(quota,2,'depth').map(r=>r.score),[92,70]);
});
test('all new themes can be drafted, predictions are repeatable, start floors and loan limits enforced',()=>{
  const s=validCopy(sample()),old=JSON.stringify(s);
  assert.deepEqual(pitStarts(s),[1,25,50,75,100,150]);
  assert.deepEqual(pitStarts({mines:{deepest:72}}),[1,25,50]);
  assert.ok(pitReward(150,150,10)>4.9);assert.equal(pitReward(150,149,15),0);
  assert.equal(proposeMines(s,{start:200}).picks.length,0);
  const options={start:100,reserve:false},q=proposeMines(s,options);
  assert.equal(q.picks.length,2);assert.equal(q.skipped.length,2);
  assert.equal(q.minutes,Math.max(...q.picks.map(p=>p.minutes)));
  assert.ok(q.picks.every(p=>p.runs===160&&p.p300<=p.p250&&p.p250<=p.p200&&p.start===100&&p.shards>0&&p.minutes>0));
  const picked=q=>q.picks.map(p=>[p.index,p.team.map(x=>x.key),p.depth,p.minutes,p.shards]);
  assert.deepEqual(picked(proposeMines(s,options)),picked(q));
  assert.equal(JSON.stringify(s),old);
  s.mines.remaining=4;
  const full=proposeMines(s,{goal:'speed',reserve:false});
  assert.equal(full.picks.length,4);
  const roster=full.picks.flatMap(x=>x.team);
  assert.ok(roster.filter(x=>x.loan).length<=1);
  assert.equal(new Set(roster.map(x=>x.key)).size,12);
});
test('exact used indices preserve the available identical copy, exclusions and uncollected previews are safe',()=>{
  const s=sample();s.mons[8]=s.mons[0].slice();s.mines.usedIndices=[8];s.mines.used=[s.mons[8].slice(0,4)];
  const roster=mineRoster(validCopy(s),{hold:true,borrow:false,protect:[1],exclude:new Set(['m3'])});
  assert.ok(roster.some(x=>x.key==='m0'));assert.ok(!roster.some(x=>['m1','m8','m3'].includes(x.key)));
  s.mines.slots=[{index:1,status:'ready',theme:'volcanic',next:'hideout'},{index:3,status:'active',theme:'dark',next:'ossuary',end:s.at+1e6}];
  assert.equal(proposeMines(s).picks.length,0);
  const q=proposeMines(s,{preview:true,goal:'shards',reserve:false});
  assert.deepEqual(q.picks.map(p=>p.theme).sort(),['hideout','ossuary']);assert.match(q.reason,/预排/);
  assert.equal(proposeMines(s,{preview:true,now:s.mines.resetAt}).picks.length,0);
  s.mines.slots[0].next=null;assert.match(proposeMines(s,{preview:true}).reason,/未读到主题/);
  const manual=proposeMines(s,{preview:true,manual:{1:'meteor',3:'flooded'}});
  assert.deepEqual(manual.picks.map(p=>p.theme).sort(),['meteor','ossuary']);assert.equal(s.mines.slots[0].next,null);
});
test('dashboard supports filtering, swapping, keeping history separate and forwarding only owned miners to taste planner',()=>{
  const errors=[],vc=new VirtualConsole();vc.on('jsdomError',err=>errors.push(err));
  const w=new JSDOM(read('挂机看板.html'),{url:'file:///local.html',runScripts:'dangerously',virtualConsole:vc}).window;
  const el=id=>w.document.getElementById(id);
  try{
    const s=sample();s.mines.slots=s.mines.slots.slice(0,1);s.mons=s.mons.slice(0,5);
    w.accept(s);w.show('mines');assert.equal(el('reserveMine').checked,false);
    assert.match(el('pitRecords').textContent,/陨石.*284/);
    const first=el('draftLines').querySelector('[data-exclude]'),key=first.dataset.exclude;
    first.click();assert.ok(el('pitBans').querySelector('[data-restore="'+key+'"]'));
    assert.ok(!el('draftLines').querySelector('[data-exclude="'+key+'"]'));
    el('clearPitBans').click();
    el('pitStart').value='75';el('pitStart').dispatchEvent(new w.Event('change'));
    assert.match(el('draftLines').textContent,/75 层起/);
    const own=el('draftLines').querySelectorAll('[data-exclude^="m"]').length;
    el('pitTaste').click();assert.equal(el('taste').hidden,false);assert.equal(el('tasteFilter').value,'mines');
    assert.match(el('tasteMines').textContent,new RegExp('自有 '+own));assert.equal(el('tasteBP').value,'72');
    w.accept({...s,at:s.at+1000});assert.doesNotMatch(el('tasteMines').textContent,/自有/);
    assert.deepEqual(errors,[]);
  }finally{w.close()}
});

test('hourly yield compares one synchronized collection, including time spent waiting',()=>{
  const pick=(key,shards,minutes)=>({team:[{key}],minutes,shards,score:60*shards/minutes});
  const q=pitJoint([{choices:[pick('a',30,15),pick('b',90,60)]},{choices:[pick('c',80,60)]}],2,'speed');
  assert.equal(q[0].team[0].key,'b');
});

test('0.6.401 move lists, base stats and HP-sensitive move selection use current values',()=>{
  const {PC_FACTS:{species},PC_MOVE_LIST:keys,pitMoves,pitStrike,pitBest,pitHpPower}=api;
  assert.deepEqual(species[289][1],[150,100,100,60,65,60]);
  assert.deepEqual([184,308,660].map(id=>species[id][1][1]),[90,100,95]);
  const learned=id=>new Map(species[id][2].flatMap((lv,i,arr)=>i%2?[]:[[keys[arr[i+1]],lv]]));
  assert.deepEqual(['thunder-fang','ice-fang','fire-fang'].map(k=>learned(248).get(k)),[94,97,100]);
  assert.equal(learned(716).get('geomancy'),65);
  assert.equal(learned(6).get('dragon-claw'),44);
  const stats=[200,200,200,200,200,200],learn=[1,keys.indexOf('water-spout'),1,keys.indexOf('surf')];
  const moves=pitMoves(['water'],learn,stats,100),target={types:['normal'],stats};
  const full=pitStrike(moves,target,100,1),fallback=pitStrike(pitMoves(['water'],learn,stats,100,['water-spout']),target,100,1);
  assert.ok(pitBest(full,1,1).force>pitBest(fallback,1,1).force);
  assert.deepEqual(pitBest(full,.1,1),pitBest(fallback,.1,1));
  assert.equal(pitHpPower('crush-grip',.7,.2),.2);
  assert.equal(pitHpPower('brine',1,.5),2);
  assert.equal(pitHpPower('reversal',.03,.7),5);
  assert.equal(pitHpPower('flail',1,1),.5);
});
test('Arceus shares a use per color and one position per team, excluding untyped and helper rows',()=>{
  const s=sample(),options={hold:true,borrow:false,protect:[],exclude:new Set()};
  s.mons=[[493,100,5,0,0],[49301,100,5,0,0],[49302,100,5,1,0],[49303,100,4,1,0],[376,100,5,1,-1]];
  s.training={3:{untyped:true}};
  const team=mineRoster(s,options);
  assert.equal(team.length,2);
  assert.equal(team[0].faces[0].id,49301);
  assert.equal(team[1].faces,undefined);
  assert.equal(team[0].stats[0],Math.floor(350*1.15**5*1.03));
  assert.equal(api.DB.mon[49301][3],'supreme');
  assert.equal(api.mineCompatible([team[0]],team[1]),false);
  s.mines.used=[s.mons[1].slice(0,4)];
  assert.deepEqual(mineRoster(s,options).map(x=>x.id),[49302]);
  s.mines.used=[];s.mons[1][4]=-2;
  assert.deepEqual(mineRoster(s,options).map(x=>x.id),[49302]);
});
test('250+ floor weights, daily bonus boundaries and aggregate geode estimates',()=>{
  const {pitLoot}=api,base=pitLoot(100,249),deep=pitLoot(100,250),loan=pitLoot(100,250,10);
  assert.equal(pitLoot(100,149).geodes[4],0);
  assert.ok(Math.abs(deep.geodes[4]-base.geodes[4]-2*1.2*1.15*(.45/725.95+.57/88.99))<1e-8);
  assert.deepEqual(loan.geodes,deep.geodes);
  assert.equal(loan.shards,deep.shards*1.1);
  assert.equal(loan.rareCandy,deep.rareCandy*1.1);
  const q=proposeMines(sample(),{goal:'geodes',reserve:false,start:150});
  assert.equal(q.picks.length,2);
  assert.equal(q.geodes[4],q.picks[0].geodes[4]+q.picks[1].geodes[4]);
  assert.ok(q.rareCandy>0&&q.geodes[4]>0);
});
