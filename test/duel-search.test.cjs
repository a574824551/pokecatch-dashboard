// All examples are synthetic and run against the checked-in modules only.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=k=>fs.readFileSync(path.join(__dirname,'..','src',k+'.js'),'utf8');
const modules=['catalog','facts','training','daily','elite','model','hunt','planner',
  'exchange-data','exchange','pit-data','pit-sim','duel-data','duel-engine','duel-future','duel-plan'];
const api=vm.runInThisContext('(()=>{'+modules.map(source).join('\n')+
  '\nreturn {DB,PC_DUEL_DATA,PC_FACTS,PC_PITS,duelRoster,duelFits,duelSearch,duelPrepare,'+
  'duelSimulate,duelEncounter,duelBound,rankBudget}})()');
const data=api.PC_DUEL_DATA,keys=Object.keys(api.PC_FACTS.moves);
const now=Date.UTC(2027,0,5,2);
const mon=(id,rank=3,shiny=1,level=100,place=0)=>[id,level,rank,shiny,place];
const friend=(id,attrs={})=>({id,no:1,level:100,rank:5,shiny:1,left:2,state:'ready',sb:8,...attrs});
const base=(mons,friends=[])=>({at:now,mons,spark:[],gems:{},training:{},mines:{friends,resetAt:now+86400000}});
const options=(id,stage,more={})=>({id,stage,now,runs:300,...more});
const members=()=>[6,9,65,130,143,149].map(id=>mon(id,0,0));
function verifyTeam(row,stage,loans){
  assert.equal(row.team.length,6);
  assert.equal(row.team.filter(x=>x.mon.loan).length,loans);
  assert.equal(new Set(row.team.map(x=>x.mon.key)).size,6);
  for(const [i,x] of row.team.entries()){
    assert.equal(api.duelFits(row.team.slice(0,i),x,stage),true);
    assert.equal(x.scene.stage,stage);
    assert.ok(Number.isFinite(x.score));
  }
  assert.ok(row.runs>0&&row.wins>=0&&row.wins<=row.runs);
  assert.ok(Number.isFinite(row.turns)&&row.turns>=row.runs);
}

test('single-boss coverage, legal phases, distinct weather and shared Deoxys zone',()=>{
  assert.equal(data.version,api.PC_PITS.version);
  const bosses=Object.values(data.bosses),stages=['normal','1','2','3','4','5','chroma','capture'];
  assert.equal(bosses.length,75);
  assert.deepEqual(stages.map(k=>bosses.filter(b=>b.stages[k]).length),[59,71,71,71,71,71,75,8]);
  for(const b of bosses){
    assert.deepEqual(b.types,api.PC_FACTS.species[b.id][0]);
    for(const ix of [b.burst,b.counter])if(ix!==null)assert.ok(api.PC_PITS.moves[ix]?.[0]>0);
    for(const [stage,k] of stages.entries()){
      const encounter=api.duelEncounter(b.id,stage);
      if(!b.stages[k]){assert.equal(encounter,null);continue}
      assert.equal(encounter.rank,stage===7?1:Math.min(5,stage));
      assert.ok(encounter.hp>0&&Number.isFinite(encounter.hp)&&encounter.power>0);
      assert.equal(b.stages[k].shiny,stage===6?15:0);
    }
  }
  const x=data.bosses[71501],y=data.bosses[71502],bird=data.bosses[717];
  assert.equal(keys[x.burst],'psystrike');assert.equal(keys[y.burst],'psystrike');
  assert.equal(x.weatherDamage.fairy,.75);assert.equal(y.weatherDamage.ghost,.75);
  assert.equal(y.weatherDamage.fairy,undefined);
  assert.deepEqual(y.stages.capture,y.stages[1]);assert.equal(y.stages.normal,undefined);
  assert.equal(keys[bird.burst],'oblivion-wing');assert.equal(bird.night,true);
  assert.equal(bird.weatherDamage.dark,1.1);
  assert.equal(data.bosses[38601].zone,386);
  assert.notEqual(data.bosses[38601].stages.normal.hp,data.bosses[386].stages.normal.hp);
  assert.equal(api.duelEncounter(493,6),null);
});

