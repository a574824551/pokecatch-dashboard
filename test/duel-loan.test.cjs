const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {JSDOM}=require('jsdom');
const src=k=>fs.readFileSync(path.join(__dirname,'..','src',k+'.js'),'utf8');
const api={};
vm.runInNewContext(['catalog','facts','training','daily','elite','model','hunt','mines','breeding','nursery','hunt-read','capture']
  .map(src).join('\n')+'\nconst PC_MOVE_KEYS=new Set(Object.keys(PC_FACTS.moves)),PC_LABELS={409:"战槌龙",589:"骑士蜗牛",6:"喷火龙"};',api);
const at=Date.parse('2026-12-31T02:00Z'),plain=x=>JSON.parse(JSON.stringify(x));
const view=(s,doc)=>plain(api.extractPC(s,at,doc));
const copy=(uid,id=409)=>({uid,id,rank:5,level:100,shiny:true,sb:14,
  taste:{h:'spe',up:{atk:24.5,spd:0.5},n:4,note:'PRIVATE'},lent:{from:'PRIVATE',name:'PRIVATE'},ban:['PRIVATE']});
const fixture=()=>({
  adv:{unlocked:101},dex:{},mons:[],under:{day:'2026-12-31',slots:[],sent:0},
  fl:{day:'2026-12-31',used:{'f:PRIVATE-A:old':1},copies:{
    'f:PRIVATE-A:1':copy('f:PRIVATE-A:1'),
    'f:PRIVATE-B:1':{...copy('f:PRIVATE-B:1',589),sb:0,taste:{h:'spa',up:{atk:25}}}
  }}
});
function cell(uid,extra='',id=409){
  return '<div class="pc-cell" data-uid="'+uid+'" title="战槌龙 Lv.100 · PRIVATE">'+
    '<span class="rk-n">Ⅴ</span><span class="evt-lend-face"><img src="assets/pokemon/shiny/6.png"></span>'+
    '<img src="assets/pokemon/shiny/'+id+'.png?rev=9">'+extra+'</div>';
}
function picker(body,team='',total=2){
  return new JSDOM('<div id="evt-pick" class="open"><div id="evt-team">'+team+'</div>'+
    '<div id="evt-seg"><button data-tab="lend" class="on">好友借出的 <em>'+total+'</em></button></div>'+
    '<div id="evt-lend"><div class="evt-lend-lv"><span class="fg-hb"><span>2</span></span><em></em></div>'+
    '<div class="evt-lend-grid">'+body+'</div></div></div>').window;
}
test('visible loan grid and chosen boss slot join the matching local copies without exporting personal data',()=>{
  const s=fixture();delete s.under;
  const team='<div class="slot filled lent" data-uid="f:PRIVATE-B:1" title="PRIVATE">'+
    '<span class="rk-n">V</span><img src="assets/pokemon/shiny/589.png"><span class="lv">100</span></div>';
  const w=picker(cell('f:PRIVATE-A:1')+cell('f:PRIVATE-A:2'),team);
  try{
    const before=JSON.stringify(s),markup=w.document.body.innerHTML;
    const out=view(s,w.document),m=out.mines,loans=m.friends;
    assert.equal(m.limit,null);assert.deepEqual(m.slots,[]);
    assert.deepEqual(loans.map(r=>[r.no,r.id,r.shiny,r.rank,r.bonus,r.sb,r.left,r.state]),[
      [1,409,1,5,6,14,2,'ready'],[1,409,1,5,6,null,2,'ready'],[2,589,1,5,null,0,3,'ready']]);
    assert.deepEqual(loans[0].taste,{h:'spe',up:{atk:24.5,spd:.5}});
    assert.equal(loans[1].taste,null);assert.deepEqual(loans[2].taste,{h:'spa',up:{atk:25}});
    assert.equal(JSON.stringify(s),before);assert.equal(w.document.body.innerHTML,markup);
    assert.deepEqual(plain(api.validCopy(out)).mines,m);
    assert.doesNotMatch(JSON.stringify(out),/PRIVATE|data-uid|trainer|lent|copies|\.png/);
  }finally{w.close()}
});
test('closed picker keeps only selected local records as partial and never treats stale selections as available',()=>{
  const s=fixture();
  assert.equal(view(s).mines.friends,null);
  s.eventTeams={'zone:717':['f:PRIVATE-A:1','f:PRIVATE-A:1','f:PRIVATE-C:3']};
  const m=view(s).mines;
  assert.equal(m.partial,true);assert.equal(m.friends.length,1);
  assert.equal(m.friends[0].state,'unknown');assert.equal(m.friends[0].sb,14);
  s.fl.used['f:PRIVATE-A:1']=1;assert.equal(view(s).mines.friends[0].state,'used');
  s.under.slots=[{end:at+10000,team:['f:PRIVATE-A:1']}];
  assert.equal(view(s).mines.friends[0].state,'busy');
  assert.doesNotMatch(JSON.stringify(view(s)),/PRIVATE|data-uid/);
});
test('same species from a different lender, changed level, malformed bonus and invalid tastes are never inferred',()=>{
  const w=picker(cell('f:PRIVATE-A:1')+cell('f:PRIVATE-D:1'));
  try{
    const s=fixture(),m=s.fl.copies['f:PRIVATE-A:1'],read=()=>view(s,w.document).mines.friends;
    m.level=99;assert.ok(read().every(f=>f.sb===null&&f.taste===null));
    m.level=100;m.sb=21;m.taste.h='PRIVATE';assert.equal(read()[0].sb,null);assert.equal(read()[0].taste,null);
    m.sb=0;m.shiny=false;assert.equal(read()[0].sb,null);
    m.shiny=true;m.uid='f:PRIVATE-D:1';assert.ok(read().every(f=>f.sb===null));
    w.document.querySelector('#evt-seg button').classList.remove('on');
    assert.equal(view(s,w.document).mines.friends,null);
  }finally{w.close()}
});
test('import strips non-stat fields, keeps zero distinct from unknown and accepts legacy rows',()=>{
  const old={no:1,left:2,id:409,level:100,rank:5,shiny:1,bonus:6,state:'ready'};
  const opts=[{}, {sb:0,taste:{h:'atk',up:{spa:.25,spd:1,PRIVATE:'text'},PRIVATE:'text'}},
    {sb:'10',taste:{h:'PRIVATE'}},{sb:-1},{sb:3.5},{sb:25},{sb:12,shiny:0},{sb:20,left:0}];
  const rows=opts.map(opt=>({...old,uid:'PRIVATE',...opt}));
  const m=plain(api.validMines({slots:[],friends:rows}));
  assert.deepEqual(m.friends.map(x=>x.sb),[null,0,null,null,null,null,null,20]);
  assert.equal(m.friends[0].taste,null);assert.deepEqual(m.friends[1].taste,{h:'atk',up:{spa:.25,spd:1}});
  assert.equal(m.friends.at(-1).state,'used');assert.doesNotMatch(JSON.stringify(m),/PRIVATE|text/);
  assert.deepEqual(plain(api.validMines(m)),m);
});
