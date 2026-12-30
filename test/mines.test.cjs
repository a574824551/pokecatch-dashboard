const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const {JSDOM,VirtualConsole}=require('jsdom');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const capture=read('Chrome扩展/read.js');
const html=read('挂机看板.html');
const bookmark=decodeURIComponent(html.match(/href="javascript:([^"]+)"/)[1]);
const at=Date.parse('2026-12-23T02:10:00Z'), origin='https://pokecatch-online.app';
const clean=value=>JSON.parse(JSON.stringify(value));
const model={};
vm.runInNewContext(['catalog','facts','sched','training','daily','elite','model','hunt','planner','pit-data','pit-sim','dispatch'].map(f=>read('src/'+f+'.js')).join('\n')+'\nconst PC_MOVE_KEYS=new Set(PC_MOVE_LIST);',model);

function save(){
  return {
    fmt:2,mz:{m:[['PRIVATE-1',6,100,0,0,0,0,{rank:3,shiny:true}],['PRIVATE-2',9,97]]},
    team:['PRIVATE-2'],dex:{6:[1],9:[1]},adv:{chapter:48},
    items:{'event-shard':116},fl:{day:'2026-12-23',used:{'f:PRIVATE-A:3':1}},
    under:{day:'2026-12-23',extra:2,sent:4,best:146,used:{'PRIVATE-1':1},
      next:{0:'volcanic',1:'galleries',2:'crystal'},slots:[
        {bay:1,theme:'flooded',end:at+60000,team:['PRIVATE-3','PRIVATE-4','f:PRIVATE-B:2'],mons:[
          {uid:'PRIVATE-3',id:643,level:100,rank:1},{uid:'PRIVATE-4',id:644,level:100},
          {uid:'f:PRIVATE-B:2',id:589,level:100,rank:5,shiny:true,lent:{name:'PRIVATE-name',from:'PRIVATE-B'}}
        ]},
        {bay:2,theme:'dark',end:at,team:['PRIVATE-2']}
      ]}
  };
}
// Synthetic cells follow the game's loan-picker layout. Headers group by friendship
// level, not by lender. The text after the dot and the portrait identify a trainer.
function cell(uid,title,rank='',lvl='Lv.100',locked=false){
  return `<div class="pc-cell${locked?' evt-lock':''}" data-uid="${uid}" title="${title}">
    ${rank?'<span class="rk-n">'+rank+'</span>':''}
    <span class="evt-lend-face"><img src="assets/sprites/shiny/6.png"></span>
    <span class="lvl${locked?' evt-cd':''}">${lvl}</span></div>`;
}
function group(level,bonus,body){
  return `<div class="evt-lend-lv"><span class="fg-g"><span class="fg-hb"><span>${level}</span></span></span>
    <b>PRIVATE-badge</b><em>${bonus}</em></div><div class="evt-lend-grid">${body}</div>`;
}
function picker(){
  return `<div id="evt-pick" class="evt-pick-back open"><div class="evt-pick" role="dialog">
    <div id="evt-team"></div><div id="evt-seg"><div class="seg"><button data-tab="pc">我的电脑</button>
    <button data-tab="lend" class="on">好友借出的 <em>3</em></button></div></div>
    <input id="evt-search" type="search"><div id="evt-pc"></div><div id="evt-lend" class="evt-lend">
    ${group(4,'战利品 +15%',[
      cell('f:PRIVATE-A:1','水箭龟 Lv.97 · PRIVATE-name 借出','II','Lv.97'),
      cell('f:PRIVATE-A:2','超级班基拉斯 Lv.100 · PRIVATE-name 借出','V','<img class="shiny-mk">Lv.100'),
      cell('f:PRIVATE-A:3','大嘴鸥 Lv.94 · 今天已借用','I','21:35:00',true),
      cell('f:PRIVATE-B:2','骑士蜗牛 Lv.100 · 今天已借用','V','21:35:00',true)
    ].join(''))}
    ${group(2,'',cell('f:PRIVATE-C:1','喷火龙 Lv.100 · 赢得关都联盟后可借用','','22:20',true)+
      cell('f:PRIVATE-C:2','暴鲤龙 Lv.99 · PRIVATE-name 借出','','Lv.99'))}
    </div></div></div>`;
}
function run(storage=save(),time=at,document,source=capture,extras={}){
  const raw=JSON.stringify(storage);
  class FixedDate extends Date{static now(){return time}}
  const localStorage={getItem(key){assert.equal(key,'gachamon-save-v1');return raw}};
  return vm.runInNewContext(source,{location:{origin},localStorage,Date:FixedDate,document,...extras});
}
function snapshot(file=save(),time=at,document){
  const view=run(file,time,document);
  assert.ok(view.result,view.error);
  return clean(view.result);
}