test('regional shiny bonus counts distinct eligible species once and preserves snapshot training',()=>{
  const s=base([mon(3),mon(72481),mon(248,1,0),mon(717)]);
  s.spark=[...data.dex[0],...data.dex[1].slice(0,9),...data.dex[5].slice(0,33),3,3,150,717];
  s.training[0]={down:'atk',up:{spa:12},off:['sleep-powder']};
  const roster=api.duelRoster(s,{now});
  assert.deepEqual(roster.rates,[.2,0,0,0,0,.1]);
  assert.deepEqual(roster.self.map(x=>x.bonus),[.2,0,0,.1]);
  const a=api.duelPrepare(roster.self[0],150,3);
  assert.deepEqual(a.mon.taste,{h:'atk',up:{spa:12}});
  assert.equal(a.status.some(m=>m.key==='sleep-powder'),false);
  const b=api.duelPrepare({...roster.self[0],ban:[]},150,3);
  assert.ok(b.status.some(m=>m.key==='sleep-powder'&&m.chance===.75));
  const fallback=api.duelPrepare({...roster.self[0],ban:b.moves.map(m=>m.key)},150,3);
  assert.deepEqual(fallback.moves.map(m=>m.key),b.moves.map(m=>m.key));
  assert.equal(api.duelPrepare(roster.self[0],379,3).status.some(m=>m.effect==='poison'),false);
  assert.equal(api.duelPrepare({...roster.self[0],shiny:true},150,0).aura,1);
  assert.ok(api.duelPrepare({...roster.self[0],shiny:false},150,0).aura>1);
});

test('eligible loans respect freshness, quota, lock state, known zero bonus and declared assumptions',()=>{
  const s=base([mon(6,3,1,100,-2),mon(9,3,1,100,-1),mon(3),mon(149,0,0),mon(25,0,1,50,-3)],
    [friend(130,{sb:0,taste:{h:'spa',up:{atk:19}}}),friend(6,{sb:null,no:2}),
      friend(3,{state:'busy'}),friend(31,{state:'unknown'}),friend(32,{state:'used'}),
      friend(65,{left:0}),friend(150),friend(71501),friend(151),friend(9,{no:0})]);
  s.training[2]={factory:true};s.mines.partial=true;
  const before=structuredClone(s);
  const a=api.duelRoster(s,{now,flavor:'spa',sb:16});
  assert.deepEqual(a.self.map(m=>m.id),[149]);
  assert.deepEqual(a.away.map(m=>m.id),[6,9,3]);
  assert.deepEqual(a.loans.map(m=>m.id),[130,6]);assert.equal(a.partial,true);
  assert.deepEqual(a.loans.map(m=>m.bonus),[0,.16]);
  assert.deepEqual(a.loans.map(m=>m.unknownBonus),[false,true]);
  assert.deepEqual(a.loans[0].taste,{h:'spa',up:{atk:19}});
  assert.deepEqual(a.loans[1].taste,{h:'atk',up:{spa:25}});
  assert.equal(a.loans[1].assumedTaste,true);
  const released=api.duelRoster(s,{now,release:true,stars:true,exclude:new Set(['f0'])});
  assert.deepEqual(released.self.map(m=>m.id),[6,9,3]);
  assert.deepEqual(released.loans.map(m=>m.id),[6]);
  assert.equal(released.loans[0].taste,null);
  const stale=api.duelRoster(s,{now:s.mines.resetAt});
  assert.equal(stale.reset,true);assert.equal(stale.loans.length,0);
  assert.equal(api.duelRoster(base([],null),{now}).read,false);
  assert.deepEqual(s,before);
});

