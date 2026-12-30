const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom');
const source=k=>fs.readFileSync(path.join(__dirname,'..','src',k+'.js'),'utf8');
const api={};
vm.runInNewContext(['catalog','facts','training','daily','elite','model','hunt','mines','breeding','nursery','hunt-read','capture'].map(source).join('\n')+
  '\nconst PC_MOVE_KEYS=new Set(Object.keys(PC_FACTS.moves)),PC_LABELS={6:DB.mon[6][0]};this.label=mineName;',api);
const at=Date.parse('2026-12-28T06:00:00Z'),clean=x=>JSON.parse(JSON.stringify(x));
const capture=s=>clean(api.extractPC(s,at)),valid=raw=>clean(api.validCopy(raw));
const fixture=()=>({fmt:2,dex:{6:[1]},adv:{unlocked:65},tower:{bp:2495},
  mz:{m:[['PRIVATE-A',6,100],['PRIVATE-B',6,100]]},
  under:{extra:3,day:'2026-12-28',sent:4,top:220,best:140,used:{'PRIVATE-B':1},
    next:['hideout','volcanic','crystal','ossuary'],slots:[]}});

test('all twelve themes round-trip as current, pending and idle slots',()=>{
  const keys=['hideout','volcanic','crystal','ossuary','lush','industrial','frozen','meteor','galleries','ancient','flooded','dark'];
  assert.deepEqual(keys.map(api.label),['巢穴','火山','水晶','骸骨','繁茂','工业','冰封','陨石','普通坑道','远古','水淹','幽暗']);
  for(let n=0;n<keys.length;n+=4){
    const s=fixture(),four=keys.slice(n,n+4);
    s.under.next=four;
    assert.deepEqual(valid(capture(s)).mines.slots.map(q=>q.theme),four);
    s.under.slots=four.map((_,bay)=>({bay,theme:keys[(n+4+bay)%12],end:at+1000,team:[]}));
    const m=valid(capture(s)).mines;
    assert.deepEqual(m.slots.map(q=>q.next),four);
    assert.deepEqual(m.slots.map(q=>q.theme),s.under.slots.map(q=>q.theme));
  }
});

test('a record exports only the highest clear, start, count, species, colour and loan flags',()=>{
  const s=fixture(),team=[['PRIVATE-C',6,1],['PRIVATE-D',9,0],['f:PRIVATE-X:1',103,1]];
  s.under.log={industrial:{n:6,t:[[190,100,at,team],[285,150,at-1,team],[300,1,at,[]]]},
    hideout:{n:1,t:[[300,1,at,team.slice(0,2)]]},'PRIVATE-extra':{n:1,t:[[99,1,at,team]]}};
  const view=capture(s),expected={industrial:{runs:6,best:285,from:150,team:[[6,1,0],[9,0,0],[103,1,1]]}};
  assert.deepEqual(view.mines.records,expected);
  assert.doesNotMatch(JSON.stringify(view),/PRIVATE/);
  const m=view.mines;
  m.records.industrial.team[0].push('PRIVATE-uid');
  m.records.industrial.nickname='PRIVATE-name';
  m.records.frozen={...expected.industrial,best:1001};
  m.records.meteor={...expected.industrial,team:[[6,0,0],['PRIVATE-uid',6,1],[103,1,1]]};
  m.records.unrecognized=expected.industrial;
  assert.deepEqual(valid(view).mines.records,expected);
  assert.doesNotMatch(JSON.stringify(valid(view)),/PRIVATE/);
});

test('tower BP, historical depth and highest completed region are separate from current map and record',()=>{
  const s=fixture(),view=valid(capture(s));
  assert.deepEqual([view.bp,view.underBest,view.mines.deepest,view.mines.progressDex],[2495,140,220,493]);
  s.under.best=275;s.tower.bp=0;
  s.adv={badges:['Maître Johto','Maître Unys']};
  assert.equal(valid(capture(s)).bp,0);
  assert.equal(valid(capture(s)).mines.deepest,275);
  assert.equal(valid(capture(s)).mines.progressDex,649);
  for(const [unlocked,end] of [[1,151],[29,151],[30,251],[48,386],[65,493],[83,649],[101,721]]){
    s.adv={unlocked};
    assert.equal(capture(s).mines.progressDex,end);
  }
  s.adv={};s.tower.bp='PRIVATE';
  assert.equal(capture(s).bp,null);assert.equal(capture(s).mines.progressDex,null);
  delete view.bp;
  for(const k of ['records','usedIndices','deepest','progressDex'])delete view.mines[k];
  const legacy=valid(view);
  assert.equal(legacy.bp,null);assert.equal(legacy.mines.deepest,null);
  assert.equal(legacy.mines.usedIndices,null);assert.deepEqual(legacy.mines.records,{});
});

test('identical copies retain anonymous spent indices and recalled teams are immediately ready',()=>{
  const s=fixture();
  s.under.slots=[{bay:2,theme:'industrial',recalled:at-500,end:at+3600000,mons:[
    {uid:'PRIVATE-C',id:9,rank:4,level:99},{uid:'f:PRIVATE-X:2',id:6,level:100,lent:true}]}];
  const view=capture(s),m=valid(view).mines;
  assert.deepEqual(m.usedIndices,[1,2]);
  assert.deepEqual(m.used,[[6,100,0,0],[9,99,4,0]]);
  assert.equal(m.slots[2].status,'ready');assert.equal(m.slots[2].end,at-500);
  for(const indices of [[1,1],[1],[1,'PRIVATE'],[1,3],[2,1]]){
    view.mines.usedIndices=indices;
    assert.equal(valid(view).mines.usedIndices,null);
  }
  s.under.day='2026-12-27';
  assert.deepEqual(valid(capture(s)).mines.usedIndices,[2]);
});

test('the visible picker shares each lender quota even when previously used loans are hidden',()=>{
  const s=fixture(),used={'f:PRIVATE-A:hidden1':1,'f:PRIVATE-A:hidden2':1};
  s.fl={day:'2026-12-28',used};
  const cells=['A:1','A:2','B:1'].map(k=>
    '<div class="pc-cell" title="喷火龙 Lv.100" data-uid="f:PRIVATE-'+k+'"></div>').join('');
  const w=new JSDOM('<div id="evt-pick" class="open"><div id="evt-seg"><button class="on" data-tab="lend"></button></div>'+
    '<div id="evt-lend"><div class="evt-lend-grid">'+cells+'</div></div></div>').window;
  const rows=()=>valid(clean(api.extractPC(s,at,w.document))).mines.friends;
  try{
    assert.deepEqual(rows().map(f=>[f.no,f.left,f.state]),[[1,1,'ready'],[1,1,'ready'],[2,3,'ready']]);
    assert.doesNotMatch(JSON.stringify(rows()),/PRIVATE/);
    used['f:PRIVATE-A:hidden3']=1;
    assert.deepEqual(rows().map(f=>[f.left,f.state]),[[0,'used'],[0,'used'],[3,'ready']]);
    s.fl.day='2026-12-27';
    assert.deepEqual(rows().map(f=>f.left),[3,3,3]);
    delete s.fl;
    assert.deepEqual(rows().map(f=>f.left),[null,null,null]);
    const m=capture(s);
    m.mines.friends=[{id:6,no:1,left:0,state:'ready'},{id:6,no:2,left:4,state:'ready'},{id:6,no:3,state:'ready'}];
    assert.deepEqual(valid(m).mines.friends.map(f=>[f.left,f.state]),[[0,'used'],[null,'ready'],[null,'ready']]);
  }finally{w.close()}
});
