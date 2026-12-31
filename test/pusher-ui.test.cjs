const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM,VirtualConsole}=require('jsdom');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
function dashboard(){
  const errors=[],log=new VirtualConsole();log.on('jsdomError',e=>errors.push(e));
  const w=new JSDOM(read('挂机看板.html'),{runScripts:'dangerously',url:'file:///index.html#pusher',virtualConsole:log}).window;
  const el=id=>w.document.getElementById(id),txt=id=>el(id).textContent;
  const change=(id,value,type='change')=>{el(id).value=value;el(id).dispatchEvent(new w.Event(type))};
  const click=q=>w.document.querySelector(q).click();
  return {w,el,txt,click,change,errors};
}
function snapshot(){
  const s={trainer:{id:'pusher-fixture',since:1357},mons:[],adv:{unlocked:48,chapter:1},dex:{},items:{coin:120},
    mega:{g:{alakazite:[1,0]},s:{}},travel:{to:['johto','hoenn','sinnoh']},
    casino:{push:{k:0,mc:3297,tb:{gg:48,t:6,c:[[1140,1220,'it:gem:ice.3'],[2181,2002,0]],a:[]}}}};
  const raw=JSON.stringify(s);
  const r=vm.runInNewContext(read('Chrome扩展/read.js'),{location:{origin:'https://pokecatch-online.app'},localStorage:{getItem:()=>raw}});
  assert.equal(r.result.extractVersion,21);
  return JSON.parse(JSON.stringify(r.result));
}
test('推币机可用示例学习瞄准，模拟数据不进入旧档，手动校正随记数失效',()=>{
  const {w,el,txt,click,change,errors}=dashboard();
  try{
    assert.ok(!el('pusher').hidden&&el('psWork').hidden);
    assert.match(txt('psHelp'),/2\.1/);
    click('#psDemo');assert.match(txt('psAt'),/示例/);assert.match(txt('psFocus'),/传说冰/);
    assert.match(txt('psAim'),/48%.*0.78 秒.*0.82 秒/);
    click('#psPractice');assert.ok(!el('psRun').hidden);
    click('#psNext button');assert.ok(el('psRun').hidden);assert.match(txt('psFocus'),/光之石.*13 枚.*130 代币.*×10 按 1 次，×1 按 3 次/);
    click('#psArrive');assert.equal(el('psUsed').value,'13');assert.match(txt('psAim'),/等待/);
    el('psSvg').getScreenCTM=()=>({a:2,d:2,e:10,f:20});
    el('psSvg').dispatchEvent(new w.MouseEvent('click',{clientX:410,clientY:440,bubbles:true}));
    assert.match(txt('psAim'),/已进右侧绿槽/);
    el('psSvg').dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));
    assert.match(txt('psFocus'),/已校正/);
    click('[data-coins="1"]');assert.match(txt('psAim'),/等待/);
    click('#psZero');change('psKind','legend');change('psFind','不存在','input');
    assert.ok(el('psPick').disabled);assert.ok(el('psPractice').hidden);
    w.accept({schema:'pc-view-1',extractVersion:18,at:Date.now(),mons:[],dex:[]});
    assert.ok(el('psWork').hidden);assert.equal(txt('psBoard'),'');assert.match(txt('psHelp'),/旧摘要/);
    assert.deepEqual(errors,[]);
  }finally{w.close()}
});
test('1.9 导入保留出奖序列、老虎机和交换，选中的下一个目标能跟随新摘要落台',()=>{
  const {w,el,txt,click,change,errors}=dashboard();
  try{
    const s=snapshot();w.accept(s);
    const copy=w.validCopy(s);
    assert.ok(copy.slots&&copy.trade);assert.equal(copy.pusher.next.length,200);
    assert.match(w.report(copy,null),/预计上台 第2枚 雷之石/);
    assert.match(txt('psNext'),/2 枚雷之石.*4 枚胡地超级石.*52 枚/);
    assert.match(txt('psMega'),/普通.*异色/);
    click('#psMore');assert.equal(el('psList').children.length,202);
    change('psKind','stone');change('psFind','雷之石','input');assert.match(txt('psFocus'),/2 枚上台/);
    click('[data-coins="1"]');assert.match(txt('psFocus'),/再投 1 枚/);
    const next=structuredClone(s);
    next.at+=60000;next.pusher.gauge=0;next.pusher.k+=1;next.pusher.next.shift();next.pusher.next.push(['fire-stone',null]);
    next.pusher.board.push([135,215,'thunder-stone',null,0]);
    w.accept(next);assert.equal(el('psUsed').value,'0');assert.match(txt('psFocus'),/雷之石.*已在台上/);
    assert.match(txt('psAim'),/红色失分通道/);assert.ok(el('psPractice').hidden);
    assert.equal(s.pusher.gauge,48);
    click('[data-page="casino"]');click('#casino [data-jump="pusher"]');
    assert.ok(!el('pusher').hidden);assert.deepEqual(errors,[]);
  }finally{w.close()}
});