test('normal, elite and mega teams enforce the appropriate identity, form and loan restrictions',()=>{
  const ok=(id,b,stage,props={},other={})=>api.duelFits(
    [{mon:{id,key:'a',shiny:true,...props}}],{mon:{id:b,key:'b',shiny:true,...other}},stage);
  assert.equal(ok(6,6,0),false);
  assert.equal(ok(6,6,0,{}, {shiny:false}),true);
  assert.equal(ok(6,6,6,{}, {shiny:false}),false);
  assert.equal(ok(248,72481,6),true);
  assert.equal(ok(72481,72821,0),false);
  assert.equal(ok(71501,72481,7),false);
  assert.equal(ok(150,151,0),true);
  for(const stage of [1,5,6,7])assert.equal(ok(150,151,stage),false);
  assert.equal(ok(479,47901,0),false);
  assert.equal(ok(64602,643,0),false);
  assert.equal(ok(644,64601,0),false);
  assert.equal(ok(6,9,0,{loan:1},{loan:2}),false);
  assert.equal(ok(6,9,6,{}, {key:'a'}),false);
});

test('single encounters are repeatable with the same seed, reject mixed stages and leave preparation reusable',()=>{
  const s=base(members()),team=api.duelRoster(s,{now}).self.map(x=>api.duelPrepare(x,150,0));
  const before=structuredClone(team);
  const a=api.duelSimulate(team,150,0,100,123456);
  assert.equal(a.runs,100);assert.ok(a.turns>=100);
  api.duelSimulate(team,150,0,33,777);
  assert.deepEqual(api.duelSimulate(team,150,0,100,123456),a);
  assert.deepEqual(team,before);
  for(const [list,id,stage] of [[team,150,6],[team,71502,7],[[],150,0],[team.concat(team[0]),150,0]]){
    assert.equal(api.duelSimulate(list,id,stage,100,123456).runs,0);
  }
  const [low,high]=api.duelBound(300,300);
  assert.ok(low>.98&&low<1&&Math.abs(high-1)<1e-12);
});

test('search returns distinct all-owned and exactly-one-loan alternatives, even when no sixth own member exists',async()=>{
  const s=base(members(),[friend(197),friend(435,{no:2})]);
  const before=structuredClone(s),o=options(150,0);
  const a=await api.duelSearch(s,o);
  verifyTeam(a.self,0,0);verifyTeam(a.loan,0,1);
  assert.equal(a.self.runs,300);assert.equal(a.loan.runs,300);
  assert.ok(a.best===a.self||a.best===a.loan);
  const b=await api.duelSearch(s,o);
  const summary=r=>[r.wins,r.turns,r.team.map(x=>x.mon.key)];
  assert.deepEqual(summary(a.self),summary(b.self));assert.deepEqual(summary(a.loan),summary(b.loan));
  assert.deepEqual(s,before);
  const five=base(members().slice(0,5),s.mines.friends);
  const c=await api.duelSearch(five,options(71502,7,{exclude:new Set(['f0'])}));
  assert.equal(c.self,null);assert.equal(c.best,c.loan);verifyTeam(c.loan,7,1);
  assert.deepEqual(c.loan.team.filter(x=>x.mon.loan).map(x=>x.mon.id),[435]);
  const d=await api.duelSearch(five,options(71502,7,{now:five.mines.resetAt}));
  assert.equal(d.self,null);assert.equal(d.loan,null);assert.ok(!d.best);
  assert.deepEqual(d.upgrades,[]);
});

test('shiny-boss trials and rank suggestions compare one member at a time, keeping inventories independent',async()=>{
  const ids=[435,589,376,72481,462,55501],s=base(ids.map(id=>mon(id,4)));
  s.spark=data.dex.flat();
  ids.forEach((id,i)=>s.training[i]=[462,55501].includes(id)?
    {down:'atk',up:{spa:25}}:{down:'spa',up:{atk:25}});
  // Only common gems, so every rank demand is met through conversion.
  s.gems=Object.fromEntries(Object.keys(api.PC_FACTS.chart).map(type=>[type+':0',45]));
  const before=structuredClone(s);
  const out=await api.duelSearch(s,options(71502,6));
  verifyTeam(out.self,6,0);
  assert.equal(out.loan,null);assert.equal(out.best,out.self);
  const upgrades=out.upgrades.filter(v=>v.cost&&v.goal.rank===5);
  assert.ok(upgrades.length>0);
  assert.equal(new Set(upgrades.map(v=>v.mon.id)).size,upgrades.length);
  for(const u of upgrades){
    assert.ok(u.delta>0);assert.equal(u.mon.loan,null);
    assert.equal(u.cost.need,5);assert.equal(u.cost.missing,0);
    assert.equal(u.cost.ready,true);assert.ok(u.cost.conversions.length>0);
    assert.equal(u.team[u.pos].mon.rank,5);assert.equal(u.old.rank,4);
    for(let i=0;i<6;i++)if(i!==u.pos)assert.equal(u.team[i].mon.key,out.self.team[i].mon.key);
  }
  assert.deepEqual(s,before);
  const q=[{index:0,goal:5}];
  assert.equal(api.rankBudget({...s,gems:{}},q,true).result[0].missing,5);
  assert.equal(api.rankBudget({...s,gems:null},q,true).result[0].missing,null);
});

