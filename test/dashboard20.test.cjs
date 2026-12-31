const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const page=read('挂机看板.html'),capture=read('Chrome扩展/read.js');
const time=Date.UTC(2026,11,31,3);
function extract(p={},extra={}){
 const m=(id,shiny=false,sup=false)=>({mon:{id,shiny,uid:'private'+id,level:100},sup:+sup,at:time});
 const s={adv:{gifts:{spiritomb:1}},items:{'belue-berry':9},dex:{},trainer:{since:12,id:'PRIVATE-token'},
  mons:[{id:132,level:73},{id:658,level:37,shiny:true},{id:701,level:5,shiny:true},{id:442,level:100}],
  pension:{mons:[m(6,true),m(132,false,true),m(113,false,true)],pts:55000,laid:101,eggs:[],...p},...extra};
 const r=vm.runInNewContext(capture,{location:{origin:'https://pokecatch-online.app'},localStorage:{getItem(){return JSON.stringify(s)}}});
 assert.ok(r.result);assert.doesNotMatch(JSON.stringify(r),/PRIVATE|private|trainer|uid/);
 return {...JSON.parse(JSON.stringify(r.result)),at:time};
}
function withPage(cb){
 const vc=new VirtualConsole(),errors=[];vc.on('jsdomError',e=>errors.push(e.message));
 const w=new JSDOM(page,{runScripts:'dangerously',virtualConsole:vc,url:'file:///test.html',beforeParse:w=>w.Date.now=()=>time}).window;
 const el=id=>w.document.getElementById(id);
 try{cb(w,el,id=>el(id).textContent);assert.deepEqual(errors,[])}finally{w.close()}
}
test('2.0 recognises a real twin, reserves both berries in time, and retires older projections',()=>withPage((w,el,txt)=>{
 const s=extract();assert.equal(s.extractVersion,21);assert.ok(s.nursery.dittoPlan.eligible);
 s.eggPlan.rows=Array.from({length:100},(_,i)=>[0,4,i===1?1:0]);delete s.eggPlan.spiky;s.nursery.twins=[2];
 w.accept(s);w.show('nursery');
 assert.match(txt('parkView'),/吉利蛋.*双蛋概率 5%/);assert.match(txt('eggAction'),/建议补喂 2 颗.*第 1 颗前 ×2/);
 assert.match(txt('eggRows'),/第二颗.*同窝共 2/);assert.match(txt('dittoGuide'),/0.1953%/);
 w.accept({...s,extractVersion:19});assert.ok(el('eggDetail').hidden);assert.ok(!el('compat').hidden);assert.equal(w.validCopy(s).eggNext,null);
 assert.equal(w.validCopy({...s,extractVersion:19}).eggPlan,null);
}));
test('compare only new eggs, never verify a model against itself',()=>withPage((w,el,txt)=>{
 const s=extract();w.accept(s);w.show('nursery');
 const twin=s.nursery.twins.includes(2);
 const b=extract({laid:twin?103:102,eggs:[{id:4,sp:2,pa:{},k:101,...(twin?{two:{k:102}}:{})}]});
 b.at=time+1;w.accept(b);assert.match(txt('parkView'),/未记录颜色/);
 b.at++;b.eggs[0]=[4,s.eggPlan.rows[0][2]===2,true];w.accept(b);assert.match(txt('parkView'),/蛋种与颜色相符/);
 b.at++;b.eggs[0][1]=!b.eggs[0][1];w.accept(b);assert.match(txt('parkView'),/闪光结果不符/);
}));
test('two-boss preparation finds a trade without sacrificing the only parent, and explains Ditto',()=>withPage((w,el,txt)=>{
 const s=extract();w.accept(s);w.show('budget');
 assert.match(el('sparkSteps').querySelector('[data-shine="442"]').parentElement.textContent,/花岩怪.*甲贺忍蛙.*呱呱泡蛙.*摔角鹰人/);
 assert.equal(txt('sparkSteps').match(/摔角鹰人/g)?.length,1);
 el('sparkSteps').querySelector('[data-shine="442"]').click();assert.match(txt('exSummary'),/花岩怪/);
 el('exQuery').value='132';el('exQuery').dispatchEvent(new w.Event('input'));
 assert.match(txt('exSummary'),/百变怪不开放异色交换/);
 el('exSummary').querySelector('button').click();assert.equal(el('nursery').hidden,false);
 w.show('budget');for(const x of ['73801','73821','77191','71501']){el('sparkGroup').value=x;el('sparkGroup').dispatchEvent(new w.Event('change'));assert.ok(txt('sparkSteps').length)}
 const s2={...s,mons:[...s.mons,[442,100,3,1,0]],gems:{'dark:2':4}};
 w.accept(s2);assert.match(txt('sparkSteps'),/花岩怪已有闪光/);assert.doesNotMatch(txt('sparkSteps'),/换★花岩怪/);
}));