test('extension and bookmark project the same anonymous picker and three expedition bays',async()=>{
  const w=new JSDOM(picker(),{url:origin}).window;
  try {
    const file=save(),d=w.document,before=d.body.innerHTML,view=snapshot(file,at,d);
    let blob,filename;
    w.HTMLAnchorElement.prototype.click=function(){filename=this.download};
    run(file,at,d,bookmark,{Blob,URL:{createObjectURL(b){blob=b;return 'blob:mine-test'}},setTimeout(){}});
    assert.equal(filename,'PokeCatch-'+at+'.json');
    assert.deepEqual(JSON.parse(await blob.text()),view);
    assert.equal(d.body.innerHTML,before);
    assert.doesNotMatch(JSON.stringify(view),/PRIVATE|f:PRIVATE|data-uid|trainer|lent/);
    assert.equal(view.shards,116);
    const m=view.mines;
    assert.deepEqual([m.remaining,m.limit,m.partial],[6,10,false]);
    assert.deepEqual(m.slots.map(b=>[b.index,b.theme,b.next,b.status]),[
      [1,'volcanic',null,'idle'],[2,'flooded','galleries','active'],[3,'dark','crystal','ready']]);
    assert.equal(m.slots[1].end,at+60000);
    assert.deepEqual(m.slots[1].team,[[643,100,1,0],[644,100,0,0],[589,100,5,1]]);
    assert.deepEqual(m.slots[2].team,[[9,97,0,0]]);
    assert.deepEqual(m.used.map(x=>x[0]).sort((a,b)=>a-b),[6,9,643,644]);
    assert.equal(view.mons.some(x=>x[0]===589),false);
    assert.deepEqual(m.friends.map(x=>[x.no,x.id,x.level,x.rank,x.shiny,x.bonus,x.state]),[
      [1,9,97,2,0,15,'ready'],[1,72481,100,5,1,15,'ready'],[1,279,94,1,0,15,'used'],
      [2,589,100,5,0,15,'busy'],[3,6,100,0,0,6,'locked'],[3,130,99,0,0,6,'ready']]);
    assert.deepEqual(clean(model.validCopy(view).mines),m);
    assert.match(model.report(model.validCopy(view)),/地下剩余 6\/10[\s\S]*可借 3\/6/);
  }finally{w.close()}
});

test('import validates the mine projection and discards extraneous fields before re-export',()=>{
  const view=snapshot(),m=view.mines;
  m.remaining=34;
  m.slots[0]={...m.slots[0],theme:'PRIVATE-bad',job:'PRIVATE-job',status:'PRIVATE-status'};
  m.friends=[{no:'PRIVATE-name',id:6,level:90,rank:2,shiny:1,bonus:15,state:'PRIVATE-status',uid:'PRIVATE-123'}];
  m.used.push([9,100,5,0,'PRIVATE-2']);
  const copy=clean(model.validCopy(view));
  assert.equal(copy.mines.remaining,null);
  assert.equal(copy.mines.slots[0].theme,null);
  assert.equal(copy.mines.friends[0].state,'unknown');
  assert.equal(copy.mines.friends[0].bonus,15);
  assert.doesNotMatch(JSON.stringify(copy),/PRIVATE/);
});

test('empty, hidden, incomplete and filtered loan lists are distinguishable',()=>{
  const w=new JSDOM(picker()).window;
  try{
    const d=w.document,l=d.querySelector('#evt-lend'),readPicker=()=>snapshot(save(),at,d).mines;
    l.hidden=true;assert.equal(readPicker().friends,null);l.hidden=false;
    d.querySelector('#evt-search').value='PRIVATE';assert.equal(readPicker().partial,true);
    d.querySelector('#evt-search').value='';
    d.querySelector('#evt-lend .pc-cell').title='新形态 Lv.100 · PRIVATE';
    assert.equal(readPicker().partial,true);assert.equal(readPicker().friends.length,5);
    d.querySelector('[data-tab="lend"] em').textContent='0';
    l.innerHTML='<p class="pg-empty">登录后即可借用好友的宝可梦。</p>';
    assert.equal(readPicker().friends,null);
    l.innerHTML='<p class="pg-empty">你的好友暂时没有借出宝可梦。</p>';
    assert.deepEqual(readPicker().friends,[]);
    d.querySelector('#evt-pick').classList.remove('open');assert.equal(readPicker().friends,null);
  }finally{w.close()}
});

