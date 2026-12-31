const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const fresh=()=>({at:Date.UTC(2026,11,30,8),schema:'pc-view-1',extractVersion:20,chapter:101,trade:{fav:[2]},
  mons:[[19,33,0,1,0],[48,31,0,1,0],[535,15,0,1,0],[658,37,0,1,0],[3,100,5,1,0],[537,100,0,1,0],[19,45,0,0,0],[74481,10,5,1,-1]],
  dex:[19,48,658,530],spark:[19,48,658],parents:[[132,0],[445,1],[74481,1],[6,1]],
  nursery:{legacy:false,level:8,points:45000,slots:4,nests:4,supportSlots:2,progressMs:0,supports:[{slot:0,rank:0,until:null}],eggs:[],layMinutes:240,hatchMinutes:270,shinyMult:1,twinPct:0,autoFeed:false,autoBerry:false,twins:[],
    dittoPlan:{eligible:false,natural:null,naturalTwin:false,boosted:null,boostedTwin:false}},
  eggPlan:{laid:100,waiting:0,queued:0,stock:3,reason:null,rows:Array.from({length:100},(_,i)=>[2,447,i===4?1:0])}});
test('交换页可筛选、比较、保护和试排亲本，旧档不复用收藏信息',()=>{
  const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e));
  const w=new JSDOM(read('挂机看板.html'),{runScripts:'dangerously',url:'file:///example.html',virtualConsole:vc}).window;
  const el=id=>w.document.getElementById(id),txt=id=>el(id).textContent;
  const change=(id,str,event='input')=>{el(id).value=str;el(id).dispatchEvent(new w.Event(event))};
  try{
    w.show('exchange');assert.ok(el('exList').hidden);assert.match(txt('exNotice'),/导入/);
    const s=fresh();w.accept(s);assert.equal(el('exTarget').value,'369');
    assert.match(txt('exBest'),/小拉达.*拉达.*古空棘鱼/);assert.match(txt('exLocked'),/收藏/);
    assert.match(txt('exOpportunity'),/105.*靛莓果/);
    change('exRoute','evolve');assert.match(txt('exOffers'),/摩鲁蛾/);
    change('exRoute','all');change('exFindOwn','小拉达');assert.doesNotMatch(txt('exOffers'),/摩鲁蛾/);
    change('exFindOwn','');change('exQuery','#530');assert.equal(el('exTarget').value,'530');
    assert.match(txt('exOpportunity'),/甲贺忍蛙/);assert.match(txt('exHatches'),/呱呱泡蛙/);
    el('exHatches').querySelector('button[data-ex-parent]').click();assert.match(txt('exOpportunity'),/试排/);el('exResetEgg').click();
    el('exFamily').querySelector('[data-ex-target="529"]').click();assert.equal(el('exTarget').value,'529');
    change('exQuery','古空棘鱼');el('exPlain').click();assert.match(txt('exNotice'),/普通色/);
    el('exStar').click();assert.match(txt('exNotice'),/收藏/);
    change('exQuery','<img src=x>');assert.equal(el('exTarget').value,'0');assert.equal(el('exchange').querySelector('img'),null);
    change('exQuery','369');w.accept({...s,extractVersion:17,trade:undefined});assert.match(txt('exNotice'),/旧摘要/);assert.match(txt('exOpportunity'),/重新提取/);
    assert.doesNotMatch(txt('exLocked'),/收藏/);w.show('nursery');assert.match(txt('exNursery'),/呱呱泡蛙/);
    assert.deepEqual(errors,[]);
  }finally{w.close()}
});