test('elite trade prospects remain hypothetical and show the full cost to reach rank five',async()=>{
  const s=base([197,435,589,72481,687,630].map(id=>mon(id,3,0)));
  s.spark=data.dex.flat();
  s.mons.forEach((_,i)=>s.training[i]={down:'spa',up:{atk:25}});
  const before=structuredClone(s);
  const noTrade=await api.duelSearch(s,options(150,4));
  assert.deepEqual(noTrade.upgrades,[]);
  const withTrade=await api.duelSearch(s,options(150,4,{trade:true}));
  verifyTeam(withTrade.self,4,0);
  assert.equal(withTrade.best.wins,noTrade.best.wins);
  assert.ok(withTrade.upgrades.length>0);
  assert.ok(withTrade.best.team.every(x=>!x.mon.trade));
  for(const u of withTrade.upgrades){
    assert.equal(u.mon.trade,true);assert.equal(u.mon.rank,0);
    assert.equal(u.goal.rank,5);assert.equal(u.goal.level,100);
    assert.equal(u.cost.need,15);assert.equal(u.cost.missing,15);
    assert.equal(u.cost.ready,false);
    assert.ok(['common','uncommon','rare'].includes(api.DB.mon[u.mon.id][3]));
    assert.notEqual(api.DB.mon[u.mon.id][4],'mega');
  }
  assert.deepEqual(s,before);
});

test('unsupported stages and cancellation end early without changing the synthetic snapshot',async()=>{
  const s=base(members()),before=structuredClone(s);
  for(const [id,stage] of [[150,7],[71501,0],[243,0],[64902,4],[493,6],[0,0]])
    await assert.rejects(api.duelSearch(s,options(id,stage)),/不支持/);
  await assert.rejects(api.duelSearch(s,options(71501,6),()=>{},()=>false),/已停止/);
  assert.deepEqual(s,before);
});

test('owned typed forms use only distinct max-rank bonuses and untyped roster entries stay out',()=>{
  const s=base([mon(493,5),mon(493,5,0),mon(49301,5),mon(49302,2),mon(49303,1)]);
  s.training[4]={untyped:true};
  const roster=api.duelRoster(s,{now});
  assert.equal(roster.self.length,4);
  assert.ok(roster.self.every(m=>m.formBonus===.02));
});
test('paired training compares exactly two changes against the same loan team, and can be turned off for exchanges',async()=>{
  const s=base([197,435,589,72481,687,630].map(id=>mon(id,3,0)),[friend(71301)]);
  s.spark=data.dex.flat();
  const before=structuredClone(s);
  const out=await api.duelSearch(s,options(150,4,{trade:true,focus:'loan'}));
  assert.ok(out.loan&&out.best===out.loan);
  const v=out.future;
  assert.ok(v&&v.delta>0);
  verifyTeam(v,4,1);assert.equal(v.runs,300);assert.equal(v.changes.length,2);
  assert.deepEqual(v.team.map(p=>p.mon.loan),out.best.team.map(p=>p.mon.loan));
  assert.ok(v.changes.every(c=>c.mon.trade&&c.mon.shiny&&!c.old.loan));
  assert.deepEqual(s,before);
  const off=await api.duelSearch(s,options(150,4,{trade:false,focus:'loan'}));
  assert.equal(off.future,null);
});
