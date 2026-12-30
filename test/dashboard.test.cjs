const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const runtime=read('Chrome扩展/read.js');
const at=Date.UTC(2026,11,20,3,20);
const fake={fmt:2,trainer:{id:'PRIVATE-FAKE',since:1512531000},name:'fake-name',tokens:'no',money:190,stats:{battles:80},team:['test-1','test-2'],mz:{dx:1,m:[['test-1',6,100,1,0,0,5,{shiny:true,rank:2}],['test-2',248,92]]},adv:{chapter:1,nodes:[{type:'wild'},{type:'wild'}],speed:4},dex:Object.fromEntries(Array.from({length:151},(_,i)=>[i+1,[1,null,0,+(i===5)]])),wildN:1000,
under:{gems:{'fire:2':4,'token':999},best:130,stoneDry:44},mega:{g:{'charizardite-x':[0,1]},s:{pinsirite:[1,0]},nd:{charizardite:99},dry:{pidgeotite:{n:29,s:9}},qb:{gengarite:77},wait:{ampharosite:0},qd:{gengarite:34}},pension:{laid:184,mons:[{mon:{id:132}},{mon:{id:248,shiny:true}}],eggs:[{id:246,k:183,shiny:false}]}};
const cap=f=>vm.runInNewContext(runtime,{location:{origin:'https://pokecatch-online.app'},localStorage:{getItem(k){assert.equal(k,'gachamon-save-v1');return JSON.stringify(f)}}});
const snap=JSON.parse(JSON.stringify(cap(fake).result));snap.at=at;
const modulePC={};vm.runInNewContext(['catalog','facts','sched','training','daily','elite','model','hunt','planner','pit-data','pit-sim','dispatch'].map(k=>'src/'+k+'.js').map(read).join('\n')+'\nconst PC_MOVE_KEYS=new Set(PC_MOVE_LIST);',modulePC);
test('exact game origin, read once, no login, IDs, raw save or unexpected fields in projection',()=>{
 assert.match(vm.runInNewContext(runtime,{location:{origin:'https://not.example'}}).error,/标签页/);
 assert.equal(snap.gems['fire:2'],4);
 assert.doesNotMatch(JSON.stringify(snap),/1512531000|PRIVATE|fake-name|test-1|token|trainer/);
 assert.deepEqual(snap.mons[0],[6,100,2,1,1]);assert.equal(snap.spark[0],6);
 assert.equal(snap.eggNext[1],248);assert.deepEqual(snap.eggs,[[246,false,true]]);
 assert.equal(cap({...fake,fmt:3}).result,undefined);
 const s=cap({...fake,fmt:undefined,mons:[{id:6,level:100,rank:3}]}).result;assert.equal(s.mons[0][2],3);
});
test('counter advances by wild rolls only, speed between reads, distinct regional and berry thresholds',()=>{
 const s=cap({...fake,wildN:1005}).result;s.at=at+60000;
 const f=modulePC.forecast(s,snap,0);
 assert.equal(f.full,true);assert.equal(f.speed,5);assert.equal(f.eta(10),s.at+120000);
 assert.equal(f.nt,snap.hits[1].find(x=>x>5)-5);assert.ok(f.bt<=f.nt);
 assert.equal(modulePC.forecast(s,snap,0,'no').nt,s.hits[0][0]);assert.equal(modulePC.forecast({...s,special:true},snap,0),null);
 assert.equal(modulePC.forecast({...s,wild:null},snap,0),null);
 assert.equal(modulePC.getDex(snap).miss.length,570);
});
test('X/Y share a pool, colors and counters separate, chapter, pending spot, shared geode',()=>{
 const all=modulePC.stones(snap),by=k=>all.find(x=>x.k===k);
 assert.equal(all.length,42);assert.equal(by('charizardite-x').a,'已用');assert.equal(by('charizardite-y').b,'缺');
 assert.equal(by('charizardite-x').rateNow,.015);assert.equal(by('charizardite-y').rateNow,.015);
 assert.match(by('pidgeotite').tip,/3\.5%.*4%/);assert.match(by('ampharosite').tip,/待领取 · 普通/);assert.match(by('gengarite').tip,/1\.5%.*12 次/);
 assert.match(by('steelixite').tip,/100%.*1 个/);
});
test('bookmark generates projected JSON only, with no changes to the save',async()=>{
 const link=read('挂机看板.html').match(/href="javascript:([^"]+)"/)[1];
 let saved,clicked=false;
 vm.runInNewContext(decodeURIComponent(link),{location:{origin:'https://pokecatch-online.app'},localStorage:{getItem:()=>JSON.stringify(fake)},Blob,URL:{createObjectURL(blob){saved=blob;return 'blob:test'}},document:{createElement(){return {click(){clicked=true}}}},setTimeout(){}});
 assert.ok(clicked);const j=JSON.parse(await saved.text());j.at=at;assert.deepEqual(j,snap);
});
function domSetup(extension){
 const vc=new VirtualConsole(),errors=[];vc.on('jsdomError',e=>errors.push(e));
 const dom=new JSDOM(read(extension?'Chrome扩展/index.html':'挂机看板.html'),{url:extension?'chrome-extension://pc/index.html?tab=42':'file:///offline.html',runScripts:'dangerously',virtualConsole:vc});
 const w=dom.window;
 if(extension){
  w.chrome={runtime:{onMessage:{addListener(){}}},scripting:{executeScript:async({target,files})=>{assert.equal(target.tabId,42);assert.equal(files[0],'read.js');return [{result:{result:snap}}]}}};
  const script=w.document.createElement('script');script.textContent=read('Chrome扩展/app.js');w.document.body.appendChild(script);
 }
 return {w,errors,el:id=>w.document.getElementById(id)};
}
test('clean offline start, import, navigation and text filters',()=>{
 const {w,errors,el}=domSetup(false);
 try{
 assert.deepEqual(errors,[]);
 assert.match(el('source').textContent,/等待游戏摘要/);
 assert.match(el('stats').textContent,/— \/ 721.*— \/ 42/);
 assert.equal(el('save').disabled,true);
 assert.equal(el('copy').disabled,true);
 assert.equal(el('intro').hidden,false);
 assert.equal(el('mineStrip').hidden,true);
 assert.match(el('team').textContent,/暂未读取到队伍/);
 w.accept({...snap,arbitrary:'secret'});assert.equal(el('save').disabled,false);assert.match(el('flash').textContent,/自然遇闪/);
 w.show('meg');assert.equal(el('stones').children.length,42);el('query').value='喷火龙';w.renderStones();assert.equal(el('stones').children.length,2);
 w.show('clock');assert.ok(el('schedule').children.length>10);
 w.show('box');assert.match(el('roster').textContent,/喷火龙/);w.show('dex');assert.equal(el('missing').children.length,570);assert.deepEqual(errors,[]);
 }finally{w.close()}
});
test('extension loads projection, no history in shared extension, automatic refresh off',async()=>{
 const {w,errors,el}=domSetup(true);
 try{await new Promise(res=>setImmediate(res));assert.deepEqual(errors,[]);assert.match(el('stats').textContent,/151 \/ 721/);assert.ok(el('intro').hidden);assert.equal(el('auto').checked,false);assert.equal(el('sync').hidden,false);
 }finally{w.close()}
});
test('CLI reads only local sanitized examples',()=>{
 const {execFileSync}=require('node:child_process'),os=require('node:os');
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'pc-test-'));
 const dir=path.join(home,'Downloads');fs.mkdirSync(dir);
 try{
 fs.writeFileSync(path.join(dir,'PokeCatch-'+at+'.json'),JSON.stringify(snap));
 fs.writeFileSync(path.join(dir,'not-a-summary.json'),'fake');
 const r=execFileSync(process.execPath,[path.join(__dirname,'..','status.cjs'),'--latest'],{encoding:'utf8',env:{...process.env,HOME:home}});
 assert.match(r,/关都 02/);assert.match(r,/喷火龙/);assert.doesNotMatch(r,/PRIVATE/);
 }finally{fs.rmSync(home,{recursive:true,force:true})}
});
test('two snapshots show new dex entries and Mega colors without counting spent stones twice',async()=>{
 const {w,errors,el}=domSetup(false);
 const old={...snap,at:at-90000,wild:snap.wild-15,dex:[1],spark:[],mega:{g:{'charizardite-x':[1,0]}}};
 try{
  await w.loadFiles([snap,old].map(x=>({text:async()=>JSON.stringify(x)})));
  assert.match(el('diff').textContent,/异色新登记 喷火龙/);assert.match(el('diff').textContent,/凯罗斯异色石/);assert.doesNotMatch(el('diff').textContent,/喷火龙X普通石/);
  assert.match(el('flash').textContent,/两次读取实测 · 10.00/);
  assert.deepEqual(errors,[]);
 }finally{w.close()}
});
test('separate species registration from form IDs and wild-charm check',()=>{
 const d=modulePC.getDex({...snap,dex:[66603,66616,71001,68101]});
 assert.equal(d.miss.length,718);assert.equal(d.miss.includes(666),false);
 assert.equal(d.miss.includes(711),true);
});
test('conditional boss probabilities use wins and never subtract past failures',()=>{
 const p=modulePC.catchPlan(1,200,25);
 assert.ok(Math.abs(p.probability-0.8660203251)<1e-8);
 assert.equal(JSON.stringify(p.targets.map(t=>t[1])),'[69,230,299]');
 assert.equal(p.targets[1][2],9.2);
 assert.equal(modulePC.catchPlan(0,5),null);
 assert.equal(modulePC.catchPlan(100,1).targets[0][1],1);
 const {w,el,errors}=domSetup(false);
 try{w.show('boss');assert.match(el('bossOutput').textContent,/63.40%/);el('ratePct').value='0';w.renderBoss();assert.match(el('bossOutput').textContent,/正捕获率/);assert.deepEqual(errors,[])}finally{w.close()}
});
