const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
test('评分总览可直接打开、同系搜多只、按色筛选排序、导出及返回原位置',()=>{
  const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e));
  const w=new JSDOM(read('挂机看板.html'),{runScripts:'dangerously',url:'file:///demo.html#scores',virtualConsole:vc}).window;
  const el=id=>w.document.getElementById(id),txt=id=>el(id).textContent;
  const change=(id,str,event='change')=>{el(id).value=str;el(id).dispatchEvent(new w.Event(event))};
  const click=q=>w.document.querySelector(q).click();
  try{
    assert.ok(!el('scores').hidden);assert.ok(el('xrBody').rows.length>700);
    assert.doesNotMatch(txt('xrHead'),/我的分/);
    change('xrQ','黏黏宝，#679 656','input');
    assert.equal(el('xrBody').rows.length,3);
    el('xrFamily').click();assert.match(txt('xrBody'),/双剑鞘/);
    click('[data-xr-id="704"]');assert.equal(el('exTarget').value,'704');
    click('#xrShortcut');assert.equal(el('xrQ').value,'黏黏宝，#679 656');
    const s={at:Date.UTC(2026,11,30,9),schema:'pc-view-1',chapter:101,extractVersion:18,trade:{iv:{0:186,1:0}},mons:[[19,34,0,1,0],[19,35,0,1,0],[8,20,0,0,0]],dex:[8,19],spark:[19],parents:[]};
    w.accept(s);change('xrQ','','input');change('xrScope','own');
    assert.match(txt('xrHead'),/我的分/);assert.match(txt('xrBody'),/小拉达.*持有 ×2/);assert.equal(el('xrBody').rows.length,1);
    const csv=w.xrCSV();assert.equal(csv.split('\r\n').length,2);assert.match(csv,/小拉达/);assert.doesNotMatch(csv,/卡咪龟/);
    click('#xrPlain');assert.match(txt('xrBody'),/卡咪龟/);assert.doesNotMatch(txt('xrHead'),/我的分|18 天后/);
    click('#xrStar');change('xrScope','tier');assert.match(txt('xrHead'),/升档后最高/);assert.match(txt('xrBody'),/戴鲁比/);
    click('[data-xr-field="evo"]');assert.equal(el('xrSort').value,'evo');
    change('xrQ','<img>','input');assert.ok(el('xrExport').disabled);assert.ok(!el('xrEmpty').hidden);
    assert.deepEqual(errors,[]);
  }finally{w.close()}
});