test('Paris midnight follows the short and long daylight-saving days and preserves in-flight teams',()=>{
  for(const [day,open,close] of [
    ['2026-03-29','2026-03-28T23:00Z','2026-03-29T22:00Z'],
    ['2026-10-25','2026-10-24T22:00Z','2026-10-25T23:00Z'],
    ['2026-12-23','2026-12-22T23:00Z','2026-12-23T23:00Z']]){
    const file=save(),end=Date.parse(close);
    file.under.day=day;file.under.sent=10;file.under.slots.length=1;file.under.slots[0].end=end+1000;
    const start=snapshot(file,Date.parse(open)).mines,before=snapshot(file,end-1).mines,after=snapshot(file,end).mines;
    assert.equal(start.resetAt,end);assert.equal(before.resetAt,end);
    assert.equal(before.remaining,0);assert.equal(after.remaining,10);
    assert.ok(before.used.some(x=>x[0]===6));assert.equal(after.used.some(x=>x[0]===6),false);
    assert.equal(after.slots[1].status,'active');assert.ok(after.used.some(x=>x[0]===643));
  }
  for(const [extra,limit] of [[0,8],[1,9],[2,10],[3,10]]){
    const m=snapshot({...save(),under:{extra,sent:1}}).mines;
    assert.deepEqual([m.slots.length,m.limit,m.remaining],[extra+1,limit,limit-1]);
  }
  assert.equal(snapshot({...save(),under:{extra:2}}).mines.remaining,null);
});

test('built extension filters by lender number, availability and shiny state and reads old summaries',async()=>{
  const game=new JSDOM(picker()),view=snapshot(save(),at,game.window.document);
  game.window.close();
  const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e));
  const w=new JSDOM(read('Chrome扩展/index.html'),{url:'chrome-extension://pc/index.html?tab=42',runScripts:'dangerously',virtualConsole:vc}).window;
  const el=id=>w.document.getElementById(id),input=(id,value)=>{el(id).value=value;el(id).dispatchEvent(new w.Event('input'))};
  try {
    let request;
    w.chrome={runtime:{onMessage:{addListener(){}}},scripting:{executeScript:async q=>{request=q;return [{result:{result:view}}]}}};
    const script=w.document.createElement('script');script.textContent=read('Chrome扩展/app.js');w.document.body.appendChild(script);
    await new Promise(res=>setImmediate(res));
    assert.equal(request.target.tabId,42);assert.deepEqual(clean(request.files),['read.js']);
    assert.match(el('mineSummary').textContent,/水淹/);
    el('openMines').click();
    assert.equal(el('mines').hidden,false);assert.equal(el('mineSlots').children.length,3);
    assert.match(el('tripsLeft').textContent,/6 \/ 10/);
    assert.match(el('friendCount').textContent,/3 位好友.*3 \/ 6/);
    assert.match(el('friendCards').firstElementChild.textContent,/★ 超级班基拉斯.*可借.*15%/);
    input('friendSearch','#1');assert.equal(el('friendCards').children.length,3);
    input('friendFilter','ready');assert.equal(el('friendCards').children.length,2);
    el('friendShiny').click();assert.equal(el('friendCards').children.length,1);
    input('friendSearch','水箭龟');assert.match(el('friendCards').textContent,/没有符合/);
    el('friendShiny').click();assert.match(el('friendCards').textContent,/水箭龟/);
    const legacy={...view};delete legacy.mines;w.accept(legacy);
    assert.match(el('tripsLeft').textContent,/未读取/);
    assert.match(el('friendCount').textContent,/未读取/);
    assert.doesNotMatch(el('friendCards').textContent,/水箭龟/);
    assert.equal(el('friendFilters').hidden,true);assert.deepEqual(errors,[]);
  }finally{w.close()}
});
