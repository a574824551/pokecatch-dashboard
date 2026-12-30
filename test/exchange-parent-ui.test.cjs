const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
test('补亲本页切换时间与口径、查看换法和图鉴，导入新档后排除新获得的家族',()=>{
  const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e));
  const w=new JSDOM(read('挂机看板.html'),{runScripts:'dangerously',url:'file:///demo.html',virtualConsole:vc}).window;
  const el=id=>w.document.getElementById(id),txt=id=>el(id).textContent;
  const change=(id,str,event='change')=>{el(id).value=str;el(id).dispatchEvent(new w.Event(event))};
  const click=q=>w.document.querySelector(q).click();
  try{
    w.Date.now=()=>Date.UTC(2026,11,30,11);
    const s={at:w.Date.now(),schema:'pc-view-1',chapter:101,extractVersion:17,mons:[[658,30,0,1,0],[19,33,0,1,0],[701,5,0,1,0],[537,50,0,1,0]],dex:[19,658,701,537],spark:[19,658,701,537],parents:[]};
    w.show('exchange');click('#epDiscover');assert.ok(!el('epEmpty').hidden);assert.ok(el('epData').hidden);
    w.accept(s);assert.match(txt('epHeat'),/旧摘要/);assert.ok(!el('epData').hidden);
    change('epSearch','679','input');
    assert.match(txt('epRank'),/双剑鞘.*独剑鞘.*小拉达.*拉达.*圆蝌蚪/);
    click('[data-ep-detail="679"]');assert.match(txt('epInfo679'),/坚盾剑怪/);
    assert.ok(el('epInfo679').querySelectorAll('.epNew').length);
    const count=el('epRow679').querySelector('.epMeter strong').textContent;
    click('[data-ep-time="3"]');assert.match(txt('epHeat'),/1\.00/);
    assert.ok(+el('epRow679').querySelector('.epMeter strong').textContent<+count);
    click('[data-ep-time="0"]');change('epCountMode','dex');assert.match(txt('epCount'),/同编号/);
    click('#epRow679 .epBuy');assert.equal(el('exTarget').value,'680');assert.ok(el('epPage').hidden);
    w.show('nursery');click('[data-ep-go="missing"]');assert.ok(!el('epPage').hidden);
    change('epSearch','<a>','input');assert.ok(!el('epRank').querySelector('a'));
    w.accept({...s,at:s.at+500,mons:s.mons.concat([[680,15,0,1,0]]),spark:s.spark.concat([680])});
    change('epSearch','独剑鞘','input');assert.match(txt('epRank'),/没有符合/);
    change('epSearch','','input');el('epMore').click();assert.ok(el('epRank').querySelectorAll('.epRow').length>8);
    click('[data-ep-tier="2"]');assert.equal(el('epTier').value,'2');
    assert.deepEqual(errors,[]);
  }finally{w.close()}
});
